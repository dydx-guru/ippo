"use client";

import { useRef, useState } from "react";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { MAX_SECONDS, useRecorder } from "@/lib/useRecorder";

export function CaptureBar(props: {
  busy: boolean;
  ready: boolean;
  /** Ippo has asked a question, so what is said is an answer and not new tasks. */
  asking: boolean;
  onCapture: (input: Blob | string, isAnswer: boolean) => Promise<boolean>;
  onError: (message: string) => void;
  onStart: () => void;
}) {
  const [text, setText] = useState("");
  const held = useRef(props.asking);
  const recorder = useRecorder((audio) => void props.onCapture(audio, held.current), props.onError);
  const recording = recorder.state === "recording";
  // A timer can end mid-sentence. Words already begun keep the meaning they started with.
  if (recorder.state === "idle" && !text) held.current = props.asking;
  const asking = held.current;
  const working = asking ? "Finding one small step" : "Sorting your tasks";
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
          <span className="visually-hidden">{asking ? "Finish answering" : "Finish and add tasks"}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5 10 17.5 19.5 7" />
          </svg>
        </button>
      </div>
    );
  }

  async function addPhoto(file: File) {
    props.onStart();
    let photo: Blob;
    try {
      photo = await shrinkPhoto(file);
    } catch {
      return props.onError("Ippo can't open that photo. Try another one, or take a screenshot of it.");
    }
    await props.onCapture(photo, false);
  }

  return (
    <form
      className="capture"
      onSubmit={async (e) => {
        e.preventDefault();
        if (text.trim() && !locked && (await props.onCapture(text.trim(), asking))) setText("");
      }}
    >
      {!asking && (
        <label className="photo" data-off={locked || undefined}>
          <input
            type="file"
            accept="image/*"
            className="visually-hidden"
            aria-label="Add tasks from a photo of a notice"
            disabled={locked}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void addPhoto(file);
            }}
          />
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7.5h3.5L9 5h6l1.5 2.5H20v11H4z" />
            <circle cx="12" cy="12.75" r="3.25" />
          </svg>
        </label>
      )}
      <input
        aria-label={asking ? "Type your answer" : "Type tasks"}
        placeholder={props.busy ? working : asking ? "Or say it your way" : "Or type it here"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={1000}
        disabled={props.busy}
        enterKeyHint="done"
      />
      {text.trim() && !props.busy ? (
        <button type="submit" className="add" disabled={locked}>
          {asking ? "Send" : "Add"}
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
          <span className="visually-hidden">{props.busy ? working : asking ? "Speak your answer" : "Speak your tasks"}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9.25" y="3" width="5.5" height="11" rx="2.75" />
            <path d="M6 11.5v.5a6 6 0 0 0 12 0v-.5M12 18v3" />
          </svg>
        </button>
      )}
    </form>
  );
}
