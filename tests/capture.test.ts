import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/capture/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const say = (text: string) =>
  POST(new Request("http://localhost/api/capture", { method: "POST", body: JSON.stringify({ text }) }));

it("shows support even when Sarvam isn't set up", async () => {
  vi.stubEnv("SARVAM_API_KEY", "");
  vi.stubEnv("SARVAM_BASE_URL", "");
  expect(await (await say("I want to die")).json()).toMatchObject({ distress: true, tasks: [] });
  expect((await say("Call Amma")).status).toBe(503);
});

const reply = (content: string) => Response.json({ choices: [{ message: { content } }] });
const good = '{"distress":false,"tasks":[{"title":"Call Amma","box":"personal","day":"none","date":null}]}';

it("tries again after an unreadable reply, and keeps it out of the logs", async () => {
  vi.stubEnv("SARVAM_API_KEY", "test");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const fetch = vi.fn().mockResolvedValueOnce(reply('{"tasks": Call Amma}')).mockResolvedValueOnce(reply(good));
  vi.stubGlobal("fetch", fetch);
  expect(await (await say("Call Amma")).json()).toMatchObject({ tasks: [{ title: "Call Amma" }] });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(warn.mock.calls)).not.toContain("Amma");
});

it("does not try again when the credits have run out", async () => {
  vi.stubEnv("SARVAM_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fetch = vi.fn().mockResolvedValue(new Response("", { status: 402 }));
  vi.stubGlobal("fetch", fetch);
  expect((await say("Call Amma")).status).toBe(502);
  expect(fetch).toHaveBeenCalledTimes(1);
});

const snap = (type = "image/jpeg") => {
  const form = new FormData();
  form.append("photo", new Blob(["x"], { type }), "p");
  return POST(new Request("http://localhost/api/capture", { method: "POST", body: form }));
};

it("reads a photo, waits for the job, and sorts the text with real dates", async () => {
  vi.stubEnv("SARVAM_API_KEY", "test");
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ job_id: "j1" }, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ status: "running" }))
    .mockResolvedValueOnce(Response.json({ status: "completed" }))
    .mockResolvedValueOnce(Response.json({ documents: [{ pages: [{ blocks: [{ text: "Call by 04.01.2027" }, { text: null }] }] }] }))
    .mockResolvedValueOnce(reply(good));
  vi.stubGlobal("fetch", fetch);
  expect(await (await snap()).json()).toMatchObject({ transcript: "", tasks: [{ title: "Call Amma" }] });
  expect(fetch.mock.calls[4]![1].body).toContain("Call by 2027-01-04");
});

it("turns away other files, and reports a job that failed", async () => {
  vi.stubEnv("SARVAM_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ job_id: "j1" }))
    .mockResolvedValueOnce(Response.json({ status: "failed" }));
  vi.stubGlobal("fetch", fetch);
  expect((await snap("application/pdf")).status).toBe(415);
  expect(fetch).not.toHaveBeenCalled();
  expect((await snap()).status).toBe(502);
});
