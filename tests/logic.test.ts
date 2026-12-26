import { describe, expect, it } from "vitest";
import { buildBrief, MAX_BRIEF } from "@/lib/brief";
import { addDays, describeDue, fixYear, isDate, isoDates, nextWeekday } from "@/lib/dates";
import { soundsDistressed } from "@/lib/distress";
import { buildSystemPrompt, MAX_TASKS, parseTasks } from "@/lib/extract";
import { createLimiter } from "@/lib/rateLimit";
import { parseStep } from "@/lib/stuck";
import { createTask, putOff, reschedule, splitNow } from "@/lib/tasks";
import type { Task } from "@/lib/types";

const today = "2026-12-25"; // a Friday
const make = (over: Partial<Task>): Task => ({
  ...createTask({ title: "x", box: "classes", dueOn: null }, new Date("2026-12-20T00:00:00Z")),
  ...over,
});

describe("dates", () => {
  it("rejects impossible dates", () => {
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("25-12-2026")).toBe(false);
    expect(isDate("2028-02-29")).toBe(true);
  });
  it("crosses the year", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));
  it("finds the next weekday strictly after today", () => {
    expect(nextWeekday(today, 5)).toBe("2027-01-01");
    expect(nextWeekday(today, 6)).toBe("2026-12-26");
  });
  it("reads notice dates day first and leaves other numbers alone", () => {
    expect(isoDates("by 04.01.2027, or 2/1/27")).toBe("by 2027-01-04, or 2027-01-02");
    expect(isoDates("05.01.2027-க்குள்")).toBe("2027-01-05-க்குள்");
    expect(isoDates("Pay on 28.12.2026.")).toBe("Pay on 2026-12-28.");
    const other = "31.02.2027, 2026-12-30, 1.2.3.4, Rs. 1,450, 10.30 am, 192.168.10.20";
    expect(isoDates(other)).toBe(other);
  });
  it("repairs a wrong year but leaves late work late", () => {
    expect(fixYear("2020-12-27", today)).toBe("2026-12-27");
    expect(fixYear("2026-01-05", today)).toBe("2027-01-05");
    expect(fixYear("2026-12-01", today)).toBe("2026-12-01");
    expect(fixYear("2027-12-30", today)).toBe("2026-12-30");
    expect(fixYear("2027-12-01", today)).toBe("2027-12-01");
    expect(fixYear("2027-03-01", today)).toBe("2027-03-01");
    expect(fixYear("2024-02-29", today)).toBe(null);
  });
  it("describes due dates", () => {
    expect(describeDue(today, today)).toBe("Today");
    expect(describeDue("2026-12-24", today)).toBe("1 day late");
    expect(describeDue("2026-12-28", today)).toBe("Monday");
    expect(describeDue("2027-01-10", today)).toBe("10 Jan");
  });
});

describe("prompt", () => {
  it("gives the model a calendar to look dates up in", () => {
    const p = buildSystemPrompt(today);
    expect(p).toContain("Friday 2026-12-25 (today)");
    expect(p).toContain("Friday 2027-01-01");
  });
});

describe("parseTasks", () => {
  it("reads fenced JSON", () => {
    expect(parseTasks('```json\n{"tasks":[{"title":" Call  Amma ","box":"personal","day":"none","date":null}]}\n```', today).tasks).toEqual([
      { title: "Call Amma", box: "personal", dueOn: null },
    ]);
  });
  it("repairs unknown boxes and bad dates, and drops empty titles", () => {
    const reply = { tasks: [{ title: "Pay fee", box: "money", day: "date", date: "Friday" }, { title: "  " }, null] };
    expect(parseTasks(JSON.stringify(reply), today).tasks).toEqual([{ title: "Pay fee", box: "personal", dueOn: null }]);
  });
  it("works out the date from the day the model names", () => {
    const due = (day: string, date: string | null = null) =>
      parseTasks(JSON.stringify({ tasks: [{ title: "x", box: "classes", day, date }] }), today).tasks[0]?.dueOn;
    expect(due("today")).toBe("2026-12-25");
    expect(due("tomorrow", "2020-12-27")).toBe("2026-12-26");
    expect(due("day after tomorrow")).toBe("2026-12-27");
    expect(due("monday")).toBe("2026-12-28");
    expect(due("friday")).toBe("2027-01-01");
    expect(due("date", "2027-01-15")).toBe("2027-01-15");
    expect(due("none", "2026-12-30")).toBe(null);
    expect(due("someday")).toBe(null);
  });
  it("caps the number of tasks", () => {
    const tasks = Array.from({ length: 30 }, (_, i) => ({ title: `t${i}`, box: "clubs", day: "none", date: null }));
    expect(parseTasks(JSON.stringify({ tasks }), today).tasks).toHaveLength(MAX_TASKS);
  });
  it("throws on a reply that is not a task list", () => {
    expect(() => parseTasks("Sure, I can help!", today)).toThrow();
    expect(() => parseTasks('{"answer":1}', today)).toThrow();
  });
});

describe("distress", () => {
  it("catches plain statements in English, Tamil and Hindi", () => {
    for (const said of [
      "DBMS lab Monday and I want to die",
      "I don’t want to live anymore",
      "main marna chahta hoon",
      "मैं जीना नहीं चाहती",
      "எனக்கு சாகணும் போல இருக்கு",
    ])
      expect(soundsDistressed(said), said).toBe(true);
  });
  it("leaves ordinary tasks alone", () => {
    for (const said of ["Kill the server process", "Essay on suicide prevention", "Deadline for lab", "நாளைக்கு lab submit பண்ணணும்"])
      expect(soundsDistressed(said), said).toBe(false);
  });
  it("drops tasks when the model reports distress", () => {
    const reply = { distress: true, tasks: [{ title: "x", box: "classes", day: "none", date: null }] };
    expect(parseTasks(JSON.stringify(reply), today)).toEqual({ tasks: [], distress: true });
  });
});

