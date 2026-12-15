# Candle Rush: hackathon reference

Research compiled 2026-12-15 from public web pages. Each source has the date it was read. Anything a source did not state is marked **unconfirmed**. Times are converted to US Pacific Standard Time (PST, UTC-8).

---

## 1. Solana Blitz v11 (MagicBlock)

### Dates and deadline
- Format: online, "runs a full week."
- Kickoff livestream: Tue 15 Dec 2026, 6:00 PM Singapore time = 10:00 UTC = **2:00 AM PST, Tue 15 Dec**.
- Submission deadline: **unconfirmed**. The Luma page says only "submit before the deadline." A one-week run points to around 22 Dec, but no source confirms that date or a time.
- When it was read on 2026-12-15, the submission page (build.magicblock.app) showed "Next edition soon" and "No open events to submit to right now." The form may not open v11 until later. Check again before submitting.
- Winners announcement date: **unconfirmed**. A third-party summary says winners are usually announced shortly after the deadline.

### Theme and tracks
- Theme: "Play the Market: Entertainment Finance." This means apps where users trade, collect, compete and win assets they own, with game mechanics on top.
- Tracks: none. The theme is the only focus listed.

### Prizes (USDC)
- 1st: $500
- 2nd: $250
- 3rd: $150
- Wizardio's Choice: $100

### Eligibility and requirements
- Build an MVP.
- Build with the MagicBlock stack: zero-fee transactions (Ephemeral Rollups), VRF and privacy (Private ERs / TEEs), for fully onchain apps on Solana. The page does not say which part is required. Using any one of them appears to count.
- Cross-entry is allowed. Per the Luma page, projects entering CoinGecko's Long Tail hackathon can also enter Blitz v11 if they fit the theme and use the MagicBlock stack.
- Solo builders or small teams (third-party summary; not stated on the v11 page).
- Other eligibility rules (region, prior work): **unconfirmed**.

### Judging criteria
- No official rubric is published (**unconfirmed**).
- A third-party summary (coinlaunch.space) says projects are judged mainly on their use of MagicBlock primitives, and that those using Ephemeral Rollups, Private ERs or VRF score highest. This is labelled a "pro tip," not an official rubric.
- Solana Compass on Blitz v6: all three winners used at least one of ER, Private ER and VRF. Each ran its time-sensitive actions in an ER and settled to Solana. Two of them used VRF to resolve rounds or unlocks.

### Submission form (build.magicblock.app/?stage=blitz#submit)
Four steps: Purpose, About you, Proof of Work, Boost.
- Log in with **Telegram** (required).
- "Submitting for": the event (none open when read).
- Personal: first name, last name, email, country of residence, role(s).
- **Wallet (required)**: connected on the form. Prizes are paid to it.
- Project: name, description, up to 3 categories (DeFi, Payments, Games, AI/Agents, Privacy, Infra, DePIN, Social, Consumer, Other).
- Links: project website, **GitHub repo (must be accessible)**, **pitch and demo**, **explorer link as integration proof**.
- On-chain addresses (optional): program, relayer/app wallet, fee vault. The page checks recent devnet and mainnet activity. "Ordinary transfers and swaps don't count."
- Additional information (optional, free text).
- X account (optional, "tracked on the leaderboard").
- Team members (optional, by Telegram handle).
- The page says the optional fields "strengthen your submission," but not how they are scored.

### Credits and resources
- No API or credit offers were found.
- Docs: https://docs.magicblock.gg. ER quickstart (Rust, Anchor, TypeScript): https://docs.magicblock.gg/pages/ephemeral-rollups-ers/how-to-guide/quickstart.md
- Builder directory: https://build.magicblock.app/builders. Completing a profile unlocks the Telegram builders group.
- Co-working space: https://play.workadventu.re/@/magicblock/magicblock-office/startup

### Sources
- Luma event page: https://luma.com/9psgd8hp (read 2026-12-15)
- Submission page: https://build.magicblock.app/?stage=blitz#submit and https://build.magicblock.app/ (read 2026-12-15)
- Blitz v10 Luma page, for comparison (same theme and prizes, no deadline stated): https://luma.com/hedv5sgh (read 2026-12-15)
- Third-party summary of the Blitz series: https://coinlaunch.space/events-contests/magicblock-solana-blitz-hackathons/ (read 2026-12-15)
- Solana Compass, Blitz v6 recap: https://solanacompass.com/news/magicblock-solana-blitz-v6-41-mobile-apps-three-winners-one-weekend (read 2026-12-15)
- MagicBlock docs home: https://docs.magicblock.gg (read 2026-12-15)

