# Candle Rush demo video script

Target length: about 2:40 (limit is 3:00). About 326 words of narration at a relaxed pace.

The video is recorded automatically by `video/`: a text-to-speech voice reads each scene, Playwright plays the live app while it talks, and ffmpeg mixes them. The narration below is the same text as `video/scenes.json`. Edit that file to change what is said, then re-run `npm run video`.

Record it against the **deployed app with a real CoinGecko key**, never against the e2e stub, because the hackathon disqualifies fabricated prices.

| # | On screen | Narration |
| --- | --- | --- |
| 1 | Home screen, Long tail list | Hi! This is Candle Rush. There are thousands of small crypto coins out there, and most people have no idea how wildly they move. Candle Rush lets you feel it, in sixty-second rounds, with free play chips instead of real money. |
| 2 | Scrolls the long tail list, pages to smaller coins, searches for bonk | Every coin here comes live from the CoinGecko API. The long tail tab lists coins ranked two hundred to over a thousand by market cap. You can also search any coin, or check what's trending. |
| 3 | Taps Surprise me, coin card and 24h chart appear | Feeling lucky? Tap surprise me, and Kapi, our capybara, picks a random long-tail coin. You get its price, rank, market cap, volume, and a twenty-four hour chart, all from CoinGecko. |
| 4 | Picks 100 chips, taps Up | Now I make my call. I think it goes up in the next sixty seconds, so I stake one hundred chips on up. |
| 5 | Round timer counting down, Kapi nervous | That bet just ran on a MagicBlock Ephemeral Rollup on Solana devnet. It confirmed almost instantly, and it cost nothing. My browser holds a burner wallet with zero SOL, so there's no wallet popup and no gas. |
| 6 | Round timer counting down, Kapi nervous | To keep it fair, our server fetches the price from CoinGecko and co-signs it on chain as the house, together with CoinGecko's own timestamp. The program checks the round lasted a full minute, and settles only on a newer price. |
| 7 | Round timer counting down, Kapi nervous | While we wait, Kapi gets a little nervous. Kapi relaxes in a hot spring when you win, and falls in with a splash when you lose. |
| 8 | Result card with the lesson, Kapi in the hot spring or splashing | And there's the result! The round settled on the rollup, my chips updated, and Candle Rush explains what just happened: how far the coin moved, how small it is, and how thinly it trades. That's the part I love. Every round teaches you something about the long tail. |
| 9 | Points at the on-chain activity list of rollup transactions | Every bet and settlement is a real transaction you can open in the Solana explorer. Save progress commits your stats from the rollup back to Solana devnet. |
| 10 | Stays on the result, cursor to the chip count | Candle Rush. Live CoinGecko data, instant rounds on MagicBlock, and a capybara who believes in you. Thanks for watching! |

## If you record by hand instead

1. Open the live app in a clean browser window at 1600x900.
2. Follow the table above, top to bottom. A round takes at least 60 seconds, and up to about 2 minutes when CoinGecko has not refreshed the coin yet, so pick a coin that is moving (Trending or the first long-tail pages).
3. Keep the "Data by CoinGecko API" line visible whenever prices are on screen.
4. Upload to YouTube (Unlisted is fine) or Loom, and check the link opens in a private window.
