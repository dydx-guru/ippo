"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildBrief } from "@/lib/brief";
import { describeDue, localToday } from "@/lib/dates";
import { soundsDistressed } from "@/lib/distress";
import { openStore, type TaskStore } from "@/lib/store";
import { FALLBACK_STEP } from "@/lib/stuck";
import { createTask, putOff, reschedule, splitNow } from "@/lib/tasks";
import { useBrief } from "@/lib/useBrief";
import { BOX_LABEL, BOXES, type Box, type CaptureError, type CaptureResult, type Step, type Task } from "@/lib/types";
import { CaptureBar } from "./CaptureBar";
import { LaterMenu } from "./LaterMenu";
import { StuckPanel, type Stuck } from "./StuckPanel";
import { Support } from "./Support";
import { TaskEditor } from "./TaskEditor";

type Notice = { text: string; heard?: string; undo?: () => void; problem?: boolean };

const STUCK_KEY = "ippo.stuck.v1";

export function Ippo() {
  const store = useRef<TaskStore | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [today, setToday] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sorting, setSorting] = useState(false);
  const [stuck, setStuck] = useState<Stuck | null>(null);
  const [support, setSupport] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setToday(localToday());
    refresh();
    document.addEventListener("visibilitychange", refresh);
    try {
      setStuck(JSON.parse(sessionStorage.getItem(STUCK_KEY) ?? "null") as Stuck | null);
    } catch {
      // A lost timer only means starting the step again.
    }
    store.current = openStore();
    store.current.load().then(setTasks, () => {
      setTasks([]);
      setNotice({ text: "Your tasks didn't load. Check your connection, then reload.", problem: true });
    });
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  // Phones drop background tabs, so a running step has to survive a reload.
  useEffect(() => {
    if (tasks !== null) sessionStorage.setItem(STUCK_KEY, JSON.stringify(stuck));
  }, [stuck, tasks]);

  const { now, later } = useMemo(() => splitNow(tasks ?? [], today, stuck?.taskId), [tasks, today, stuck?.taskId]);
  const stuckNow = stuck && stuck.taskId === now?.id ? stuck : null;
  const asking = stuckNow?.phase === "ask" || stuckNow?.phase === "pulled";

  const brief = useBrief(() =>
    setNotice((n) => ({ text: `Ippo can’t speak right now, so here it is. ${n?.text ?? ""}`, problem: true })),
  );

  function playBrief(first: Task) {
    const text = buildBrief([first, ...later], today, new Date().getHours());
    setNotice({ text });
    void brief.play(text);
  }

  const notSaved = () =>
    setNotice({ text: "That change wasn't saved. Check your connection, then try again.", problem: true });

  function put(changed: Task[]) {
    const ids = new Set(changed.map((t) => t.id));
    setTasks((all) => [...(all ?? []).filter((t) => !ids.has(t.id)), ...changed]);
    store.current?.save(changed).catch(notSaved);
  }

  function drop(ids: string[]) {
    setTasks((all) => (all ?? []).filter((t) => !ids.includes(t.id)));
    store.current?.remove(ids).catch(notSaved);
  }

  function finish(task: Task) {
    put([{ ...task, doneAt: new Date().toISOString() }]);
    setNotice({ text: `Done: ${task.title}`, undo: () => put([task]) });
  }

  function move(task: Task, dueOn: string) {
    put([putOff(task, dueOn, today)]);
    const when = describeDue(dueOn, today);
    setNotice({ text: `Moved to ${when === "Tomorrow" ? "tomorrow" : when}`, undo: () => put([task]) });
  }

  function remove(task: Task) {
    drop([task.id]);
    setEditing(null);
    setNotice({ text: `Deleted: ${task.title}`, undo: () => put([task]) });
  }

  async function send(input: Blob | string, extra: Record<string, string> = {}) {
    brief.stop();
    let init: RequestInit;
    if (typeof input === "string") {
      init = {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: input, today, ...extra }),
      };
    } else {
      const form = new FormData();
      form.append(input.type === "image/jpeg" ? "photo" : "audio", input);
      for (const [key, value] of Object.entries({ today, ...extra })) form.append(key, value);
      init = { body: form };
    }
    const res = await fetch("/api/capture", { method: "POST", ...init });
    return { status: res.status, body: (await res.json()) as CaptureResult | CaptureError };
  }

  function showSupport() {
    setStuck(null);
    setSupport(true);
  }

  /** What's in the way, or what pulled them away. Either one gets a new small step. */
  async function answer(task: Task, input: Blob | string): Promise<boolean> {
    // The student may have pressed Back while waiting.
    const give = (step: Step) => setStuck((s) => (s?.taskId === task.id ? { taskId: task.id, phase: "step", step } : s));
    setSorting(true);
    setNotice(null);
    try {
      const { status, body } = await send(input, { stuckOn: task.title, tried: stuck?.step?.text ?? "" });
      if ("error" in body) {
        if (status >= 500 || status === 429) give(FALLBACK_STEP);
        else setNotice({ text: body.error, problem: true });
        return status >= 500 || status === 429;
      }
      if (body.distress) showSupport();
      else if (body.step) give(body.step);
      else setNotice({ text: "No words came through. Try again, closer to the microphone.", problem: true });
      return body.distress || !!body.step;
    } catch {
      if (typeof input === "string" && soundsDistressed(input)) showSupport();
      else give(FALLBACK_STEP);
      return true;
    } finally {
      setSorting(false);
    }
  }

  async function capture(input: Blob | string): Promise<boolean> {
    setSorting(true);
    setNotice(null);
    try {
      const { body } = await send(input);
      if ("error" in body) {
        setNotice({ text: body.error, problem: true });
        return false;
      }
      if (body.distress) {
        showSupport();
        return true;
      }
      const isPhoto = typeof input !== "string" && input.type === "image/jpeg";
      const heard = typeof input === "string" || isPhoto ? undefined : body.transcript;
      if (!body.tasks.length) {
        setNotice({
          text: isPhoto ? "No tasks found in that photo. Try again with the whole notice in view and in focus." : heard === "" ? "No words came through. Try again, closer to the microphone." : "No task in that. Say what you need to do, like “Submit the DBMS lab on Friday”.",
          heard: heard || undefined,
          problem: true,
        });
        return false;
      }
      const added = body.tasks.map((d) => createTask(d));
      put(added);
      const count = added.length === 1 ? "Added 1 task" : `Added ${added.length} tasks`;
      setNotice({
        text: isPhoto ? `${count}. Check the dates against the photo.` : count,
        heard,
        undo: () => drop(added.map((t) => t.id)),
      });
      return true;
    } catch {
      setNotice({ text: "Ippo couldn't be reached. Check your connection, then try again.", problem: true });
      return false;
    } finally {
      setSorting(false);
    }
  }

  const editor = (task: Task) => (
    <TaskEditor
      key={task.id}
      task={task}
      onCancel={() => setEditing(null)}
      onDelete={() => remove(task)}
      onSave={(title, box, dueOn) => {
        put([{ ...reschedule(task, dueOn, today), title, box }]);
        setEditing(null);
      }}
    />
  );

  if (support) return <Support onClose={() => setSupport(false)} />;

  return (
    <div className="app">
      <main>
        <section className="now" aria-labelledby="now-heading">
          <div className="top">
            <h1 id="now-heading" className="brand">
              <span lang="ta">இப்போ</span> <span>Ippo</span>
            </h1>
            {now && !stuckNow && (
              <button className="play" onClick={() => (brief.state === "off" ? playBrief(now) : brief.stop())}>
                {brief.state === "off" ? "Play brief" : "Stop brief"}
              </button>
            )}
          </div>

          {tasks === null || !today ? (
            <p className="now-title quiet">Opening your tasks</p>
          ) : now ? (
            editing === now.id ? (
              editor(now)
            ) : stuckNow ? (
              <StuckPanel
                title={now.title}
                stuck={stuckNow}
                busy={sorting}
                onSay={(text) => void answer(now, text)}
                onStart={() =>
                  setStuck({ ...stuckNow, phase: "timing", endsAt: Date.now() + (stuckNow.step?.minutes ?? 5) * 60_000 })
                }
                onTimeUp={() => setStuck({ ...stuckNow, phase: "pulled" })}
                onDid={() => {
                  setStuck(null);
                  setNotice({ text: "That’s a start. Keep going, or mark it done." });
                }}
                onClose={() => setStuck(null)}
              />
            ) : (
              <>
                <button className="now-title" onClick={() => setEditing(now.id)} aria-label={`Edit ${now.title}`}>
                  {now.title}
                </button>
                <p className="now-meta">
                  <Meta task={now} today={today} />
                </p>
                <div className="now-actions">
                  <button className="solid" onClick={() => finish(now)}>
                    Done
                  </button>
                  <LaterMenu key={now.id} today={today} dueOn={now.dueOn} onPick={(d) => move(now, d)} />
                  <button className="outline" onClick={() => {
                      brief.stop();
                      setStuck({ taskId: now.id, phase: "ask" });
                    }}
                  >
                    I’m stuck
                  </button>
                </div>
              </>
            )
          ) : (
            <>
              <p className="now-title">{tasks.length ? "All clear." : "What’s on your plate?"}</p>
              <p className="now-hint">
                {tasks.length
                  ? "Tell Ippo when something new comes up."
                  : "Tap the mic and say it all in one go, in any mix of languages. “DBMS lab on Monday, naalaikku placement form, and call Amma.”"}
              </p>
            </>
          )}
        </section>

        {later.length > 0 && (
          <section className="later" aria-labelledby="later-heading">
            <h2 id="later-heading">
              <span lang="ta">அப்புறம்</span> Later
            </h2>
            {BOXES.map((box) => {
              const inBox = later.filter((t) => t.box === box);
              if (!inBox.length) return null;
              return (
                <div key={box} className="box" data-box={box}>
                  <h3>{BOX_LABEL[box]}</h3>
                  <ul>
                    {inBox.map((t) => (
                      <li key={t.id}>
                        {editing === t.id ? (
                          editor(t)
                        ) : (
                          <Row task={t} today={today} onDone={() => finish(t)} onEdit={() => setEditing(t.id)} />
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        )}
      </main>

      <footer>
        <div className="notice" role="status" data-problem={notice?.problem || undefined}>
          {notice && (
            <>
              <div>
                <p>{notice.text}</p>
                {notice.heard && <p className="heard">Heard: “{notice.heard}”</p>}
              </div>
              {notice.undo && (
                <button
                  onClick={() => {
                    notice.undo?.();
                    setNotice(null);
                  }}
                >
                  Undo
                </button>
              )}
              <button onClick={() => setNotice(null)} aria-label="Dismiss message">
                Close
              </button>
            </>
          )}
        </div>
        <CaptureBar
          busy={sorting}
          ready={tasks !== null}
          asking={asking}
          onCapture={(input, isAnswer) => (isAnswer && stuckNow && now ? answer(now, input) : capture(input))}
          onError={(text) => setNotice({ text, problem: true })}
          onStart={() => {
            brief.stop();
            setNotice(null);
          }}
        />
      </footer>
    </div>
  );
}

function Slips({ count }: { count: number }) {
  if (!count) return null;
  return <span className="slips">Moved {count === 1 ? "once" : count === 2 ? "twice" : `${count} times`}</span>;
}

function Meta({ task, today }: { task: Task; today: string }) {
  return (
    <>
      <span>{BOX_LABEL[task.box as Box]}</span>
      <span>{describeDue(task.dueOn, today)}</span>
      <Slips count={task.slipCount} />
    </>
  );
}

function Row(props: { task: Task; today: string; onDone: () => void; onEdit: () => void }) {
  const { task, today } = props;
  const late = task.dueOn !== null && task.dueOn < today;
  return (
    <div className="row">
      <button className="tick" onClick={props.onDone} aria-label={`Mark done: ${task.title}`} />
      <button className="row-body" onClick={props.onEdit}>
        <span className="row-title">{task.title}</span>
        <span className="row-meta">
          <span data-late={late || undefined}>{describeDue(task.dueOn, today)}</span>
          <Slips count={task.slipCount} />
        </span>
      </button>
    </div>
  );
}
