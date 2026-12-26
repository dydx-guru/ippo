"use client";

import { useEffect, useRef, useState } from "react";
import { BLOCKERS, PULLS } from "@/lib/stuck";
import type { Step } from "@/lib/types";

export type Stuck = {
  taskId: string;
  phase: "ask" | "step" | "timing" | "pulled";
  step?: Step;
  /** When the timer runs out, as a clock time, so a locked phone can't slow it down. */
  endsAt?: number;
};

export function StuckPanel(props: {
  title: string;
  stuck: Stuck;
  busy: boolean;
  onSay: (text: string) => void;
  onStart: () => void;
  onTimeUp: () => void;
  onDid: () => void;
  onClose: () => void;
}) {
  const { stuck, busy } = props;
  const { phase, step } = stuck;
  const heading = useRef<HTMLHeadingElement>(null);

  // The pressed button disappears with each change, so hand its focus on. Never take it from someone typing.
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus();
  }, [phase]);

  const asking = phase === "ask" || phase === "pulled";
  return (
    <div className="stuck">
      <p>{props.title}</p>
      <h2 ref={heading} tabIndex={-1}>
        {phase === "ask" ? "What’s in the way?" : phase === "pulled" ? "What pulled you away?" : step?.text}
      </h2>
      {phase === "timing" && <Countdown endsAt={stuck.endsAt ?? 0} onTimeUp={props.onTimeUp} />}

      <div className="later-options">
        {asking && (
          <>
            {phase === "pulled" && (
              <button disabled={busy} onClick={props.onDid}>
                Nothing, I did it
              </button>
            )}
            {(phase === "ask" ? BLOCKERS : PULLS).map((text) => (
              <button key={text} disabled={busy} onClick={() => props.onSay(text)}>
                {text}
              </button>
            ))}
          </>
        )}
      </div>
      <div className="now-actions">
        {phase === "step" && (
          <button className="solid" onClick={props.onStart}>
            Start {step?.minutes} {step?.minutes === 1 ? "minute" : "minutes"}
          </button>
        )}
        {phase === "timing" && (
          <button className="solid" onClick={props.onTimeUp}>
            Stop
          </button>
        )}
        <button className="outline" onClick={props.onClose}>
          Back
        </button>
      </div>
    </div>
  );
}

function Countdown({ endsAt, onTimeUp }: { endsAt: number; onTimeUp: () => void }) {
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  const timeUp = useRef(onTimeUp);
  timeUp.current = onTimeUp;

  useEffect(() => {
    const tick = () => {
      const ms = endsAt - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0) timeUp.current();
    };
    tick();
    const timer = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [endsAt]);

  const seconds = Math.ceil(left / 1000);
  return (
    <p className="countdown" role="timer">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </p>
  );
}