---

## 2. Long Tail: CoinGecko API x Superteam

### Dates and deadline
- Build window: 1 to 15 Dec 2026.
- **Submissions close: 15 Dec 2026, 23:59 UTC = 3:59 PM PST, Tue 15 Dec** (per Solana Compass). The Superteam track listings say only "before the deadline" and give no time, so the exact time is confirmed by one secondary source only. Check the countdown on the listing's Submit button.
- Complimentary API access form closed 12 Dec 2026, 23:59 UTC. Read on 2026-12-15, the Tally form said registrations are no longer accepted.
- Winners announced: 22 Dec 2026.
- Prize plans applied: winners send their CoinGecko account email within 14 days of 22 Dec. Plans are applied by 15 Jan 2027.

### Tracks (5, each with 5 winners)
- Consumer Apps (**best fit for Candle Rush**)
- Trading & Financial Markets
- Analytics, Data & Media
- AI Agents
- Seeker Mobile Apps (sponsored by Solana Mobile; native Android apps for the Solana dApp Store)
- Note: the main hackathon page also showed different labels ("Solana infrastructure," "A product onchain," "Your idea"). The track listings above are the authoritative ones.

### Prizes
- Total pool: $125,000+. That is $31,250 USDC plus CoinGecko API plans valued at $90,432, plus 8 Seeker phones. 25 winners in all.
- Consumer Apps track (same table on the Trading track):

| Place | USDC | CoinGecko API plan | Listed total |
|---|---|---|---|
| 1st | $3,000 | 1-year Lite ($5,988) | $8,988 |
| 2nd | $2,000 | 1-year Lite ($5,988) | $7,988 |
| 3rd | $1,250 | 1-year Lite ($5,988) | $7,238 |
| 4th | none | 1-year Analyst ($1,548) | $1,548 |
| 5th | none | 1-year Analyst ($1,548) | $1,548 |

- Seeker track: $6,250 USDC, 8 Seeker phones and $6,192 in API plans, shared by 5 winners (per-place split **unconfirmed**).
- API plans are subscriptions on the winner's own CoinGecko account. They cannot be cashed out, transferred, paused or extended. Winners who already pay for CoinGecko should make a new account.
- A place can go unawarded if no project meets the bar. Each project can win only one prize.

### Eligibility and rules (from the Consumer Apps listing)
- Open worldwide to individuals and teams, subject to Superteam Earn terms and CoinGecko regional eligibility.
- Must be built during the hackathon. An existing project may enter only with a new, clearly separate feature built from 1 Dec, described in the README.
- One project per track. A team may enter several tracks with different projects. The same project may not be entered in several tracks.
- **CoinGecko API data must be a core part of the product.**
- **Must use Solana**: Solana onchain data, or a user connects a Solana wallet, signs a transaction, pays, or uses a Solana program.
- Mainnet vs devnet: the Consumer listing does not say. The Trading listing's FAQ says **"Either. Paper trading is fine."** Devnet is very likely fine for Consumer too, but that is unconfirmed for that track.
- **Never commit API keys. Leaked keys or fabricated results disqualify an entry.**
- Attribution: CoinGecko data must be attributed wherever it is shown, following the attribution guide. Solana Compass words this as: every screen showing the data must say "Data by Coingecko API." The official guide lists these lines, linked to coingecko.com: "Data provided by CoinGecko," "Price data by CoinGecko," "Source: CoinGecko," or "Powered by CoinGecko API" (linked to the API page). It also asks for the official logo, placed near the data. Safest approach: use "Data by CoinGecko API" or "Powered by CoinGecko API" with the logo, linked, on every screen that shows prices.
- **Not considered for prizes:** slides, mock-ups or concept videos without a working build; projects that mention CoinGecko without using the API meaningfully; templates, starters or Builder Kit recipes with only a new skin; leaked keys; fabricated results; one project entered in several tracks.
- CoinGecko access terms: use the key only for your own project, do not share, sell, publish or resell the data, use one key only, and do not work around rate limits.

