# Candle Rush

**Call the next minute on any coin.** Candle Rush is a 60-second up-or-down game on the live price of any coin CoinGecko tracks, including the long tail of small coins most people never look at. Bets and settlements run on a **MagicBlock Ephemeral Rollup** on **Solana devnet**, so every round is a real on-chain transaction that confirms instantly and costs the player nothing. Kapi the capybara keeps you company: calm in a hot spring when you win, splashing into it when you lose.

You play with free play chips, never real money. After each round Candle Rush explains what just happened (how far the coin moved, how small it is, how thinly it trades), so every round teaches you something about how the long tail behaves.

- Live app: _add your URL here_
- Demo video: _add your link here_
- Built for: CoinGecko x Superteam **Long Tail** hackathon (Consumer Apps) and MagicBlock **Solana Blitz v11** ("Play the Market: Entertainment Finance")

![Screenshot: picking a long-tail coin](docs/screenshots/01-pick.png)
![Screenshot: a round in progress](docs/screenshots/02-round.png)
![Screenshot: a win, Kapi in the hot spring](docs/screenshots/03-win.png)

## How to play

1. Pick a coin: browse the **Long tail** tab (rank 201 and below, with Bigger and Smaller to page through), **Trending**, **Top 50**, search any coin, or tap **Surprise me**.
2. Call it: **Up** or **Down**, and stake 10 to all of your chips. You start with 1,000.
3. Wait one minute. The round settles on the next fresh CoinGecko price after 60 seconds. A right call pays 2x your stake, a wrong call loses it, and an unchanged price refunds it. Run out of chips and you can refill for free.

## How CoinGecko API is used

All market data comes from the CoinGecko API, called only from the server so the API key never reaches the browser.

| Endpoint | Used for |
| --- | --- |
| `/coins/markets` | Long tail lists (100 coins a page, starting at rank 201 and going down to 2,500), Top 50, and each coin's rank, market cap, volume and 1h / 24h / 7d change |
| `/search/trending` | Trending tab |
| `/search` | Search any coin by name or symbol |
| `/simple/price` with `include_last_updated_at` and `precision=full` | The entry and exit price of every round, with CoinGecko's own timestamp |
| `/coins/{id}/market_chart?days=1` | The 24-hour chart behind each round |

- The `/api/coins/*` routes proxy CoinGecko with a short in-memory cache and request de-duplication, so many players share one quote and the app stays inside the rate limit. On a 429 it serves the last good answer.
- Rounds are only priced with real CoinGecko quotes. The server refuses to open a round on a quote older than 9 minutes and only settles on a quote whose `last_updated_at` is newer than the entry quote.
- Every screen that shows CoinGecko data shows **Data by CoinGecko API**, linking to coingecko.com/en/api.
- Works with a Demo key (`COINGECKO_API_TIER=demo`) or a paid key (`pro`).

## How Solana is used

Candle Rush is an Anchor program (`program/programs/candle-rush`) that uses the MagicBlock Ephemeral Rollups SDK.

- **Player account.** Each player has a PDA (`["player", wallet]`) holding chips, the active round, the last result and stats (wins, losses, ties, streak, best streak, best chips, refills).
- **Delegation to the rollup.** On first play the server's house key pays the rent, creates the player account and delegates it to the MagicBlock devnet rollup (`delegate_player`). From then on all game transactions go to the rollup.
- **Zero-fee rounds.** `open_round`, `settle_round` and `refill` run on the Ephemeral Rollup, where transactions are free. The player's browser holds a burner wallet with **0 SOL**: no extension, no popup, no gas.
- **Fair prices.** Both price-bearing instructions are co-signed by the house key, which is the only key the program accepts prices from. The program itself enforces the rules: the round must have lasted 60 seconds, the exit quote must be newer than the entry quote (or, after 3 minutes with no new quote, the round is refunded as a tie), stakes must be in range, and payouts are checked math.
- **Back to Solana.** **Save progress** (`save_progress`) commits the player account from the rollup back to Solana devnet, and `cash_out` commits and undelegates it.
- Every bet and settlement links to the Solana Explorer (rollup transactions open with the rollup as a custom RPC).

