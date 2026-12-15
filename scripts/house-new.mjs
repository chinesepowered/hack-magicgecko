// Creates the house keypair (house-keypair.json, gitignored) and prints its public key.
// The house pays devnet setup costs and co-signs CoinGecko prices. Never commit the file.
import { Keypair } from "@solana/web3.js";
import { existsSync, writeFileSync } from "node:fs";
const path = process.argv[2] || "house-keypair.json";
if (existsSync(path)) {
  console.error(`${path} already exists. Delete it first if you really want a new house.`);
  process.exit(1);
}
const kp = Keypair.generate();
writeFileSync(path, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
console.log(`House public key: ${kp.publicKey.toBase58()}`);
console.log(`Saved the secret key to ${path} (gitignored).`);
