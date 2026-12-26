/**
 * Keeps a public link from draining the Sarvam credits.
 * Counts live in memory, so they reset on restart and are kept per server instance.
 */
const PER_VISITOR = 20;
const VISITOR_WINDOW_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

type Window = { count: number; resetAt: number };

export const visitorOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

export function createLimiter(perDay: number) {
  const visitors = new Map<string, Window>();
  let day: Window = { count: 0, resetAt: 0 };

  return function check(visitor: string, now = Date.now()): "ok" | "visitor" | "day" {
    if (now >= day.resetAt) day = { count: 0, resetAt: now + DAY_MS };
    if (visitors.size > 5_000) {
      for (const [key, w] of visitors) if (now >= w.resetAt) visitors.delete(key);
    }

    let mine = visitors.get(visitor);
    if (!mine || now >= mine.resetAt) mine = { count: 0, resetAt: now + VISITOR_WINDOW_MS };
    if (mine.count >= PER_VISITOR) return "visitor";
    if (day.count >= perDay) return "day";

    mine.count += 1;
    day.count += 1;
    visitors.set(visitor, mine);
    return "ok";
  };
}
