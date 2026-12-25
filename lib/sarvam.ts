import { buildSystemPrompt, parseTasks, TASK_SCHEMA } from "./extract";
import type { TaskDraft } from "./types";

const TIMEOUT_MS = 30_000;

export class SarvamError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`Sarvam returned ${status}: ${detail}`);
  }
}

function endpoint(path: string): string {
  return `${process.env.SARVAM_BASE_URL || "https://api.sarvam.ai"}${path}`;
}

async function post(path: string, body: FormData | string): Promise<unknown> {
  const headers: Record<string, string> = { "api-subscription-key": process.env.SARVAM_API_KEY ?? "" };
  if (typeof body === "string") headers["Content-Type"] = "application/json";

  const res = await fetch(endpoint(path), {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new SarvamError(res.status, (await res.text()).slice(0, 500));
  return res.json();
}

/** Saaras v4, code-mixed: Tamil stays in Tamil script and English words stay in English. */
export async function transcribe(audio: Blob, filename: string): Promise<string> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", "saaras:v4");
  form.append("mode", "codemix");
  form.append("language_code", "unknown");
  const json = (await post("/speech-to-text", form)) as { transcript?: string };
  return (json.transcript ?? "").trim();
}

/** Sarvam 105B with reasoning off, because the student is waiting. */
export async function extractTasks(text: string, today: string): Promise<TaskDraft[]> {
  const request = (responseFormat: unknown) =>
    post(
      "/v2/chat/completions",
      JSON.stringify({
        model: "sarvam-105b",
        messages: [
          { role: "system", content: buildSystemPrompt(today) },
          { role: "user", content: text },
        ],
        temperature: 0.2,
        max_tokens: 1500,
        reasoning_effort: null,
        response_format: responseFormat,
      }),
    );

  let json: unknown;
  try {
    json = await request({
      type: "json_schema",
      json_schema: { name: "student_tasks", strict: true, schema: TASK_SCHEMA },
    });
  } catch (err) {
    // The docs do not say whether every model takes a schema, so fall back to plain JSON mode.
    if (!(err instanceof SarvamError) || (err.status !== 400 && err.status !== 422)) throw err;
    json = await request({ type: "json_object" });
  }

  const content = (json as { choices?: { message?: { content?: string | null } }[] }).choices?.[0]?.message
    ?.content;
  if (!content) throw new Error("Sarvam sent an empty reply");
  return parseTasks(content);
}
