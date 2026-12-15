# Candle Rush

**Call the next minute on any coin. Learn the long tail without losing a cent.**

Thousands of small crypto coins trade outside the top 100, and most newcomers only find out how wildly they move by losing real money on one. Candle Rush lets you feel it safely: pick any coin CoinGecko tracks, from Bitcoin to something ranked #2,000, call whether its price will be up or down in 60 seconds, and stake free chips. Every bet and settlement is a real Solana transaction on a **MagicBlock Ephemeral Rollup**, so rounds confirm instantly, cost nothing and need no wallet extension. After each round Candle Rush explains in plain words what just happened, while Kapi the capybara relaxes in a hot spring when you win and splashes in when you lose.

| | |
| --- | --- |
| **Live app** | https://candle-rush-eta.vercel.app |
| **Demo video** | https://www.youtube.com/watch?v=hHxFUd0vpko (2:30) |
| **Built for** | CoinGecko x Superteam **Long Tail** (Consumer Apps) and MagicBlock **Solana Blitz v11** ("Play the Market: Entertainment Finance") |
| **Network** | Solana devnet + MagicBlock devnet Ephemeral Rollup |
| **Program** | [`9e9eiP2MUbQcbTKrJVTCyzCThrc5iyC9k7MuV1QSpkJk`](https://explorer.solana.com/address/9e9eiP2MUbQcbTKrJVTCyzCThrc5iyC9k7MuV1QSpkJk?cluster=devnet) on devnet |

![Picking a long-tail coin](docs/screenshots/01-pick.png)

---

## The problem

Nearly all the variety in crypto lives in the long tail: small, thinly traded coins that can jump several percent in a minute. Charts don't give people a feel for that, so most learn it the expensive way, with real money. The on-chain games that could teach it safely are walled off by wallet installs, gas fees and signing popups, and they usually only cover the biggest coins.

## Our solution

| A round counting down | The result, explained |
| --- | --- |
| ![A 60-second round in progress](docs/screenshots/02-round.png) | ![A settled round with its plain-words explanation](docs/screenshots/03-result.png) |

Candle Rush turns the long tail into a one-minute lesson you can't lose money on.

- **Any coin, live data.** Browse the long tail rank by rank, check what's trending, search for anything, or tap **Surprise me**. Every price, chart and stat comes from the CoinGecko API.
- **One-minute rounds, no real money.** Stake free chips on **Up** or **Down**. The round settles on the next real CoinGecko price after 60 seconds: win 2x, lose your stake, or get it back if the price didn't move.
- **A lesson in every result.** The result card explains the minute, for example: *"It ranks #1204 by market cap. Small caps can swing hard on a few trades."* or *"Only 0.8% of its market cap traded today, so prices can jump in gaps."*
- **Fully on-chain, zero friction.** Each player is a Solana program account delegated to a MagicBlock Ephemeral Rollup. Bets confirm instantly and for free, from a burner wallet in the browser that holds **0 SOL**. You open the page and play.
- **Fair by construction.** The program, not the server, enforces the rules: a full 60-second round, an exit price newer than the entry, and checked payouts. Every round links to the Solana Explorer.

## Sponsor tech at a glance

| Sponsor | What we use | Why it matters |
| --- | --- | --- |
| **CoinGecko API** | `/coins/markets`, `/search/trending`, `/search`, `/simple/price` (with `last_updated_at`), `/coins/{id}/market_chart` | Every coin list, chart and stat, and the entry and exit price of every round |
| **MagicBlock** | Ephemeral Rollups SDK (`#[delegate]`, `#[commit]`, `commit`, `commit_and_undelegate`) on the devnet rollup | Instant, zero-fee bets and settlement with a 0-SOL player wallet |
| **Solana** | Anchor program on devnet, PDAs, account delegation, Solana Explorer | Player accounts, game rules, payouts, and progress saved back to the base layer |

---

## CoinGecko API

CoinGecko isn't decoration here. It decides what you can bet on, what you see, and how every round ends.

| Endpoint | How Candle Rush uses it |
| --- | --- |
| `/coins/markets` | The **Long tail** browser, from rank 201 down to rank 2,500 at 100 coins a page, and **Top 50**. Rank, market cap, 24h volume and 1h / 24h / 7d change for every coin. |
| `/search/trending` | The **Trending** tab. |
| `/search` | Search any coin by name or symbol. |
| `/simple/price` with `include_last_updated_at` and `precision=full` | The **entry and exit price of every round**, with CoinGecko's own timestamp. |
| `/coins/{id}/market_chart?days=1` | The 24-hour chart behind each round, with your entry price marked on it. |

**Real prices only.** A round opens only on a CoinGecko quote less than 9 minutes old, and it settles only on a quote whose `last_updated_at` is newer than the entry's. If CoinGecko has no newer price after 3 minutes, the program refunds the round as a tie. Nothing is simulated or interpolated.

**Kind to the rate limit.** All calls go through server routes (`/api/coins/*`) with a short cache and request de-duplication, so many players share one quote. If CoinGecko returns a 429, the server serves the last good answer. The API key never reaches the browser, and the repo ships only `.env.example`.

**Attribution.** Every block of CoinGecko data is labelled **Data by CoinGecko API**, linked to coingecko.com/en/api.

## MagicBlock Ephemeral Rollups

A one-minute game only works if a bet is instant and free. On Solana's base layer every round would cost a fee and a signing popup, so Candle Rush runs the game on a MagicBlock Ephemeral Rollup.

1. **Delegate once.** On a player's first visit, the server's house key creates the player account and delegates it to the MagicBlock devnet rollup in **one transaction** (`init_player` + `delegate_player`, built with the SDK's `#[delegate]` macro). The house pays the rent, so the player never needs SOL.
2. **Play on the rollup.** `open_round`, `settle_round` and `refill` all run on the rollup. They confirm almost instantly and cost nothing, with the player's 0-SOL burner wallet as the fee payer.
3. **Commit back to Solana.** **Save progress** calls `save_progress`, which uses the SDK's `commit` to write the player's chips and stats back to Solana devnet. The program's `cash_out` uses `commit_and_undelegate` to return the account to the base layer for good.

The rollup's own clock enforces the 60-second round, so timing is an on-chain rule, not a server promise.

## Solana

The game is one Anchor program, `candle_rush` (`program/programs/candle-rush/src/lib.rs`).

- **Player account.** A PDA at `["player", wallet]` holds chips, the active round (coin, direction, stake, entry price, its CoinGecko timestamp, open time), the last result, and stats: wins, losses, ties, current and best streak, best chip count and refills.
- **Rules enforced on-chain.** Stakes from 10 chips to all-in. Settle only after 60 seconds and on a newer price, or as a tie after 3 minutes. A win pays 2x, a loss loses the stake, a tie refunds. Refill to 1,000 chips only below 10 chips with no round running. All arithmetic is checked.
- **Who can set a price.** `open_round` needs the player's signature (their call) and the house's (the CoinGecko price). `settle_round` needs the house's signature on the exit price. The program accepts prices only from the house key stored in the player account.
- **Transparent.** The On-chain activity panel links every bet and settlement to the Solana Explorer, and the player account itself can be opened on the rollup.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["Candle Rush UI + Kapi"]
    BW["Burner wallet (0 SOL)"]
  end
  subgraph Server["Next.js server"]
    CG["/api/coins/*<br/>CoinGecko proxy + cache"]
    GAME["/api/game/*<br/>builds txs, co-signs as house"]
  end
  CGAPI[("CoinGecko API")]
  ER["MagicBlock Ephemeral Rollup"]
  SOL["Solana devnet<br/>candle_rush program"]

  UI --> CG --> CGAPI
  UI --> GAME
  GAME -- "fresh quote" --> CGAPI
  GAME -- "tx + house signature" --> BW
  BW -- "open_round / settle_round / refill<br/>instant, free" --> ER
  GAME -- "first visit: init + delegate<br/>(house pays)" --> SOL
  ER -- "save_progress: commit" --> SOL
```

**One round, step by step**

1. The player taps **Up** with 100 chips. The server fetches a fresh CoinGecko quote, builds an `open_round` transaction carrying the price and its timestamp, and signs it as the house.
2. The browser's burner wallet adds its signature and sends it to the rollup, where it confirms instantly at no cost.
3. After 60 seconds the server fetches the next CoinGecko quote. If it's newer than the entry, the server builds and co-signs `settle_round`. If not, the app waits and asks again.
4. The program checks the time and the price timestamp, pays out and updates the stats. Kapi reacts, and the result card explains the move.

---

## Run it yourself

You need Node 20+, Rust, and the Solana CLI (Agave 3.1.x).

```bash
git clone https://github.com/chinesepowered/hack-magicgecko && cd hack-magicgecko
npm ci
./scripts/deploy.sh   # creates keys, funds the house on devnet, builds and deploys the program, writes .env.local
# then add your CoinGecko key to .env.local: COINGECKO_API_KEY=...
npm run dev           # http://localhost:3000
```

With no program configured (`NEXT_PUBLIC_PROGRAM_ID` empty), the app runs in **Practice mode**: the same rules and real CoinGecko prices, with chips kept in the browser.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `COINGECKO_API_KEY` | server only | CoinGecko API key |
| `COINGECKO_API_TIER` | server only | `demo` or `pro` |
| `HOUSE_SECRET_KEY` | server only | House keypair (JSON byte array): pays first-visit rent and co-signs prices |
| `NEXT_PUBLIC_PROGRAM_ID` | public | Deployed `candle_rush` program id |
| `NEXT_PUBLIC_HOUSE_PUBKEY` | public | House public key |
| `NEXT_PUBLIC_SOLANA_RPC` | public | Solana devnet RPC |
| `NEXT_PUBLIC_ER_RPC` | public | MagicBlock rollup RPC (`https://devnet-as.magicblock.app`) |
| `NEXT_PUBLIC_ER_VALIDATOR` | public | Rollup validator to delegate to |

See `.env.example`. Never commit `.env.local`, `house-keypair.json` or any `*-keypair.json`.

## Tests

```bash
npm test                                       # encoding helpers: prices, coin ids, discriminators
npm run typecheck
cargo build-sbf --manifest-path program/programs/candle-rush/Cargo.toml --sbf-out-dir program/target/deploy
cd program/tests-magicsvm-rs && cargo test     # a whole game on MagicSVM
```

The MagicSVM test plays a full game against the real program and delegation flow: create and delegate, open a round with a 0-SOL fee payer, reject an early settle, win, reject a stale price, refund a tie, enforce the refill rule, lose all-in, save progress and cash out.

`e2e/` runs the whole app locally against a local Solana validator, a local MagicBlock ephemeral validator and a **test-only** CoinGecko stub. The stub's prices are fake and are never used in the live app or the demo.

## Project layout

```
program/          Anchor program (candle_rush) and MagicSVM tests
src/app/          Next.js pages and API routes (/api/coins/*, /api/game/*)
src/components/   Game UI, Kapi the capybara, price chart, CoinGecko attribution
src/lib/          Instruction encoding, CoinGecko client, on-chain and practice game clients
scripts/          One-command devnet deploy and house key helpers
e2e/              Local end-to-end harness
video/            Automated demo video (Playwright, narration, ffmpeg)
docs/             Demo script, submission text, screenshots
```

## What's next

- **MagicBlock VRF** for surprise bonus rounds and capybara loot on win streaks.
- **Chips as a devnet SPL token** and a collectible Kapi badge for streaks, so players hold what they earn.
- **Leaderboards** read straight from committed player accounts.

## Credits

Market data by [CoinGecko API](https://www.coingecko.com/en/api). Ephemeral Rollups by MagicBlock ([docs](https://docs.magicblock.gg)). `program/test-utils` is adapted from MagicBlock's engine examples (MIT, see its LICENSE). Built during the hackathon, December 2026.
