/** Calendar-date helpers. All dates are YYYY-MM-DD strings with no time zone. */

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Rewrites 04.01.2027 or 4/1/27 as 2027-01-04. Indian notices put the day first. */
export function isoDates(text: string): string {
  return text.replace(/(?<![\d./-])(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?!\d|[./-]\d)/g, (whole, d, _sep, m, y) => {
    const date = `${y.length === 2 ? `20${y}` : y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    return isDate(date) ? date : whole;
  });
}

/** Today in the device's own time zone. */
export function localToday(now = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * Models sometimes write the wrong year. A date over 60 days past moves to the
 * same day this year or next; anything more recent may really be late. A date
 * over a year ahead moves to the next time that day comes round.
 */
export function fixYear(date: string, today: string): string | null {
  const longPast = (d: string) => daysBetween(d, today) > 60;
  const year = Number(today.slice(0, 4));
  const near = [year, year + 1].map((y) => `${y}${date.slice(4)}`).filter((d) => isDate(d));
  if (longPast(date)) return near.find((d) => !longPast(d)) ?? null;
  return near.find((d) => d >= today && d < date) ?? date;
}

export function weekday(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]!;
}

/** The next given weekday strictly after `date` (0 = Sunday). */
export function nextWeekday(date: string, day: number): string {
  const current = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, (day - current + 7) % 7 || 7);
}

export function describeDue(dueOn: string | null, today: string): string {
  if (!dueOn) return "No date";
  const n = daysBetween(today, dueOn);
  if (n < -1) return `${-n} days late`;
  if (n === -1) return "1 day late";
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n < 7) return weekday(dueOn);
  return new Date(`${dueOn}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
