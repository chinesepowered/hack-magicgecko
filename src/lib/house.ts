// Server-only: the house key. It pays devnet setup (rent + fees for creating and
// delegating player accounts) and co-signs the CoinGecko prices used in rounds.
import "server-only";
import { Keypair } from "@solana/web3.js";
import { HOUSE_PUBKEY } from "./config";

let house: Keypair | null | undefined;

export function getHouse(): Keypair | null {
  if (house !== undefined) return house;
  const raw = process.env.HOUSE_SECRET_KEY;
  if (!raw) return (house = null);
  try {
    const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
    if (HOUSE_PUBKEY && !kp.publicKey.equals(HOUSE_PUBKEY)) {
      console.error("HOUSE_SECRET_KEY does not match NEXT_PUBLIC_HOUSE_PUBKEY");
      return (house = null);
    }
    return (house = kp);
  } catch {
    console.error("HOUSE_SECRET_KEY must be a JSON array of 64 numbers");
    return (house = null);
  }
}

// Tiny per-instance rate limiter so nobody drains the house's devnet SOL.
const hits = new Map<string, number[]>();
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  return true;
}