### Judging criteria (Consumer Apps)
- **Usefulness**: a real problem for a specific user. "Would someone use it next week?"
- **CoinGecko data at work**: the data drives the product and is used well.
- **Execution**: works end to end, and a judge can run it from the README.
- **Solana integration**: meaningful use of onchain data, wallets, payments, programs, Actions or Blinks.
- **Design and demo**: clear UX and a clear 3-minute story.
- Track lens: could someone new to crypto use it without help? Plain language, no jargon.
- Track prompt: everyday consumer tools that help people "decide, pay, save, or understand." The FAQ adds that tools people use to *do* something go to Consumer, and tools for trading or managing money go to Trading.

### Submission requirements
- Link to a live app or demo (or the repo if there is no UI).
- Public GitHub repo.
- Demo video, **3 minutes max**, on YouTube, Loom or X, viewable by anyone with the link.
- README with:
  - setup steps and an `.env.example` with no real keys
  - a "How CoinGecko API is used" section
  - a "How Solana is used" section
  - 2 to 4 screenshots or GIFs
  - for existing projects: what was built from 1 Dec onward
- CoinGecko attribution wherever data is shown.
- Extra materials (docs, deck) go **in the repo**. A deck is optional, not required.
- Submitted via the "Submit Now" button on the Superteam Earn track listing, which requires a Superteam Earn account. The exact form fields (for example a tweet link, wallet address or contact handle) are **unconfirmed**. Only the items above are listed.

### API credits and offers
- Free CoinGecko **Analyst** plan for registered builders (500k calls, 500 RPM, REST and WebSocket, no webhooks) through 31 Dec 2026. Claimed via https://tally.so/r/4arjxO. **That form closed 12 Dec**, so a new key cannot be claimed this way now.
- Webhooks on request: email support@coingecko.com with subject "[Hackathon] Webhook access."
- Superteam: 20% off CoinGecko API plans for participants (per Solana Compass; claim method **unconfirmed**).
- Builder Kit: https://faint-thicket-5vqq.here.now/ (reference builds, endpoints, AI tool setup). Solana Compass gives the link gcko.io/ao8aje5.
- The Solana network ID in the API is `solana`.
- Help: builders Telegram group linked from the listing; the CoinGecko docs AI assistant; support@coingecko.com.

### Sources
- Consumer Apps listing: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/ (read 2026-12-15)
- Trading & Financial Markets listing (devnet FAQ): https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/ (read 2026-12-15)
- Other track listings (not read in full):
  - https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/
  - https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/
  - https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data/
- Hackathon page: https://superteam.fun/earn/hackathon/long-tail (read 2026-12-15; FAQ answers were blank in the fetched copy)
- Solana Compass writeup: https://solanacompass.com/news/solana-perps-and-prediction-markets-hackathon-offers-51k-as-superteam-and-coingecko-open-the-long-tail-hackathon (read 2026-12-15)
- Solana Mobile prize news: https://pro.edgex.exchange/en-US/news/article/solana-mobile-long-tail-hackathon-prize-pool and https://cryptonews.net/news/other/33851838/ (read 2026-12-15)
- API access form (closed): https://tally.so/r/4arjxO (read 2026-12-15)
- CoinGecko attribution guide: https://brand.coingecko.com/resources/attribution-guide (read 2026-12-15)

---

## 3. How Candle Rush fits each

Concept: 60-second up-or-down rounds on any CoinGecko-tracked coin's live price, long-tail small caps included. Single player vs the house on Solana devnet. Bets and settlement run on MagicBlock Ephemeral Rollups (zero fee, fast). A server proxy calls the CoinGecko API and co-signs entry and exit prices. Play chips only, no real money. A capybara mascot whose mood reflects results. Browser burner wallet, no extension needed.

