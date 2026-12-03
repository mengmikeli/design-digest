#!/bin/bash
# Seed or replace the live collection from a local ledger file via owner-only PUT.
# Does not print the ledger or the key.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=env.sh
. "$ROOT/scripts/env.sh"
cd "$ROOT"
if [ -z "${LEDGER:-}" ] || [ ! -f "$LEDGER" ]; then
  echo "missing ledger file (set LEDGER)" >&2
  exit 1
fi
KEY_FILE="${OWNER_KEY_FILE:-}"
if [ -z "$KEY_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  echo "missing owner key file (set OWNER_KEY_FILE)" >&2
  exit 1
fi
code=$(curl -sS -o /tmp/seed-resp.txt -w '%{http_code}' -X PUT -H "X-Owner-Key: $(tr -d '\n' < "$KEY_FILE")" -H 'Content-Type: application/json' --data-binary @"$LEDGER" "$LIVE_URL/api/ledger")
if [ "$code" != "200" ]; then echo "ledger PUT failed: HTTP $code" >&2; cat /tmp/seed-resp.txt >&2; exit 1; fi
echo "seeded live ledger"
