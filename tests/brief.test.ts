import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/brief/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ask = (text: string) =>
  POST(new Request("http://localhost/api/brief", { method: "POST", body: JSON.stringify({ text }) }));

it("returns the decoded audio", async () => {
  vi.stubEnv("SARVAM_API_KEY", "test");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ audios: [btoa("sound")] })));
  const res = await ask("Good morning.");
  expect(res.headers.get("content-type")).toBe("audio/mpeg");
  expect(await res.text()).toBe("sound");
});

it("refuses long text without calling Sarvam", async () => {
  vi.stubEnv("SARVAM_API_KEY", "test");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await ask("x".repeat(1001))).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
