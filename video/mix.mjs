// Mixes the narration onto the recording at each scene's start time -> out/candle-rush-demo.mp4
// Needs ffmpeg on PATH.
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const timeline = JSON.parse(readFileSync("out/timeline.json", "utf8"));
const inputs = ["-y", "-i", "out/raw.webm"];
const filters = [];
let n = 0;
for (const t of timeline) {
  const f = `out/voice/${t.id}.mp3`;
  if (!existsSync(f)) continue;
  n++;
  inputs.push("-i", f);
  const ms = Math.round(t.start * 1000);
  filters.push(`[${n}:a]adelay=${ms}|${ms},volume=1.0[a${n}]`);
}
if (!n) {
  console.error("No narration found in out/voice. Run `npm run voice` first.");
  process.exit(1);
}
const mixIn = Array.from({ length: n }, (_, i) => `[a${i + 1}]`).join("");
filters.push(`${mixIn}amix=inputs=${n}:normalize=0:dropout_transition=0[aout]`);
execFileSync(
  "ffmpeg",
  [
    ...inputs,
    "-filter_complex", filters.join(";"),
    "-map", "0:v", "-map", "[aout]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k",
    "-movflags", "+faststart",
    "out/candle-rush-demo.mp4",
  ],
  { stdio: "inherit" },
);
console.log("Done: video/out/candle-rush-demo.mp4");
