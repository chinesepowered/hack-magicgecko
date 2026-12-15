import { NextResponse } from "next/server";
import { getHouse } from "@/lib/house";
import { isKeyConfigured } from "@/lib/coingecko";
import { PROGRAM_ID, HOUSE_PUBKEY } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const house = getHouse();
  return NextResponse.json({
    onchain: Boolean(PROGRAM_ID && HOUSE_PUBKEY && house),
    programId: PROGRAM_ID?.toBase58() ?? null,
    house: HOUSE_PUBKEY?.toBase58() ?? null,
    houseKeyLoaded: Boolean(house),
    coingeckoKey: isKeyConfigured(),
  });
}