### Solana Blitz v11: strong fit
- Theme match: "Play the Market / Entertainment Finance" fits a price-prediction game closely.
- Stack: Ephemeral Rollups for bets and settlement meets "build with the MagicBlock stack."
- Long Tail entrants are explicitly allowed to also enter Blitz.
- Possible gaps:
  - **VRF is not required**, but past winners used ER plus VRF and a third-party guide says VRF/PER-using projects score highest. Consider a small VRF feature, for example a random bonus multiplier or capybara loot on win streaks, to show a second primitive.
  - **Onchain proof**: the form wants an explorer link, and optionally program and wallet addresses with real devnet activity ("ordinary transfers and swaps don't count"). Deploy a custom program on devnet and make sure real game transactions (delegate, bet, settle, commit) show on the explorer.
  - **Theme wording** mentions assets users "own." Play chips are not real assets. Consider making chips an SPL token (devnet) or minting a collectible capybara badge, so users hold something onchain.
  - Needs: Telegram login, a prize wallet, a "pitch and demo" link, a public GitHub repo, and a project website (a live URL).
  - Deadline unconfirmed, and the submission form showed no open event on 15 Dec. Watch MagicBlock's X account and Telegram.

### Long Tail (Consumer Apps track): workable fit, with risks
- Meets: CoinGecko data is core (live prices drive every round), Solana is used (wallet signs, program, ER settlement), it works on devnet, the API key stays server-side behind the proxy (no leak), and the long-tail small caps match the hackathon's name.
- Possible gaps and risks:
  - **Deadline is today**: 15 Dec 23:59 UTC = 3:59 PM PST. Submit well before then.
  - **Usefulness criterion**: the Consumer track asks for tools that help people "decide, pay, save, or understand." A betting-style game may score low here. Frame it as a no-money way for newcomers to learn how volatile long-tail coins are (for example a "what you learned" recap per round with the coin's 24h change, market cap and volume). The Trading track's lens ("are the numbers right, and is the risk handled?") fits less well.
  - **Devnet**: allowed per the Trading FAQ ("Either. Paper trading is fine."). The Consumer listing is silent, so this is unconfirmed for Consumer but very likely fine.
  - **Fabricated results disqualify**: entry and exit prices must be real CoinGecko prices. Log the CoinGecko response timestamp with each co-signed price, and do not simulate or interpolate prices in the demo. Note that CoinGecko price refresh may be slower than 60 seconds for some coins (unconfirmed per coin). Show the actual source timestamps.
  - **API key**: the free Analyst key form closed 12 Dec. If no key was claimed, use your own existing key (Demo or paid). Keep it only in server env vars and ship `.env.example` with no values.
  - **Attribution**: show "Data by CoinGecko API" (or "Powered by CoinGecko API") with the CoinGecko logo, linked, on every screen that shows prices.
  - **Not a reskinned recipe**: do not base the app on a Builder Kit recipe with only a new skin.
  - **README must include**: setup steps, `.env.example`, a "How CoinGecko API is used" section, a "How Solana is used" section, 2 to 4 screenshots or GIFs, and judges must be able to run it from the README.
  - **Demo video**: 3 minutes max, public link (YouTube, Loom or X).
  - **Live app link**: needs a hosted URL.
  - **Built from 1 Dec**: fine if all code is new. Commit history helps show it.
  - **One project per track**: enter Candle Rush in Consumer only, not also in Trading.
  - **Seeker track** needs a native Android app, so it does not fit a browser game.
  - A deck is optional (put it in the repo if made). A tweet is not listed as required (form fields unconfirmed).

### What was built (15 Dec), against the gaps above
- **Usefulness / "understand"**: every result card explains the minute in plain words (how far the coin moved, its rank and size, how thinly it trades, its 24h swing). The submission frames Candle Rush as a no-money way to learn how the long tail moves.
- **Real prices only**: entry and exit come from `/simple/price` with CoinGecko's `last_updated_at`; settle requires a newer quote, and the program refunds as a tie if none comes in 3 minutes. No simulated prices in the app or the demo.
- **Attribution**: "Data by CoinGecko API", linked, under every block of CoinGecko data. It uses a small gecko mark, not CoinGecko's official logo file; swap in the official logo from the attribution guide if time allows.
- **Onchain proof for Blitz**: custom program, delegate on devnet, open/settle/refill on the rollup, save progress commits to devnet. Program and house addresses go in the Blitz form.
- **Not done**: VRF and an SPL chip token or collectible (Blitz "assets you own" angle). Both are possible stretch work during Blitz week.
- Status, setup and the remaining steps: `todo.md`. Submission drafts: `docs/submissions.md`.
