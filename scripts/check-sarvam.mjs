// Makes three small real calls to confirm your key and the request formats.
//   npm run check:sarvam
// It speaks a Tamil-English sentence with Bulbul, transcribes it with Saaras,
// then asks Sarvam 105B for JSON. Costs well under one rupee at list prices.
const key = process.env.SARVAM_API_KEY;
if (!key) {
  console.error("SARVAM_API_KEY is empty in .env.local");
  process.exit(1);
}
const base = "https://api.sarvam.ai";
const auth = { "api-subscription-key": key };

async function call(name, path, init) {
  const started = Date.now();
  const res = await fetch(base + path, { method: "POST", ...init });
  const text = await res.text();
  console.log(`${res.ok ? "ok  " : "FAIL"} ${name}: ${res.status} in ${Date.now() - started} ms`);
  if (!res.ok) console.log(`     ${text.slice(0, 400)}`);
  return res.ok ? JSON.parse(text) : null;
}
const asJson = (body) => ({
  headers: { ...auth, "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const spoken = await call(
  "Bulbul (text to speech)",
  "/text-to-speech",
  asJson({ text: "நாளைக்கு DBMS lab record submit பண்ணணும், and call Amma.", language_code: "ta-IN", model: "bulbul:v4-flash" }),
);

let said = "Submit DBMS lab record tomorrow and call Amma";
if (spoken?.audios?.[0]) {
  const form = new FormData();
  form.append("file", new Blob([Buffer.from(spoken.audios[0], "base64")], { type: "audio/wav" }), "note.wav");
  form.append("model", "saaras:v4");
  form.append("mode", "codemix");
  form.append("language_code", "unknown");
  const heard = await call("Saaras (speech to text)", "/speech-to-text", { headers: auth, body: form });
  if (heard?.transcript) {
    said = heard.transcript;
    console.log(`     heard: ${said}`);
  }
}

const schema = {
  type: "object",
  properties: { tasks: { type: "array", items: { type: "string" } } },
  required: ["tasks"],
  additionalProperties: false,
};
const reply = await call(
  "Sarvam 105B (with a schema)",
  "/v2/chat/completions",
  asJson({
    model: "sarvam-105b",
    messages: [{ role: "user", content: `List the tasks in this note as JSON {"tasks":[...]}: ${said}` }],
    max_tokens: 400,
    temperature: 0.2,
    reasoning_effort: null,
    response_format: { type: "json_schema", json_schema: { name: "tasks", strict: true, schema } },
  }),
);
if (reply) console.log(`     replied: ${reply.choices?.[0]?.message?.content}`);
