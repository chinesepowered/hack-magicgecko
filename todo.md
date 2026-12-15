# Candle Rush: what's left on your computer

Everything that needs your machine, your accounts or your hands, in order. The cloud workspace that built this could not reach Solana devnet, MagicBlock or CoinGecko, so nothing has run against the real network yet. Step 3 is the first real test.

**Long Tail closes Tue 15 Dec 2026 at 3:59 PM Pacific (23:59 UTC).** A comfortable plan: deployed and playing by 12:30 PM, hosted by 1:30 PM, video by 2:45 PM, submitted by 3:30 PM.

---

## 1. Tools (about 15 min, skip what you have)

- Node 20 or newer: `node -v`
- Rust: https://rustup.rs
- Solana CLI (Agave 3.1.x): https://docs.anza.xyz/cli/install, then `agave-install init 3.1.9` if it installs another version. `cargo build-sbf` comes with it.
- ffmpeg, for the video: `brew install ffmpeg` on a Mac.

## 2. Deploy the program to devnet (about 10 min)

```bash
git clone https://github.com/chinesepowered/hack-magicgecko
cd hack-magicgecko
./scripts/deploy.sh
```

It creates `house-keypair.json` (the house key) and the program key, airdrops devnet SOL, builds, deploys, and writes `.env.local`.

- The deploy needs about **3.2 devnet SOL** in the house wallet. If the airdrop is rate limited, the script prints the house address: get SOL for it at https://faucet.solana.com (signing in with GitHub gives more), then run the script again.
- It changes `declare_id!` in `program/programs/candle-rush/src/lib.rs` and `program/Anchor.toml` to your program id. Commit those two files.
- **Never commit** `house-keypair.json`, `program/target/deploy/candle_rush-keypair.json` or `.env.local`. They're in `.gitignore`. Back up both keypairs somewhere private: the house key is the program's upgrade authority.

## 3. Add your CoinGecko key and play one round (about 10 min)

In `.env.local`:
```
COINGECKO_API_KEY=your-key
COINGECKO_API_TIER=demo      # use "pro" for Analyst, Lite or other paid keys
```
Then `npm run dev` and open http://localhost:3000.

Check, in this order:
1. The header says **Solana devnet + MagicBlock ER** (not Practice mode).
2. The first page load creates your player. Under On-chain activity, "Player account on the rollup" opens in the explorer.
3. Play one round and wait for the result. It settles 60 seconds after entry once CoinGecko has a newer price, which can take another minute or two on a Demo key.
4. Tap **Save progress to Solana** once. It should add a transaction to the list.

This is the first test against the real MagicBlock devnet. Everything passed in local tests, but two things could only be checked locally: **Save progress** (the commit back to Solana) and the server clock versus the rollup clock. If something fails, the error shows in the red banner at the top; paste it to your coding agent with this file.

## 4. Host it (about 20 min)

Vercel is simplest: import the GitHub repo, framework Next.js, no other settings.

