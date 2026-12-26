import { NextResponse } from "next/server";
import { daysBetween, isDate, localToday } from "@/lib/dates";
import { soundsDistressed } from "@/lib/distress";
import { createLimiter, visitorOf } from "@/lib/rateLimit";
import { extractFromNotice, extractTasks, findStep, readPhoto, reason, SarvamError, transcribe } from "@/lib/sarvam";
import type { CaptureError, CaptureResult } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 3 * 1024 * 1024;
const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // Vercel refuses requests over 4.5 MB
const MAX_TEXT = 1_000;
const MAX_TITLE = 200;

const checkLimit = createLimiter(Number(process.env.CAPTURES_PER_DAY) || 300);

const EXTENSION: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/mpeg": "mp3",
};

function fail(status: number, error: string) {
  return NextResponse.json<CaptureError>({ error }, { status });
}

function support(transcript: string) {
  return NextResponse.json<CaptureResult>({ transcript, tasks: [], distress: true });
}

/** The browser knows the student's date; the server only checks that it is plausible. */
function readToday(value: unknown): string {
  const server = localToday();
  return isDate(value) && Math.abs(daysBetween(server, value)) <= 1 ? value : server;
}

const readTitle = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, MAX_TITLE) : "");

/** Takes what the student said, or a photo of a notice. With `stuckOn`, a task title, it returns one small step instead of tasks. */
export async function POST(req: Request) {
  let audio: Blob | null = null;
  let photo: Blob | null = null;
  let typed = "";
  let today: string;
  let stuckOn = "";
  let tried = "";
  try {
    if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("audio");
      audio = file instanceof Blob ? file : null;
      const image = form.get("photo");
      photo = image instanceof Blob ? image : null;
      today = readToday(form.get("today"));
      stuckOn = readTitle(form.get("stuckOn"));
      tried = readTitle(form.get("tried"));
    } else {
      const body = (await req.json()) as { text?: unknown; today?: unknown; stuckOn?: unknown; tried?: unknown };
      typed = typeof body.text === "string" ? body.text.trim() : "";
      today = readToday(body.today);
      stuckOn = readTitle(body.stuckOn);
      tried = readTitle(body.tried);
    }
  } catch {
    return fail(400, "That request couldn't be read. Try again.");
  }

  const type = audio?.type.split(";")[0] ?? "";
  if (photo) {
    if (photo.type !== "image/jpeg" || photo.size === 0) return fail(415, "Ippo can't open that photo. Try another one.");
    if (photo.size > MAX_PHOTO_BYTES) return fail(413, "That photo is too big. Try a smaller one.");
  } else if (audio) {
    if (!EXTENSION[type]) return fail(415, "This browser records in a format Ippo can't read. Type the task instead.");
    if (audio.size === 0) return fail(400, "Nothing was recorded. Try again.");
    if (audio.size > MAX_AUDIO_BYTES) return fail(413, "That recording is too long. Keep it under 30 seconds.");
  } else if (!typed) {
    return fail(400, "Say or type something to add.");
  } else if (typed.length > MAX_TEXT) {
    return fail(413, `That's too long. Keep it under ${MAX_TEXT} characters.`);
  }

  // Ahead of the key check and the limit, so nobody in trouble gets an error instead.
  if (soundsDistressed(typed)) return support(typed);

  if (!process.env.SARVAM_API_KEY && !process.env.SARVAM_BASE_URL) {
    return fail(503, "Ippo isn't connected to Sarvam yet. Add SARVAM_API_KEY to .env.local and restart.");
  }

  const limit = checkLimit(visitorOf(req));
  if (limit === "visitor") return fail(429, "That's a lot in a short time. Wait a few minutes, then try again.");
  if (limit === "day") return fail(429, "Ippo has reached today's limit for everyone. Try again tomorrow.");

  try {
    if (photo) {
      const notice = await readPhoto(photo);
      if (soundsDistressed(notice)) return support("");
      const found = notice ? await extractFromNotice(notice, today) : { tasks: [], distress: false };
      return NextResponse.json<CaptureResult>({ transcript: "", ...found });
    }
    const transcript = audio
      ? await transcribe(new Blob([audio], { type }), `note.${EXTENSION[type]}`)
      : typed;
    if (!transcript) return NextResponse.json<CaptureResult>({ transcript: "", tasks: [], distress: false });
    if (soundsDistressed(transcript)) return support(transcript);
    if (stuckOn) {
      return NextResponse.json<CaptureResult>({ transcript, tasks: [], ...(await findStep(stuckOn, transcript, tried)) });
    }
    return NextResponse.json<CaptureResult>({ transcript, ...(await extractTasks(transcript, today)) });
  } catch (err) {
    console.error("capture failed:", reason(err));
    if (err instanceof SarvamError) {
      if (err.status === 402) return fail(502, "The Sarvam credits have run out.");
      if (err.status === 401 || err.status === 403) return fail(502, "Sarvam didn't accept the API key.");
      if (err.status === 429) return fail(502, "Sarvam is busy. Wait a moment, then try again.");
    }
    if (err instanceof Error && err.name === "TimeoutError") {
      return fail(504, "That took too long. Check your connection, then try again.");
    }
    return fail(502, photo ? "Ippo couldn't read that photo. Try again, or type it instead." : "Ippo couldn't sort that. Try again, or type it instead.");
  }
}
