// Public configuration (safe for the browser).
import { PublicKey } from "@solana/web3.js";

function pk(v: string | undefined): PublicKey | null {
  if (!v) return null;
  try {
    return new PublicKey(v.trim());
  } catch {
    return null;
  }
}

export const PROGRAM_ID = pk(process.env.NEXT_PUBLIC_PROGRAM_ID);
export const HOUSE_PUBKEY = pk(process.env.NEXT_PUBLIC_HOUSE_PUBKEY);
export const SOLANA_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.devnet.solana.com";
export const ER_RPC = process.env.NEXT_PUBLIC_ER_RPC || "https://devnet-as.magicblock.app";
export const ER_VALIDATOR = pk(
  process.env.NEXT_PUBLIC_ER_VALIDATOR || "MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57",
);

/** On-chain mode needs a deployed program and a house key. Otherwise: practice mode. */
export const ONCHAIN = Boolean(PROGRAM_ID && HOUSE_PUBKEY);

export function explorerTx(sig: string, layer: "base" | "er"): string {
  if (layer === "er") {
    return `https://explorer.solana.com/tx/${sig}?cluster=custom&customUrl=${encodeURIComponent(ER_RPC)}`;
  }
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

export function explorerAccount(addr: string, layer: "base" | "er"): string {
  if (layer === "er") {
    return `https://explorer.solana.com/address/${addr}?cluster=custom&customUrl=${encodeURIComponent(ER_RPC)}`;
  }
  return `https://explorer.solana.com/address/${addr}?cluster=devnet`;
}
