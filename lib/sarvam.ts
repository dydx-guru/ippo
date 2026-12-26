import { buildSystemPrompt, DISTRESS_RULE, parseTasks, TASK_SCHEMA } from "./extract";
import { buildStepPrompt, parseStep, STEP_SCHEMA } from "./stuck";
import type { Extraction } from "./types";

const TIMEOUT_MS = 30_000;

export class SarvamError extends Error {
  constructor(
    readonly status: number,
  ) {
    super(`Sarvam returned ${status}`);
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
  if (!res.ok) throw new SarvamError(res.status);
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
async function askForJson(system: string, user: string, name: string, schema: object): Promise<string> {
  const request = (responseFormat: unknown) =>
    post(
      "/v2/chat/completions",
      JSON.stringify({
        model: "sarvam-105b",
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.2,
        max_tokens: 1500,
        reasoning_effort: null,
        response_format: responseFormat,
      }),
    );

  let json: unknown;
  try {
    json = await request({ type: "json_schema", json_schema: { name, strict: true, schema } });
  } catch (err) {
    // The docs do not say whether every model takes a schema, so fall back to plain JSON mode.
    if (!(err instanceof SarvamError) || (err.status !== 400 && err.status !== 422)) throw err;
    json = await request({ type: "json_object" });
  }

  const content = (json as { choices?: { message?: { content?: string | null } }[] }).choices?.[0]?.message
    ?.content;
  if (!content) throw new Error("Sarvam sent an empty reply");
  return content;
}

/** Describes a failure for the logs. Leaves out reply text, which can hold what the student said. */
export function reason(err: unknown): string {
  if (err instanceof SyntaxError) return "Model reply was not valid JSON";
  return err instanceof Error ? `${err.name}: ${err.message}` : "Unknown error";
}

/** Tries once more when Sarvam stumbles or its reply can't be read. Refusals and timeouts are final. */
async function retryOnce<T>(attempt: () => Promise<T>): Promise<T> {
  try {
    return await attempt();
  } catch (err) {
    const final = err instanceof SarvamError ? err.status < 500 : err instanceof Error && err.name === "TimeoutError";
    if (final) throw err;
    console.warn("trying Sarvam again:", reason(err));
    return attempt();
  }
}

export async function extractTasks(text: string, today: string): Promise<Extraction> {
  return retryOnce(async () =>
    parseTasks(await askForJson(buildSystemPrompt(today), text, "student_tasks", TASK_SCHEMA), today),
  );
}

/** One step of five minutes or less for a student who is stuck on `task`. */
export async function findStep(task: string, blocker: string, tried: string) {
  const said = [`Task: ${task}`, tried && `Step already tried: ${tried}`, `What got in the way: ${blocker}`];
  const user = said.filter(Boolean).join("\n");
  return retryOnce(async () =>
    parseStep(await askForJson(buildStepPrompt(DISTRESS_RULE), user, "small_step", STEP_SCHEMA)),
  );
}

/** Bulbul v4 Flash, as MP3. */
export async function speak(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const body = JSON.stringify({
    text,
    language_code: "en-IN",
    model: "bulbul:v4-flash",
    speaker: "simran_enhi_companion",
    output_audio_codec: "mp3",
  });
  return retryOnce(async () => {
    const json = (await post("/text-to-speech", body)) as { audios?: string[] };
    if (!json.audios?.[0]) throw new Error("Sarvam sent no audio");
    return Uint8Array.from(Buffer.from(json.audios[0], "base64"));
  });
}
