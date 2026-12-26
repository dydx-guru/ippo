import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/capture/route";

afterEach(() => vi.unstubAllEnvs());

const say = (text: string) =>
  POST(new Request("http://localhost/api/capture", { method: "POST", body: JSON.stringify({ text }) }));

it("shows support even when Sarvam isn't set up", async () => {
  vi.stubEnv("SARVAM_API_KEY", "");
  vi.stubEnv("SARVAM_BASE_URL", "");
  expect(await (await say("I want to die")).json()).toMatchObject({ distress: true, tasks: [] });
  expect((await say("Call Amma")).status).toBe(503);
});
