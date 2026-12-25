"use client";

import { useState } from "react";
import { BOX_LABEL, BOXES, type Box, type Task } from "@/lib/types";

export function TaskEditor(props: {
  task: Task;
  onSave: (title: string, box: Box, dueOn: string | null) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState(props.task.title);
  const [box, setBox] = useState<Box>(props.task.box);
  const [dueOn, setDueOn] = useState(props.task.dueOn ?? "");

  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) props.onSave(title.trim(), box, dueOn || null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") props.onCancel();
      }}
    >
      <label>
        Task
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required autoFocus />
      </label>
      <div className="pair">
        <label>
          Box
          <select value={box} onChange={(e) => setBox(e.target.value as Box)}>
            {BOXES.map((b) => (
              <option key={b} value={b}>
                {BOX_LABEL[b]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
        </label>
      </div>
      <div className="editor-actions">
        <button type="submit" className="solid">
          Save
        </button>
        <button type="button" onClick={props.onCancel}>
          Cancel
        </button>
        <button type="button" className="delete" onClick={props.onDelete}>
          Delete
        </button>
      </div>
    </form>
  );
}
