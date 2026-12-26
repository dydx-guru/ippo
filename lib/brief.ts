import { daysBetween, weekday } from "./dates";
import type { Task } from "./types";

export const MAX_BRIEF = 1_000;
const NAMED = 3;
const MAX_TITLE = 200;

function spokenDue(dueOn: string | null, today: string): string {
  if (!dueOn) return "";
  const n = daysBetween(today, dueOn);
  if (n < -1) return `, was due ${-n} days ago`;
  if (n === -1) return ", was due yesterday";
  if (n === 0) return ", due today";
  if (n === 1) return ", due tomorrow";
  if (n < 7) return `, due ${weekday(dueOn)}`;
  const date = new Date(`${dueOn}T00:00:00Z`);
  return `, due ${date.toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}`;
}

/** What Ippo says aloud. `tasks` are open and already in the order of `splitNow`. */
export function buildBrief(tasks: Task[], today: string, hour: number): string {
  const greeting = hour < 12 ? "Good morning." : hour < 17 ? "Good afternoon." : "Good evening.";
  const lead = ["Start with", "Next", "Then"];
  const named = tasks.slice(0, NAMED).map((t, i) => {
    const title = t.title.trim().slice(0, MAX_TITLE).replace(/[.!?।]+$/, "");
    return `${lead[i]}: ${title}${spokenDue(t.dueOn, today)}.`;
  });
  const more = tasks.length - named.length;
  return [greeting, ...named, more > 0 && `${more} more on your list.`].filter(Boolean).join(" ");
}
