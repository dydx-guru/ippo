"use client";

import { useState } from "react";
import { MAX_SECONDS, useRecorder } from "@/lib/useRecorder";

export function CaptureBar(props: {
  busy: boolean;
  ready: boolean;
  onCapture: (input: Blob | string) => Promise<boolean>;
  onError: (message: string) => void;
  onStart: () => void;
}) {
  const [text, setText] = useState("");
  const recorder = useRecorder((audio) => void props.onCapture(audio), props.onError);
  const recording = recorder.state === "recording";
  const locked = props.busy || !props.ready || recorder.state === "starting";

  if (recording) {
    return (
      <div className="capture recording">
        <button onClick={recorder.cancel}>Cancel</button>
        <p>
          <span>Listening</span>
          <span className="left" aria-hidden="true">
            {MAX_SECONDS - recorder.seconds}s left
          </span>
        </p>
        <button className="mic" onClick={recorder.stop} style={{ "--level": recorder.level } as React.CSSProperties}>
          <span className="visually-hidden">Finish and add tasks</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5 10 17.5 19.5 7" />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <form
      className="capture"
      onSubmit={async (e) => {
        e.preventDefault();
        if (text.trim() && !locked && (await props.onCapture(text.trim()))) setText("");
      }}
    >
      <input
        aria-label="Type tasks"
        placeholder={props.busy ? "Sorting your tasks" : "Or type it here"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={1000}
        disabled={props.busy}
        enterKeyHint="done"
      />
      {text.trim() && !props.busy ? (
        <button type="submit" className="add" disabled={locked}>
          Add
        </button>
      ) : (
        <button
          type="button"
          className="mic"
          disabled={locked}
          data-busy={props.busy || undefined}
          onClick={() => {
            props.onStart();
            void recorder.start();
          }}
        >
          <span className="visually-hidden">{props.busy ? "Sorting your tasks" : "Speak your tasks"}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9.25" y="3" width="5.5" height="11" rx="2.75" />
            <path d="M6 11.5v.5a6 6 0 0 0 12 0v-.5M12 18v3" />
          </svg>
        </button>
      )}
    </form>
  );
}
