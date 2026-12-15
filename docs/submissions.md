# Submission text (drafts)

Fill in the bracketed links once the app is live and the video is uploaded. Nothing here has been submitted.

---

## Long Tail: Consumer Apps track (Superteam Earn)

Deadline: **Tue 15 Dec 2026, 23:59 UTC (3:59 PM Pacific)**. Submit with the **Submit Now** button on the Consumer Apps listing. Enter Candle Rush in **Consumer Apps only** (one track per project).

**Project name:** Candle Rush

**One-liner:** Call the next minute on any coin, and learn how wild the long tail really is, with free chips and a capybara.

**Links**
- Live app: https://candle-rush-eta.vercel.app
- GitHub: https://github.com/chinesepowered/hack-magicgecko
- Demo video (under 3 min): https://www.youtube.com/watch?v=hHxFUd0vpko

**Description**

There are thousands of small coins on CoinGecko, and most people who get into crypto have no feel for how much they move. Candle Rush lets you find out safely. Pick any coin, from Bitcoin to something ranked #1,400, call whether its price will be up or down in 60 seconds, and stake free play chips. When the round ends, Candle Rush tells you what happened in plain words: how far the coin moved in that minute, how small it is, and how thinly it trades. After a few rounds you understand the long tail far better than a chart could teach you, without risking a cent.

It's made for people new to crypto: no wallet extension, no sign-up, no gas, and no jargon. You open the page and play. Kapi the capybara cheers you on, relaxing in a hot spring when you win and splashing in when you lose.

**How it uses the CoinGecko API**
- `/coins/markets` powers the long-tail browser (rank 201 downward, 100 coins a page) and Top 50, with rank, market cap, volume and 1h / 24h / 7d change.
- `/search/trending` and `/search` let players find any coin.
- `/simple/price` with `last_updated_at` and full precision sets the entry and exit price of every round. Rounds only settle on a newer CoinGecko quote than the entry, so every result is a real CoinGecko price, never a simulated one.
- `/coins/{id}/market_chart` draws the 24-hour chart for each round.
- All calls go through a server proxy with caching, so the key never reaches the browser and many players share one quote. "Data by CoinGecko API" is shown on every screen with prices.

**How it uses Solana**
- An Anchor program on Solana devnet holds each player's chips, the active round and their stats.
- Player accounts are delegated to a **MagicBlock Ephemeral Rollup**, so every bet and settlement is a real on-chain transaction that confirms instantly and is free. The browser's burner wallet holds 0 SOL.
- The program enforces the game: 60-second rounds, a newer price to settle, a tie refund if CoinGecko has no new price after 3 minutes, and checked payouts. Prices are accepted only when co-signed by the house key, which fetches them from CoinGecko.
- "Save progress" commits the player's account back to Solana devnet.

**Built during the hackathon:** all of it, from 15 Dec 2026 (see the commit history).

---

## Solana Blitz v11 (MagicBlock)

The submission page showed no open event on 15 Dec, so this form may open later in the week. Deadline unconfirmed. You need to log in with Telegram and connect the wallet that receives prizes.

- **Project name:** Candle Rush
- **Categories:** Games, Consumer, DeFi
- **Description (short):** 60-second up-or-down rounds on the live CoinGecko price of any coin, long-tail coins included. Bets and settlement run on a MagicBlock Ephemeral Rollup on Solana devnet, so play is instant and free, from a browser wallet with 0 SOL. A server co-signs real CoinGecko prices as the house, the program enforces the rules on the rollup, and progress commits back to Solana. Kapi the capybara reacts to every win and loss.
- **Project website:** https://candle-rush-eta.vercel.app
- **GitHub repo:** https://github.com/chinesepowered/hack-magicgecko (must be public)
- **Pitch and demo:** https://www.youtube.com/watch?v=hHxFUd0vpko
- **Explorer link as integration proof:** https://explorer.solana.com/tx/4iUUt9LBoXysahhpc3zGnazudd9USS4zQMQuh8tGbX2YnipTkKdNa1PFrguc918TrY7ayaUvE7ybco5bb4Tx3VwU?cluster=devnet (`init_player` + `delegate_player` on devnet)
- **Program address:** 9e9eiP2MUbQcbTKrJVTCyzCThrc5iyC9k7MuV1QSpkJk
- **Relayer / app wallet:** DMxX61hKzRFnbzWMxXbie4iwm9bCM9cY7DNKE6WTSmo3 (the house key that pays first-play rent and co-signs prices)
- **Additional information:**
  Candle Rush uses Ephemeral Rollups for the time-sensitive part of the game. `open_round`, `settle_round` and `refill` all run on the rollup with a 0-SOL fee payer, and the program's clock enforces the 60-second round. `save_progress` uses `commit` and `cash_out` uses `commit_and_undelegate` to move state back to Solana. It's tested end to end on MagicSVM (delegate, open, early-settle rejection, win, stale price, tie refund, refill, save, cash out). It's also entered in CoinGecko's Long Tail hackathon, which the Blitz page allows.
