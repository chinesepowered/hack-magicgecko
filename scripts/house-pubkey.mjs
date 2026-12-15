// Prints the house public key from house-keypair.json (or HOUSE_SECRET_KEY).
import { Keypair } from "@solana/web3.js";
import { readFileSync } from "node:fs";
const raw = process.env.HOUSE_SECRET_KEY || readFileSync(process.argv[2] || "house-keypair.json", "utf8");
console.log(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw))).publicKey.toBase58());
