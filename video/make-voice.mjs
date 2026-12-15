// Generates one narration MP3 per scene with ElevenLabs text-to-speech.
// Env: ELEVENLABS_API_KEY (required), ELEVENLABS_VOICE_ID (optional; default is a young female premade voice),
//      ELEVENLABS_MODEL (optional, default eleven_multilingual_v2).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) {
  console.error("Set ELEVENLABS_API_KEY first (in your shell or video/.env).");
  process.exit(1);
}
// "Jessica": young, expressive American female premade voice. Swap with any voice id from your ElevenLabs library.
const VOICE = process.env.ELEVENLABS_VOICE_ID || "cgSgspJ2msm6clMCkdW9";
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
const { scenes } = JSON.parse(readFileSync(new URL("./scenes.json", import.meta.url)));
mkdirSync("out/voice", { recursive: true });

const durations = {};
for (const s of scenes) {
  const file = `out/voice/${s.id}.mp3`;
  const textFile = `out/voice/${s.id}.txt`;
  const cached = existsSync(file) && existsSync(textFile) && readFileSync(textFile, "utf8") === s.text + VOICE;
  if (!cached) {
    process.stdout.write(`Voicing ${s.id}... `);
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": KEY, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({
        text: s.text,
        model_id: MODEL,
        voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true },
      }),
    });
    if (!res.ok) {
      console.error(`\nElevenLabs error ${res.status}: ${await res.text()}`);
      process.exit(1);
    }
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    writeFileSync(textFile, s.text + VOICE);
    console.log("ok");
  }
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString();
  durations[s.id] = Number(out.trim());
}
writeFileSync("out/voice/durations.json", JSON.stringify(durations, null, 2));
const total = Object.values(durations).reduce((a, b) => a + b, 0);
console.log(`Narration total: ${total.toFixed(1)}s (the round wait adds a little on top).`);
