// Stands in for Sarvam while you work on the interface, so you spend no credits.
// It checks that requests have the documented shape, then returns fixed answers.
import { createServer } from "node:http";

const port = Number(process.env.FAKE_PORT) || 8787;
const TRANSCRIPT = "DBMS lab record tomorrow submit பண்ணணும், then placement form fill பண்ணணும், and call Amma.";

const json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

/** A quiet hum as base64 WAV, so there is something to play and stop. */
function tone(seconds) {
  const rate = 8000;
  const wav = Buffer.alloc(44 + rate * seconds * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  [[16, 16, 4], [1, 20, 2], [1, 22, 2], [rate, 24, 4], [rate * 2, 28, 4], [2, 32, 2], [16, 34, 2]].forEach(([v, at, size]) =>
    wav.writeUIntLE(v, at, size),
  );
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  for (let i = 0; i < rate * seconds; i++) wav.writeInt16LE(Math.sin((i * 2 * Math.PI * 220) / rate) * 3000, 44 + i * 2);
  return wav.toString("base64");
}

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);

  if (req.url === "/speech-to-text") {
    const form = await new Response(body, { headers: { "Content-Type": req.headers["content-type"] } }).formData();
    const file = form.get("file");
    if (!(file instanceof Blob) || form.get("model") !== "saaras:v4" || form.get("mode") !== "codemix") {
      return json(res, 400, { error: { message: "bad speech request" } });
    }
    console.log(`speech: ${file.name} ${file.type} ${file.size} bytes`);
    return json(res, 200, { request_id: "fake", transcript: TRANSCRIPT, language_code: "ta-IN" });
  }

  if (req.url === "/v2/chat/completions") {
    const { model, messages, response_format: format } = JSON.parse(body);
    if (model !== "sarvam-105b" || messages?.length !== 2 || !format) {
      return json(res, 400, { error: { message: "bad chat request" } });
    }
    const said = messages[1].content;
    console.log(`chat: ${said}`);
    if (format.json_schema?.name === "small_step") {
      const step = { distress: /can't go on/i.test(said), step: "Open the lab manual and list the experiments left.", minutes: 1 };
      return json(res, 200, { choices: [{ message: { role: "assistant", content: JSON.stringify(step) } }] });
    }
    const distress = /can't go on/i.test(said); // type this to see the support screen
    const tasks =
      said === TRANSCRIPT
        ? [
            { title: "Submit DBMS lab record", box: "classes", day: "tomorrow", date: null },
            { title: "Fill placement form", box: "placements", day: "none", date: null },
            { title: "Call Amma", box: "personal", day: "none", date: null },
          ]
        : /^(hi|hello)\b/i.test(said)
          ? []
          : [{ title: said, box: "personal", day: "none", date: null }];
    return json(res, 200, { choices: [{ message: { role: "assistant", content: JSON.stringify({ distress, tasks }) } }] });
  }

  if (req.url === "/doc-ai/v1/job/parse") {
    const form = await new Response(body, { headers: { "Content-Type": req.headers["content-type"] } }).formData();
    const file = form.get("file");
    if (!(file instanceof Blob) || form.get("output_format") !== "md") return json(res, 400, { message: "bad photo request" });
    console.log(`photo: ${file.type} ${file.size} bytes`);
    return json(res, 201, { job_id: "fake", status: "pending", run_id: "fake" });
  }
  if (req.url === "/doc-ai/v1/job/fake/status") return json(res, 200, { job_id: "fake", status: "completed" });
  if (req.url === "/doc-ai/v1/job/fake/results") {
    return json(res, 200, { documents: [{ pages: [{ blocks: [{ text: TRANSCRIPT }] }] }] });
  }

  if (req.url === "/text-to-speech") {
    const { text, model, language_code: language } = JSON.parse(body);
    if (!text || text.length > 2500 || model !== "bulbul:v4-flash" || !language) {
      return json(res, 400, { error: { message: "bad voice request" } });
    }
    console.log(`voice: ${text}`);
    return json(res, 200, { request_id: "fake", audios: [tone(4)] });
  }

  json(res, 404, { error: { message: "no such route" } });
}).listen(port, () => console.log(`Fake Sarvam on http://localhost:${port}`));
