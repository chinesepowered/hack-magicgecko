import "server-only";
import { NextResponse } from "next/server";
import { PublicKey, Transaction } from "@solana/web3.js";
import { getHouse, rateLimit } from "@/lib/house";
import { PROGRAM_ID } from "@/lib/config";

export function bad(message: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
}

export function parseKey(v: unknown): PublicKey | null {
  if (typeof v !== "string") return null;
  try {
    return new PublicKey(v);
  } catch {
    return null;
  }
}

export function parseBlockhash(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    // A blockhash is 32 bytes, base58 like a public key.
    new PublicKey(v);
    return v;
  } catch {
    return null;
  }
}

/** Common checks: on-chain mode configured, house key present, rate limit. */
export function setup(req: Request, bucket: string, max: number, windowMs: number) {
  const house = getHouse();
  if (!PROGRAM_ID || !house) {
    return { error: bad("On-chain mode is not configured on this server", 503) } as const;
  }
  if (!rateLimit(`${bucket}:${clientIp(req)}`, max, windowMs)) {
    return { error: bad("Too many requests, slow down a little", 429) } as const;
  }
  return { house, programId: PROGRAM_ID } as const;
}

export function serialize(tx: Transaction): string {
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
}
