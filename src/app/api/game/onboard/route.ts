// Base layer: the house pays to create the player's account and delegate it to
// the Ephemeral Rollup. The player's burner wallet only signs (it holds 0 SOL).
import { NextResponse } from "next/server";
import { Transaction } from "@solana/web3.js";
import { initPlayerIx, delegatePlayerIx } from "@/lib/candle";
import { ER_VALIDATOR } from "@/lib/config";
import { bad, parseBlockhash, parseKey, serialize, setup } from "../_shared";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const s = setup(req, "onboard", 6, 60 * 60 * 1000);
  if ("error" in s) return s.error;
  const body = await req.json().catch(() => ({}));
  const player = parseKey(body.player);
  const blockhash = parseBlockhash(body.blockhash);
  if (!player || !blockhash) return bad("player and blockhash are required");
  const step = body.step === "delegate" ? "delegate" : "both";

  const tx = new Transaction({ feePayer: s.house.publicKey, recentBlockhash: blockhash });
  if (step === "both") tx.add(initPlayerIx(s.programId, player, s.house.publicKey));
  tx.add(delegatePlayerIx(s.programId, s.house.publicKey, player, ER_VALIDATOR ?? undefined));
  tx.partialSign(s.house);
  return NextResponse.json({ tx: serialize(tx) });
}
