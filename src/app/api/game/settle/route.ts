// Ephemeral Rollup: settle a round. The server reads the player's round from the
// ER, waits for a fresh CoinGecko quote, and co-signs the exit price.
import { NextResponse } from "next/server";
import { Connection, Transaction } from "@solana/web3.js";
import { decodePlayer, playerPda, settleRoundIx, toScaledPrice, ROUND_SECS } from "@/lib/candle";
import { getQuote, CoinGeckoError } from "@/lib/coingecko";
import { ER_RPC } from "@/lib/config";
import { bad, parseBlockhash, parseKey, serialize, setup } from "../_shared";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const s = setup(req, "settle", 60, 60 * 1000);
  if ("error" in s) return s.error;
  const body = await req.json().catch(() => ({}));
  const player = parseKey(body.player);
  const blockhash = parseBlockhash(body.blockhash);
  if (!player || !blockhash) return bad("player and blockhash are required");

  try {
    const pda = playerPda(s.programId, player);
    const er = new Connection(ER_RPC, "confirmed");
    const info = await er.getAccountInfo(pda);
    if (!info) return bad("Player account not found on the Ephemeral Rollup", 404);
    const state = decodePlayer(info.data);
    if (!state.house.equals(s.house.publicKey)) return bad("This player belongs to another house", 403);
    const round = state.round;
    if (!round.active) return bad("No round is running", 409);

    const now = Math.floor(Date.now() / 1000);
    const endsAt = round.openedAt + ROUND_SECS + 1; // 1s slack for rollup clock drift
    if (now < endsAt) {
      return NextResponse.json({ waiting: true, reason: "round", retryInMs: (endsAt - now) * 1000 + 500 }, { status: 202 });
    }

    const quote = await getQuote(round.coinId, 3_000);
    let exitPrice: bigint;
    let priceTs: number;
    if (quote.lastUpdatedAt > round.entryPriceTs) {
      exitPrice = toScaledPrice(quote.usd);
      priceTs = quote.lastUpdatedAt;
    } else if (now >= round.openedAt + 3 * ROUND_SECS) {
      // CoinGecko never re-priced the coin: settle as a tie (refund).
      exitPrice = round.entryPrice;
      priceTs = round.entryPriceTs;
    } else {
      return NextResponse.json(
        { waiting: true, reason: "quote", retryInMs: 8_000, quoteAge: now - quote.lastUpdatedAt },
        { status: 202 },
      );
    }

    const tx = new Transaction({ feePayer: player, recentBlockhash: blockhash });
    tx.add(settleRoundIx(s.programId, pda, s.house.publicKey, { exitPrice, priceTs }));
    tx.partialSign(s.house);
    return NextResponse.json({
      tx: serialize(tx),
      quote,
      exitPrice: exitPrice.toString(),
      exitPriceTs: priceTs,
    });
  } catch (e) {
    const status = e instanceof CoinGeckoError ? e.status : 500;
    return bad((e as Error).message, status);
  }
}
