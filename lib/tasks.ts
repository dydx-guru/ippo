import { daysBetween } from "./dates";
import type { Task, TaskDraft } from "./types";

export function createTask(draft: TaskDraft, now = new Date()): Task {
  return { ...draft, id: crypto.randomUUID(), slipCount: 0, putOffOn: null, createdAt: now.toISOString(), doneAt: null };
}

/** The "Later" button: always counts as a slip, even on a task that had no date. */
export function putOff(task: Task, dueOn: string, today: string): Task {
  return { ...task, dueOn, slipCount: task.slipCount + 1, putOffOn: today };
}

/**
 * An edited date. Moving it later is putting it off; giving a first date,
 * bringing it forward or clearing the date is not.
 */
export function reschedule(task: Task, dueOn: string | null, today: string): Task {
  if (task.dueOn !== null && dueOn !== null && dueOn > task.dueOn) return putOff(task, dueOn, today);
  return { ...task, dueOn };
}

/**
 * Order for "what should I do now": late or due first, then most-avoided, then
 * soonest. Something put off today steps aside until tomorrow.
 */
export function compareUrgency(a: Task, b: Task, today: string): number {
  const pressing = (t: Task) => (t.dueOn !== null && daysBetween(today, t.dueOn) <= 0 ? 0 : 1);
  const aside = (t: Task) => (t.putOffOn === today && pressing(t) === 1 ? 1 : 0);
  return (
    aside(a) - aside(b) ||
    pressing(a) - pressing(b) ||
    b.slipCount - a.slipCount ||
    (a.dueOn ?? "9999-12-31").localeCompare(b.dueOn ?? "9999-12-31") ||
    a.createdAt.localeCompare(b.createdAt)
  );
}

/** Splits open tasks into the single one to do now and the rest. A task being worked on stays put. */
export function splitNow(tasks: Task[], today: string, workingOn?: string): { now: Task | null; later: Task[] } {
  const open = tasks.filter((t) => !t.doneAt).sort((a, b) => compareUrgency(a, b, today));
  const now = open.find((t) => t.id === workingOn) ?? open[0] ?? null;
  return { now, later: open.filter((t) => t !== now) };
}
