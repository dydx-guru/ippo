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

export type CaptureResult = { transcript: string; tasks: TaskDraft[] };
export type CaptureError = { error: string };
