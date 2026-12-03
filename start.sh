#!/bin/bash
# Local preview of the Design Digest app (public/ + a ledger file).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=scripts/env.sh
. "$ROOT/scripts/env.sh"
cd "$ROOT"
export ROOT="${ROOT_PUBLIC:-$PWD/public}"
export LEDGER="${LEDGER:-}"
if [ -z "$LEDGER" ] || [ ! -f "$LEDGER" ]; then
  echo "missing ledger file (set LEDGER)" >&2
  exit 1
fi
PORT="${PORT:-8787}"
if curl -s -o /dev/null "http://127.0.0.1:${PORT}/api/likes"; then
  echo "already running"
  exit 0
fi
export PORT
nohup python3 server.py > server.log 2>&1 &
sleep 1
curl -s -o /dev/null "http://127.0.0.1:${PORT}/api/likes" && echo "started: http://127.0.0.1:${PORT}" || echo "failed, see server.log"
