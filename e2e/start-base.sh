#!/usr/bin/env bash
# Base-layer localnet = MagicBlock's mb-test-validator set (dlp + magic accounts, from the
# @magicblock-labs/ephemeral-validator npm package's local-dumps) plus candle_rush.
# DLP_SO overrides the delegation program binary: the npm dump is SBPFv3 and agave 3.1.x reports
# "Program is not deployed" for it, so by default we use the SBPFv0 dlp.so from magicblock-engine-examples.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
MBV="${MBV:-/tmp/mbv}"
D="$MBV/node_modules/@magicblock-labs/ephemeral-validator/bin/local-dumps"
DLP_SO="${DLP_SO:-$HERE/fixtures/dlp-sbpfv0.so}"
export PATH="${SOLANA_BIN:-/tmp/tools/solana-release/bin}:$PATH"
args=(--reset --ledger "${LEDGER:-/tmp/e2e-run/base-ledger}" --quiet
  --bpf-program DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh "$DLP_SO"
  --bpf-program EMXMJc7ivTmkTqxQuZ7hchpa7o1gbHYWMbRrzb1EzDKP "${CANDLE_SO:-$HERE/../program/target/deploy/candle_rush.so}")
for f in "$D"/*.so; do id="$(basename "$f" .so)"; [ "$id" = DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh ] || args+=(--bpf-program "$id" "$f"); done
for f in "$D"/*.json; do args+=(--account "$(basename "$f" .json)" "$f"); done
exec solana-test-validator "${args[@]}"