```
Browser (burner wallet, 0 SOL)
   |  sign open/settle                      CoinGecko API
   v                                             ^
Next.js server  --- fetch quote, co-sign as house ---+
   |  first play: init + delegate (house pays)
   v
Solana devnet  <-- commit (Save progress) --  MagicBlock Ephemeral Rollup
                     delegate -->             open_round / settle_round / refill
```

## Run it yourself

You need Node 20+, Rust, and the Solana CLI (Agave 3.1.x).

```bash
git clone https://github.com/chinesepowered/hack-magicgecko && cd hack-magicgecko
npm ci
./scripts/deploy.sh        # makes keys, funds the house on devnet, builds and deploys the program, writes .env.local
# add your CoinGecko key to .env.local: COINGECKO_API_KEY=...
npm run dev                # http://localhost:3000
```

Without a deployed program (no `NEXT_PUBLIC_PROGRAM_ID`), the app runs in **Practice mode**: same rules and real CoinGecko prices, with chips kept in the browser.

### Environment variables

See `.env.example`.

| Name | Where | What |
| --- | --- | --- |
| `COINGECKO_API_KEY` | server only | Your CoinGecko API key |
| `COINGECKO_API_TIER` | server only | `demo` or `pro` |
| `HOUSE_SECRET_KEY` | server only | House keypair as a JSON byte array. Pays first-play rent and co-signs prices |
| `NEXT_PUBLIC_PROGRAM_ID` | public | Deployed program id |
| `NEXT_PUBLIC_HOUSE_PUBKEY` | public | House public key |
| `NEXT_PUBLIC_SOLANA_RPC` | public | Solana devnet RPC |
| `NEXT_PUBLIC_ER_RPC` | public | MagicBlock rollup RPC, `https://devnet-as.magicblock.app` |
| `NEXT_PUBLIC_ER_VALIDATOR` | public | Rollup validator to delegate to |

Never commit `.env.local`, `house-keypair.json` or any `*-keypair.json`; `.gitignore` already excludes them.

### Deploying the web app

Any Node host works (for example Vercel). Set the variables above in the host's settings, then `npm run build && npm start`. The house wallet pays a small amount of devnet SOL in rent for each new player, so keep it topped up from the devnet faucet.

## Tests

```bash
npm test                                   # encoding helpers
npm run typecheck
cd program && cargo build-sbf              # build the program
cd tests-magicsvm-rs && cargo test         # full rollup flow on MagicSVM
```

The MagicSVM test walks a whole game: create, delegate, open with a 0-SOL payer, early settle rejected, win, stale price rejected, tie refund, refill rules, all-in loss, save progress, cash out.

`e2e/` has scripts that run a local Solana validator, a local MagicBlock ephemeral validator, the app and a **test-only** CoinGecko stub, for checking the full flow offline. The stub's prices are fake and must never be used for screenshots or the demo.

## Demo video

`video/` records the demo against the running app: ElevenLabs narration, a Playwright screen recording and an ffmpeg mix. See `docs/demo-script.md`.

```bash
cd video && npm run setup
ELEVENLABS_API_KEY=... APP_URL=https://your-app npm run video   # -> video/out/candle-rush-demo.mp4
```

## Project layout

```
program/            Anchor program + MagicSVM tests
src/app/            Next.js pages and API routes (/api/coins/*, /api/game/*)
src/components/     CandleRush UI, Kapi the capybara, chart, attribution
src/lib/            Shared encoding, CoinGecko client, game clients (on-chain and practice)
scripts/            deploy.sh, house key helpers
e2e/                Local end-to-end harness
video/              Demo video recorder
docs/               Demo script, submission text
```

## Credits

`program/test-utils` is adapted from MagicBlock's engine examples (MIT, see its LICENSE). Market data by [CoinGecko API](https://www.coingecko.com/en/api).
