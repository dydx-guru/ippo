// Stands in for Sarvam while you work on the interface, so you spend no credits.
// It checks that requests have the documented shape, then returns fixed answers.
import { createServer } from "node:http";

const port = Number(process.env.FAKE_PORT) || 8787;
const TRANSCRIPT = "DBMS lab record tomorrow submit பண்ணணும், then placement form fill பண்ணணும், and call Amma.";

const json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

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
    const tomorrow = messages[0].content.match(/(\d{4}-\d\d-\d\d) \(tomorrow\)/)[1];
    const distress = /can't go on/i.test(said); // type this to see the support screen
    const tasks =
      said === TRANSCRIPT
        ? [
            { title: "Submit DBMS lab record", box: "classes", due_on: tomorrow },
            { title: "Fill placement form", box: "placements", due_on: null },
            { title: "Call Amma", box: "personal", due_on: null },
          ]
        : /^(hi|hello)\b/i.test(said)
          ? []
          : [{ title: said, box: "personal", due_on: null }];
    return json(res, 200, { choices: [{ message: { role: "assistant", content: JSON.stringify({ distress, tasks }) } }] });
  }

  json(res, 404, { error: { message: "no such route" } });
}).listen(port, () => console.log(`Fake Sarvam on http://localhost:${port}`));
