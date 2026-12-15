// Ephemeral Rollup: open a round. The server fetches the live CoinGecko price
// and co-signs it as the house; the player signs and sends to the ER (zero fee).
import { NextResponse } from "next/server";
import { Transaction } from "@solana/web3.js";
import { openRoundIx, toScaledPrice, DIR_DOWN, DIR_UP, MIN_STAKE } from "@/lib/candle";
import { getQuote, CoinGeckoError } from "@/lib/coingecko";
import { bad, parseBlockhash, parseKey, serialize, setup } from "../_shared";

export const dynamic = "force-dynamic";
const MAX_QUOTE_AGE_S = 540; // program allows 600

export async function POST(req: Request) {
  const s = setup(req, "open", 30, 60 * 1000);
  if ("error" in s) return s.error;
  const body = await req.json().catch(() => ({}));
  const player = parseKey(body.player);
  const blockhash = parseBlockhash(body.blockhash);
  const coinId = typeof body.coinId === "string" ? body.coinId : "";
  const direction = Number(body.direction);
  const stake = Math.floor(Number(body.stake));
  if (!player || !blockhash) return bad("player and blockhash are required");
  if (direction !== DIR_UP && direction !== DIR_DOWN) return bad("direction must be 1 (up) or 2 (down)");
  if (!Number.isFinite(stake) || stake < MIN_STAKE) return bad(`stake must be at least ${MIN_STAKE}`);

  try {
    const quote = await getQuote(coinId, 5_000);
    const age = Math.floor(Date.now() / 1000) - quote.lastUpdatedAt;
    if (age > MAX_QUOTE_AGE_S) {
      return bad(
        `CoinGecko last priced this coin ${Math.round(age / 60)} minutes ago. It barely trades, so pick a livelier coin.`,
        409,
        { stale: true },
      );
    }
    const entryPrice = toScaledPrice(quote.usd);
    const tx = new Transaction({ feePayer: player, recentBlockhash: blockhash });
    tx.add(
      openRoundIx(s.programId, player, s.house.publicKey, {
        coinId,
        direction,
        stake,
        entryPrice,
        priceTs: quote.lastUpdatedAt,
      }),
    );
    tx.partialSign(s.house);
    return NextResponse.json({ tx: serialize(tx), quote, entryPrice: entryPrice.toString() });
  } catch (e) {
    const status = e instanceof CoinGeckoError ? e.status : 500;
    return bad((e as Error).message, status);
  }
}
