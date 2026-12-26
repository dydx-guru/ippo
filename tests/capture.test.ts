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