describe("parseStep", () => {
  const reply = (over: object) => JSON.stringify({ distress: false, step: "Open the manual", minutes: 3, ...over });
  it("keeps every step to five minutes or less", () => {
    expect(parseStep(reply({})).step).toEqual({ text: "Open the manual", minutes: 3 });
    expect(parseStep(reply({ minutes: 45 })).step?.minutes).toBe(5);
    expect(parseStep(reply({ minutes: -2 })).step?.minutes).toBe(1);
    expect(parseStep(reply({ minutes: "soon" })).step?.minutes).toBe(5);
  });
  it("refuses an empty step or one long enough to be the assignment", () => {
    expect(() => parseStep(reply({ step: " " }))).toThrow();
    expect(() => parseStep(reply({ step: "word ".repeat(60) }))).toThrow();
  });
  it("gives no step when the model reports distress", () => {
    expect(parseStep(reply({ distress: true }))).toEqual({ step: null, distress: true });
  });
});

describe("slips", () => {
  it("counts only moves to a later date", () => {
    const t = make({ dueOn: today });
    expect(reschedule(t, addDays(today, 1), today).slipCount).toBe(1);
    expect(reschedule(t, addDays(today, -1), today).slipCount).toBe(0);
    expect(reschedule(t, null, today).slipCount).toBe(0);
    expect(reschedule(make({}), today, today).slipCount).toBe(0);
  });
  it("steps aside today and returns to the top tomorrow", () => {
    const moved = putOff(make({ id: "moved", dueOn: today }), "2026-12-28", today);
    const other = make({ id: "other" });
    expect(splitNow([moved, other], today).now?.id).toBe("other");
    expect(splitNow([moved, other], addDays(today, 1)).now?.id).toBe("moved");
  });
});

describe("splitNow", () => {
  it("puts due work first, then the most avoided, then the soonest", () => {
    const due = make({ id: "due", dueOn: today });
    const avoided = make({ id: "avoided", dueOn: "2027-01-05", slipCount: 2 });
    const soon = make({ id: "soon", dueOn: "2026-12-26" });
    const undated = make({ id: "undated" });
    const done = make({ id: "done", dueOn: "2026-12-01", doneAt: "2026-12-02T00:00:00Z" });
    const { now, later } = splitNow([undated, done, soon, avoided, due], today);
    expect(now?.id).toBe("due");
    expect(later.map((t) => t.id)).toEqual(["avoided", "soon", "undated"]);
  });
  it("keeps the task being worked on in place", () => {
    const due = make({ id: "due", dueOn: today });
    const working = make({ id: "working" });
    const { now, later } = splitNow([due, working], today, "working");
    expect(now?.id).toBe("working");
    expect(later.map((t) => t.id)).toEqual(["due"]);
    expect(splitNow([due], today, "gone").now?.id).toBe("due");
  });
  it("handles an empty list", () => expect(splitNow([], today)).toEqual({ now: null, later: [] }));
});

describe("limiter", () => {
  it("limits one visitor, then recovers", () => {
    const check = createLimiter(1000);
    for (let i = 0; i < 20; i++) expect(check("a", 0)).toBe("ok");
    expect(check("a", 0)).toBe("visitor");
    expect(check("b", 0)).toBe("ok");
    expect(check("a", 11 * 60_000)).toBe("ok");
  });
  it("limits everyone per day", () => {
    const check = createLimiter(2);
    check("a", 0);
    check("b", 0);
    expect(check("c", 0)).toBe("day");
    expect(check("c", 86_400_001)).toBe("ok");
  });
});

describe("brief", () => {
  it("names three tasks in order and counts the rest", () => {
    const tasks = [
      make({ title: "Submit DBMS lab.", dueOn: "2026-12-24" }),
      make({ title: "Placement form", dueOn: "2026-12-26" }),
      make({ title: "Call Amma" }),
      make({ title: "Hidden" }),
      make({ title: "Hidden too" }),
    ];
    expect(buildBrief(tasks, today, 8)).toBe(
      "Good morning. Start with: Submit DBMS lab, was due yesterday. Next: Placement form, due tomorrow. Then: Call Amma. 2 more on your list.",
    );
  });
  it("says a single task simply, with a far date in full", () =>
    expect(buildBrief([make({ title: "Fees", dueOn: "2027-01-05" })], today, 18)).toBe(
      "Good evening. Start with: Fees, due 5 January.",
    ));
  it("never outgrows what the server accepts", () => {
    const long = make({ title: "x".repeat(5000), dueOn: "2026-10-01" });
    expect(buildBrief(Array(200).fill(long), today, 13).length).toBeLessThanOrEqual(MAX_BRIEF);
  });
});

it("drops a date that a photographed notice never mentions", () => {
  const item = (title: string, day: string, date: string | null) => ({ title, box: "classes", day, date });
  const content = JSON.stringify({
    distress: false,
    tasks: [item("Drive", "date", "2026-12-31"), item("Lab", "date", "2027-01-02"), item("Fees", "tomorrow", null)],
  });
  const due = (notice?: string) => parseTasks(content, today, notice).tasks.map((t) => t.dueOn);
  expect(due("Lab by 2027-01-02, fees tomorrow")).toEqual([null, "2027-01-02", "2026-12-26"]);
  expect(due("Lab 2nd Jan")[1]).toBe("2027-01-02");
  expect(due()[0]).toBe("2026-12-31");
});
