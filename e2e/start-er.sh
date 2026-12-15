#!/usr/bin/env bash
# Local MagicBlock ephemeral validator pointed at the local base validator (127.0.0.1:8899).
# RPC on :7799, websocket on :7800. Identity defaults to the local dev key mAGicPQYBMvcYveUZA5F5UNNwyHvfYh5xkLS2Fr1mev.
set -euo pipefail
MBV="${MBV:-/tmp/mbv}"
cd "${ER_DIR:-/tmp/e2e-run}"
exec node "$MBV/node_modules/@magicblock-labs/ephemeral-validator/ephemeralValidator.js" \
  --remotes http://127.0.0.1:8899 --remotes ws://127.0.0.1:8900 --listen 127.0.0.1:7799 "$@"
