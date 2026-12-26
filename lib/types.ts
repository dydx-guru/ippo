export const BOXES = ["classes", "placements", "clubs", "personal"] as const;
export type Box = (typeof BOXES)[number];

export const BOX_LABEL: Record<Box, string> = {
  classes: "Classes",
  placements: "Placements",
  clubs: "Clubs",
  personal: "Personal",
};

/** What the model returns for one task. */
export type TaskDraft = {
  title: string;
  box: Box;
  /** Local calendar date, YYYY-MM-DD, or null when none was said. */
  dueOn: string | null;
};

export type Task = TaskDraft & {
  id: string;
  /** How many times the student has moved this to a later date. */
  slipCount: number;
  /** The date the student last put this off, or null. */
  putOffOn: string | null;
  createdAt: string;
  doneAt: string | null;
};

/** What the model makes of one capture. When `distress` is true there are never any tasks. */
export type Extraction = { tasks: TaskDraft[]; distress: boolean };
/** One small thing to do when stuck. */
export type Step = { text: string; minutes: number };
/** `step` is set only when the student was answering "I'm stuck". */
export type CaptureResult = Extraction & { transcript: string; step?: Step | null };
export type CaptureError = { error: string };
