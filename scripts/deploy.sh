#!/usr/bin/env bash
# Candle Rush: one-shot devnet setup. Run from the repo root on your own machine.
#   1. creates the house key (house-keypair.json) and the program key, if missing
#   2. funds the house with devnet SOL (airdrop, or tells you where to get it)
#   3. builds and deploys the Solana program to devnet
#   4. writes .env.local for the web app
# Needs: Solana CLI (Agave 3.1.x), Rust, Node 20+. Safe to re-run.
set -euo pipefail
cd "$(dirname "$0")/.."

RPC="${SOLANA_RPC:-https://api.devnet.solana.com}"
PROGRAM_KP="program/target/deploy/candle_rush-keypair.json"
HOUSE_KP="house-keypair.json"
NEED_SOL="${NEED_SOL:-3.2}"

say() { printf "\n\033[1;33m==> %s\033[0m\n" "$*"; }
need() { command -v "$1" >/dev/null || { echo "Missing $1. $2"; exit 1; }; }
need solana "Install: https://docs.anza.xyz/cli/install (then: agave-install init 3.1.9)"
need cargo "Install Rust: https://rustup.rs"
need node "Install Node 20+: https://nodejs.org"
[ -d node_modules ] || { say "Installing npm packages"; npm ci; }

say "House key"
[ -f "$HOUSE_KP" ] || node scripts/house-new.mjs "$HOUSE_KP"
HOUSE=$(solana-keygen pubkey "$HOUSE_KP")
echo "House: $HOUSE"

say "Program key"
mkdir -p program/target/deploy
[ -f "$PROGRAM_KP" ] || solana-keygen new --no-bip39-passphrase -s -o "$PROGRAM_KP" >/dev/null
PROGRAM_ID=$(solana-keygen pubkey "$PROGRAM_KP")
echo "Program id: $PROGRAM_ID"
# Point declare_id! and Anchor.toml at this program id.
sed -i.bak -E "s/declare_id!\(\"[1-9A-HJ-NP-Za-km-z]+\"\)/declare_id!(\"$PROGRAM_ID\")/" program/programs/candle-rush/src/lib.rs
sed -i.bak -E "s/^candle_rush = \"[1-9A-HJ-NP-Za-km-z]+\"/candle_rush = \"$PROGRAM_ID\"/" program/Anchor.toml
rm -f program/programs/candle-rush/src/lib.rs.bak program/Anchor.toml.bak

say "Devnet SOL for the house (deploy costs about 2.6 SOL, mostly refundable rent)"
bal() { solana balance "$HOUSE" --url "$RPC" | awk '{print $1}'; }
BAL=$(bal)
echo "Balance: $BAL SOL"
tries=0
while awk "BEGIN{exit !($BAL < $NEED_SOL)}"; do
  tries=$((tries+1))
  if [ $tries -gt 3 ]; then
    echo
    echo "The devnet airdrop is rate limited. Get SOL at https://faucet.solana.com"
    echo "for this address, then re-run this script:"
    echo "  $HOUSE"
    exit 1
  fi
  solana airdrop 2 "$HOUSE" --url "$RPC" || true
  sleep 5
  BAL=$(bal)
  echo "Balance: $BAL SOL"
done

say "Building the program (cargo build-sbf, SBPF v3)"
# Devnet (Agave 4.x) only accepts new SBPF v3 programs (SIMD-0500 disabled v0-v2 deploys).
# v3 needs platform-tools v1.58+; Agave 3.1.x's default v1.52 has no sbpfv3 std library.
cargo build-sbf --tools-version "${SBF_TOOLS:-v1.58}" --arch v3 --manifest-path program/programs/candle-rush/Cargo.toml --sbf-out-dir program/target/deploy

say "Deploying to devnet"
# --use-rpc: send over HTTPS instead of the TPU/websocket client (works behind proxies).
solana program deploy program/target/deploy/candle_rush.so --use-rpc \
  --program-id "$PROGRAM_KP" --keypair "$HOUSE_KP" --url "$RPC"

say "Writing .env.local"
touch .env.local
setenv() { # key value
  if grep -q "^$1=" .env.local; then
    awk -v k="$1" -v v="$2" 'BEGIN{FS=OFS="="} $1==k{$0=k"="v} {print}' .env.local > .env.local.tmp && mv .env.local.tmp .env.local
  else
    echo "$1=$2" >> .env.local
  fi
}
setenv NEXT_PUBLIC_PROGRAM_ID "$PROGRAM_ID"
setenv NEXT_PUBLIC_HOUSE_PUBKEY "$HOUSE"
setenv HOUSE_SECRET_KEY "$(cat "$HOUSE_KP")"
grep -q "^NEXT_PUBLIC_SOLANA_RPC=" .env.local || setenv NEXT_PUBLIC_SOLANA_RPC "$RPC"
grep -q "^NEXT_PUBLIC_ER_RPC=" .env.local || setenv NEXT_PUBLIC_ER_RPC "https://devnet-as.magicblock.app"
grep -q "^NEXT_PUBLIC_ER_VALIDATOR=" .env.local || setenv NEXT_PUBLIC_ER_VALIDATOR "MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57"
grep -q "^COINGECKO_API_KEY=" .env.local || setenv COINGECKO_API_KEY ""
grep -q "^COINGECKO_API_TIER=" .env.local || setenv COINGECKO_API_TIER "demo"

cat <<DONE

Done. Program $PROGRAM_ID is live on devnet.
Explorer: https://explorer.solana.com/address/$PROGRAM_ID?cluster=devnet

Next:
  1. Put your CoinGecko key in .env.local (COINGECKO_API_KEY, and COINGECKO_API_TIER=pro for paid/Analyst keys).
  2. npm run dev, then open http://localhost:3000 and play one round.
  3. Copy every line of .env.local into your hosting provider's environment variables.
  4. Commit the program id change (lib.rs and Anchor.toml). Never commit house-keypair.json or .env.local.
DONE
