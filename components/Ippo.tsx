"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { describeDue, localToday } from "@/lib/dates";
import { openStore, type TaskStore } from "@/lib/store";
import { createTask, putOff, reschedule, splitNow } from "@/lib/tasks";
import { BOX_LABEL, BOXES, type Box, type CaptureError, type CaptureResult, type Task } from "@/lib/types";
import { CaptureBar } from "./CaptureBar";
import { LaterMenu } from "./LaterMenu";
import { Support } from "./Support";
import { TaskEditor } from "./TaskEditor";

type Notice = { text: string; heard?: string; undo?: () => void; problem?: boolean };

export function Ippo() {
  const store = useRef<TaskStore | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [today, setToday] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sorting, setSorting] = useState(false);
  const [support, setSupport] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setToday(localToday());
    refresh();
    document.addEventListener("visibilitychange", refresh);
    store.current = openStore();
    store.current.load().then(setTasks, () => {
      setTasks([]);
      setNotice({ text: "Your tasks didn't load. Check your connection, then reload.", problem: true });
    });
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  const { now, later } = useMemo(() => splitNow(tasks ?? [], today), [tasks, today]);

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

  async function capture(input: Blob | string): Promise<boolean> {
    setSorting(true);
    setNotice(null);
    try {
      let init: RequestInit;
      if (typeof input === "string") {
        init = { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: input, today }) };
      } else {
        const form = new FormData();
        form.append("audio", input);
        form.append("today", today);
        init = { body: form };
      }
      const res = await fetch("/api/capture", { method: "POST", ...init });
      const body = (await res.json()) as CaptureResult | CaptureError;
      if ("error" in body) {
        setNotice({ text: body.error, problem: true });
        return false;
      }
      if (body.distress) {
        setSupport(true);
        return true;
      }
      const heard = typeof input === "string" ? undefined : body.transcript;
      if (!body.tasks.length) {
        setNotice({
          text: heard === "" ? "No words came through. Try again, closer to the microphone." : "No task in that. Say what you need to do, like “Submit the DBMS lab on Friday”.",
          heard: heard || undefined,
          problem: true,
        });
        return false;
      }
      const added = body.tasks.map((d) => createTask(d));
      put(added);
      setNotice({
        text: added.length === 1 ? "Added 1 task" : `Added ${added.length} tasks`,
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
          <h1 id="now-heading" className="brand">
            <span lang="ta">இப்போ</span> <span>Ippo</span>
          </h1>

          {tasks === null || !today ? (
            <p className="now-title quiet">Opening your tasks</p>
          ) : now ? (
            editing === now.id ? (
              editor(now)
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
          onCapture={capture}
          onError={(text) => setNotice({ text, problem: true })}
          onStart={() => setNotice(null)}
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
