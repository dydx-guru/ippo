import { NextResponse } from "next/server";
import { MAX_BRIEF } from "@/lib/brief";
import { createLimiter, visitorOf } from "@/lib/rateLimit";
import { reason, speak } from "@/lib/sarvam";
import type { CaptureError } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const checkLimit = createLimiter(200);

const fail = (status: number, error: string) => NextResponse.json<CaptureError>({ error }, { status });

/** Speaks the brief. The screen shows the same words, so any failure here still leaves the student with them. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_BRIEF) return fail(400, "That brief can't be read aloud.");
  if (!process.env.SARVAM_API_KEY && !process.env.SARVAM_BASE_URL) return fail(503, "Ippo isn't connected to Sarvam yet.");
  if (checkLimit(visitorOf(req)) !== "ok") return fail(429, "Too many briefs for now.");

  try {
    return new Response(await speak(text), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("brief failed:", reason(err));
    return fail(502, "Ippo couldn't speak.");
  }
}
