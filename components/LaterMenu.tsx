"use client";

import { useRef, useState } from "react";
import { addDays, describeDue, nextWeekday } from "@/lib/dates";

/** Putting a task off takes a date, so "later" always means something. */
export function LaterMenu(props: { today: string; dueOn: string | null; onPick: (date: string) => void }) {
  const { today, dueOn, onPick } = props;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  // Every choice is later than the current date: the next day, Saturday or Monday.
  const from = dueOn && dueOn > today ? dueOn : today;
  const dates = [...new Set([addDays(from, 1), nextWeekday(from, 6), nextWeekday(from, 1)])].sort();

  return (
    <div
      className="later-menu"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button ref={trigger} className="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        Later
      </button>
      {open && (
        <div className="later-options" role="group" aria-label="Move to">
          {dates.map((date) => (
            <button key={date} onClick={() => onPick(date)}>
              {describeDue(date, today)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
