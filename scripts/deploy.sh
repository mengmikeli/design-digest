#!/bin/bash
# Deploy Worker + static assets. Optional: --put-secret (OWNER_KEY), --no-seed.
# Requires wrangler auth (CLOUDFLARE_API_TOKEN or wrangler login) and
# CLOUDFLARE_ACCOUNT_ID (env, or a local prefs file — never committed).
# Never echoes secrets.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=env.sh
. "$ROOT/scripts/env.sh"
cd "$ROOT"

PUT_SECRET=0
SEED=1
for arg in "$@"; do
  case "$arg" in
    --put-secret) PUT_SECRET=1 ;;
    --no-seed) SEED=0 ;;
    *) echo "unknown arg: $arg" >&2; exit 2 ;;
  esac
done

if [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ]; then
  echo "CLOUDFLARE_ACCOUNT_ID is not set" >&2
  exit 1
fi
export CLOUDFLARE_ACCOUNT_ID

DEPLOY_ARGS=()
if [ -n "${OWNER_X_USER_ID:-}" ]; then
  DEPLOY_ARGS+=(--var "OWNER_X_USER_ID:${OWNER_X_USER_ID}")
fi

echo "deploying Worker + assets..."
npx wrangler deploy "${DEPLOY_ARGS[@]}"

if [ "$PUT_SECRET" = "1" ]; then
  KEY_FILE="${OWNER_KEY_FILE:-}"
  if [ -z "$KEY_FILE" ] || [ ! -f "$KEY_FILE" ]; then
    echo "missing owner key file (set OWNER_KEY_FILE)" >&2
    exit 1
  fi
  tr -d '\n' < "$KEY_FILE" | npx wrangler secret put OWNER_KEY --name design-digest
  echo "OWNER_KEY secret updated"
fi

if [ "$SEED" = "1" ]; then
  "$ROOT/scripts/seed-d1.sh"
fi

echo "live: ${LIVE_URL}"
