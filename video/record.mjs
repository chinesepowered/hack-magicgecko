// Records the Candle Rush demo against a running app (ideally the deployed, on-chain one),
// following scenes.json. Writes out/raw.webm and out/timeline.json (when each scene starts).
// Env: APP_URL (default http://localhost:3000), HEADED=1 to watch it.
import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, renameSync, existsSync } from "node:fs";

const APP = process.env.APP_URL || "http://localhost:3000";
const W = 1600, H = 900;
const { scenes } = JSON.parse(readFileSync(new URL("./scenes.json", import.meta.url)));
const durations = existsSync("out/voice/durations.json")
  ? JSON.parse(readFileSync("out/voice/durations.json", "utf8"))
  : Object.fromEntries(scenes.map((s) => [s.id, s.text.split(/\s+/).length / 2.6]));
mkdirSync("out/video", { recursive: true });

const browser = await chromium.launch({
  headless: !process.env.HEADED,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] } : {}),
});

// 1) Warm-up (not recorded): creates the burner wallet and the on-chain player account,
//    so the recording starts on a ready game.
{
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const page = await ctx.newPage();
  await page.goto(APP, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !document.querySelector(".banner.info"), null, { timeout: 120_000 });
  const err = await page.locator(".banner.error").textContent().catch(() => null);
  if (err) console.warn("Warm-up shows an error banner:", err);
  await ctx.storageState({ path: "out/state.json" });
  await ctx.close();
}

// 2) Recorded run.
const ctx = await browser.newContext({
  viewport: { width: W, height: H },
  storageState: "out/state.json",
  recordVideo: { dir: "out/video", size: { width: W, height: H } },
});
const page = await ctx.newPage();
const t0 = Date.now();
const timeline = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A visible cursor, since headless recordings don't show one.
await page.addInitScript(() => {
  window.addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.id = "demo-cursor";
    Object.assign(c.style, {
      position: "fixed", left: "0px", top: "0px", width: "22px", height: "22px", borderRadius: "50%",
      background: "rgba(245,158,11,0.55)", border: "2px solid #fff", boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
      zIndex: 99999, pointerEvents: "none", transform: "translate(-50%,-50%)", transition: "left .45s ease, top .45s ease",
    });
    document.body.appendChild(c);
    document.addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; });
  });
});

async function point(locator) {
  const box = await locator.boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  await sleep(350);
}
async function click(locator) {
  await point(locator);
  await locator.click();
}

await page.goto(APP, { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.querySelector(".banner.info"), null, { timeout: 120_000 });
await sleep(800);

for (const s of scenes) {
  // The round lasts 60 s or more: hold the result narration until the result card is on screen.
  if (s.action === "result") await page.locator(".result").waitFor({ timeout: 240_000 });
  const start = (Date.now() - t0) / 1000;
  timeline.push({ id: s.id, start });
  const minMs = (durations[s.id] ?? 5) * 1000 + 500;
  const began = Date.now();
  console.log(`[${start.toFixed(1)}s] ${s.id}`);
  switch (s.action) {
    case "home":
      await page.mouse.move(W / 2, H / 2);
      break;
    case "browse": {
      await click(page.getByRole("button", { name: "Long tail" }));
      await sleep(1500);
      await page.locator(".coin-list").hover();
      await page.mouse.wheel(0, 500);
      await sleep(1500);
      await click(page.getByRole("button", { name: "Smaller" }));
      await sleep(2000);
      await click(page.getByRole("button", { name: "Search" }));
      await page.locator("input.search").pressSequentially("bonk", { delay: 120 });
      await sleep(2000);
      await click(page.getByRole("button", { name: "Long tail" }));
      break;
    }
    case "surprise":
      await click(page.getByRole("button", { name: /Surprise me/ }).first());
      await page.locator(".coin-head").waitFor({ timeout: 20_000 });
      await sleep(1500);
      await point(page.locator(".chart"));
      break;
    case "bet-up":
      await click(page.getByRole("button", { name: "100", exact: true }));
      await sleep(700);
      await click(page.getByRole("button", { name: /Up in/ }));
      await page.locator(".round-box").waitFor({ timeout: 30_000 });
      break;
    case "wait":
      await point(page.locator(".kapi"));
      break;
    case "result":
      await page.locator(".result").waitFor({ timeout: 240_000 });
      await point(page.locator(".result"));
      break;
    case "chain":
      await point(page.locator(".txlog"));
      break;
    case "outro":
      await page.mouse.move(W - 200, 80, { steps: 20 });
      break;
  }
  const left = minMs - (Date.now() - began);
  if (left > 0) await sleep(left);
}
const end = (Date.now() - t0) / 1000;
timeline.push({ id: "_end", start: end });
await sleep(800);
await ctx.close();
await browser.close();

const webm = readdirSync("out/video").filter((f) => f.endsWith(".webm")).map((f) => `out/video/${f}`).pop();
renameSync(webm, "out/raw.webm");
writeFileSync("out/timeline.json", JSON.stringify(timeline, null, 2));
console.log(`Recorded ${end.toFixed(1)}s to out/raw.webm`);
if (end > 180) console.warn("Longer than 3 minutes. Trim scenes.json text so the video fits the Long Tail limit.");
