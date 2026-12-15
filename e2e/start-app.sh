#!/usr/bin/env bash
# Runs the Next.js app against the local base validator, local ER and the CoinGecko test stub.
# HOUSE_KEYPAIR: path to a solana keypair JSON (funded on the local base validator).
set -euo pipefail
cd "$(dirname "$0")/.."
KP="${HOUSE_KEYPAIR:-/tmp/e2e-run/house.json}"
export HOUSE_SECRET_KEY="$(cat "$KP")"
export NEXT_PUBLIC_HOUSE_PUBKEY="$(node -e 'const {Keypair}=require("@solana/web3.js");console.log(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(process.env.HOUSE_SECRET_KEY))).publicKey.toBase58())')"
export NEXT_PUBLIC_PROGRAM_ID=EMXMJc7ivTmkTqxQuZ7hchpa7o1gbHYWMbRrzb1EzDKP
export NEXT_PUBLIC_SOLANA_RPC=http://127.0.0.1:8899
export NEXT_PUBLIC_ER_RPC=http://127.0.0.1:7799
export NEXT_PUBLIC_ER_VALIDATOR="${ER_IDENTITY:-mAGicPQYBMvcYveUZA5F5UNNwyHvfYh5xkLS2Fr1mev}"
export COINGECKO_BASE_URL="${COINGECKO_BASE_URL:-http://127.0.0.1:4010}"
exec npx next dev -p "${PORT:-3100}"