- Add **every line of `.env.local`** as an environment variable (Production). `HOUSE_SECRET_KEY` and `COINGECKO_API_KEY` stay server-only; never prefix them with `NEXT_PUBLIC_`.
- `NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them.
- Open the live URL in a private window and play one round there too.
- Keep the house wallet topped up: each new player costs it a little rent.

## 5. Screenshots for the README (about 5 min)

From the **live app with real prices**, take 2 to 4 screenshots and save them as:
- `docs/screenshots/01-pick.png` (the long tail list with a coin open)
- `docs/screenshots/02-round.png` (a round counting down)
- `docs/screenshots/03-win.png` (a result card)

Make sure "Data by CoinGecko API" is visible in each. Put the live URL and video link at the top of `README.md`. Commit and push.

## 6. Demo video (about 15 min, mostly waiting)

Narration uses ElevenLabs. The default voice is "Jessica" (young female, warm). Set `ELEVENLABS_VOICE_ID` to use another.

```bash
cd video
npm run setup                                  # once: Playwright + Chromium
ELEVENLABS_API_KEY=your-key APP_URL=https://your-live-url npm run video
```

Output: `video/out/candle-rush-demo.mp4`, about 2:40. It runs one real round, so it takes 3 to 5 minutes. Add `HEADED=1` to watch it record. If the round takes long enough to push the video past 3 minutes, the script warns you; run it again on a busier coin or trim the end.

Watch it once, then upload to YouTube (Unlisted) or Loom, and check the link opens in a private window. Script and scene list: `docs/demo-script.md`. Edit `video/scenes.json` to change what's said.

Don't put the ElevenLabs key in any file in the repo.

## 7. Submit to Long Tail, Consumer Apps (by 3:59 PM Pacific)

The repo is private right now, and Long Tail requires a public one. Make it public on GitHub (Settings, General, Change visibility) once you've checked that no key files are in it.

Use the **Submit Now** button on https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/ (needs a Superteam Earn account). Draft text: `docs/submissions.md`. Links needed: live app, public GitHub repo, video. Enter Consumer Apps only.

## 8. Submit to Solana Blitz v11 (later this week)

https://build.magicblock.app, when it shows v11 as open. Needs a Telegram login and the wallet that receives prizes. Draft text and the program and house addresses to paste: `docs/submissions.md`. The deadline wasn't published on 15 Dec; check MagicBlock's X and Telegram.

---

## Context for a coding agent on this machine

**What it is.** Candle Rush: 60-second up-or-down rounds on any coin's live CoinGecko price, with free chips. Anchor program on Solana devnet with player accounts delegated to a MagicBlock Ephemeral Rollup. Next.js web app with a server-side CoinGecko proxy and a "house" key that co-signs prices. Hackathon entry for CoinGecko x Superteam Long Tail (deadline 15 Dec 23:59 UTC) and MagicBlock Solana Blitz v11. Rules for both are in `hackathon.md`.

**Stack.**
- `program/`: Anchor (anchor-lang 1.0.2 resolving to 1.2.2) + ephemeral-rollups-sdk 0.16.2. One program, `candle_rush`, in `program/programs/candle-rush/src/lib.rs`. Build: `cargo build-sbf --manifest-path program/programs/candle-rush/Cargo.toml --sbf-out-dir program/target/deploy`. No Anchor CLI or IDL is needed.
- Web: Next.js 15 app router, React 19, `@solana/web3.js` v1, TypeScript. Instructions are hand-encoded in `src/lib/candle.ts` (Anchor discriminators, account orders, `Player` decoder, 257-byte layout). Change both sides together.
- `src/lib/coingecko.ts`: server-only CoinGecko client with cache; `src/app/api/coins/[action]`: longtail, top, trending, search, quote, info, chart.
- `src/app/api/game/*`: `status`, `onboard` (house pays: init_player + delegate_player in one devnet transaction), `open` and `settle` (server builds the rollup transaction, adds a fresh CoinGecko price, partially signs as house; the browser burner signs and sends to the rollup).
- `src/lib/game.ts`: `OnchainGame` (burner key in localStorage `candle-rush:burner:v1`) and `PracticeGame` (no program configured).
- `src/components/CandleRush.tsx`: the whole UI. `Capybara.tsx`: Kapi. `Attribution.tsx`: the required "Data by CoinGecko API" line.

**Game rules (enforced in the program).** Start 1,000 chips; stake 10 to all; win pays 2x, loss loses, equal price refunds. Settle needs 60 s elapsed (program clock) and a CoinGecko `last_updated_at` newer than entry; if none after 180 s, the same price is accepted as a tie. Server refuses entry quotes older than 540 s. Refill to 1,000 only when below 10 chips with no round. Prices are USD x 1e12 as u64.

**Run.** `npm ci`, `npm run dev`. Checks: `npm test`, `npm run typecheck`, `npm run build`, and `cd program/tests-magicsvm-rs && cargo test` (MagicSVM end-to-end of the program; needs the built `.so`).

**Env vars.** See `.env.example` and the table in `README.md`. `scripts/deploy.sh` writes `.env.local`.

**Current state (15 Dec, 11 AM Pacific).**
- Program builds; MagicSVM test passes the full flow (delegate, open with a 0-SOL payer, early settle rejected, win, stale price, tie, refill, save, cash out).
- Local end to end (local validator + local MagicBlock ephemeral validator + app + CoinGecko stub) passes onboarding, open, wait, win, loss, refill and save on the rollup. The commit's arrival back on the base layer could not be checked locally because of a local toolchain mismatch.
- `deploy.sh` was tested against a local validator.
- **Not yet run against real devnet, the real MagicBlock rollup or the real CoinGecko API.**

**Known risks to watch.**
- CoinGecko Demo keys refresh prices about once a minute, so some rounds wait a little past 60 s. That's expected; the UI says "Settling with the next CoinGecko price".
- If the server's clock is ahead of the rollup's, settle can be rejected with "round not finished"; the client retries after 3 s and the server adds 1 s of slack.
- If `onboard` fails on devnet with a delegation error, check `NEXT_PUBLIC_ER_VALIDATOR` matches the rollup at `NEXT_PUBLIC_ER_RPC` (MagicBlock lists validators in its docs).
- The `e2e/cg-stub.mjs` CoinGecko stub serves fake prices for local tests only. Never point a deployed app or the demo video at it (`COINGECKO_BASE_URL` must be unset in production).

**Don'ts.** Never commit keys (`.env.local`, `house-keypair.json`, `*-keypair.json`). Every screen with CoinGecko data keeps the attribution. Don't simulate prices anywhere a judge could see.
