# Sourced by deploy/publish/pull-likes/seed-d1. Resolves optional local prefs
# without hardcoding machine paths. Never echo secrets.
: "${ROOT:?ROOT must be set}"

if [ -z "${DESIGN_DIGEST_PREFS:-}" ]; then
  for cand in "$ROOT/../design-digest-prefs" "${HOME:-}/design-digest-prefs"; do
    if [ -d "$cand" ]; then
      DESIGN_DIGEST_PREFS="$(cd "$cand" && pwd)"
      break
    fi
  done
fi
PREFS="${DESIGN_DIGEST_PREFS:-}"

if [ -z "${LEDGER:-}" ]; then
  if [ -n "$PREFS" ] && [ -f "$PREFS/ledger.json" ]; then
    LEDGER="$PREFS/ledger.json"
  elif [ -f "$ROOT/ledger.json" ]; then
    LEDGER="$ROOT/ledger.json"
  fi
fi

if [ -z "${MASTER_LEDGER:-}" ] && [ -n "$PREFS" ]; then
  MASTER_LEDGER="$PREFS/ledger.json"
fi

if [ -z "${OWNER_KEY_FILE:-}" ] && [ -n "$PREFS" ] && [ -f "$PREFS/owner-key.txt" ]; then
  OWNER_KEY_FILE="$PREFS/owner-key.txt"
fi

LIVE_URL="${LIVE_URL:-https://x.tasteful.work}"

if [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ] && [ -n "$PREFS" ] && [ -f "$PREFS/cloudflare-account-id.txt" ]; then
  CLOUDFLARE_ACCOUNT_ID="$(tr -d '[:space:]' < "$PREFS/cloudflare-account-id.txt")"
  export CLOUDFLARE_ACCOUNT_ID
fi

if [ -z "${OWNER_X_USER_ID:-}" ] && [ -n "$PREFS" ] && [ -f "$PREFS/owner-x-user-id.txt" ]; then
  OWNER_X_USER_ID="$(tr -d '[:space:]' < "$PREFS/owner-x-user-id.txt")"
fi

if [ -z "${DESIGN_DIGEST_SRC:-}" ]; then
  for cand in "$ROOT/../design-digest-mac/DesignDigest" "${HOME:-}/DesignDigest"; do
    if [ -d "$cand" ]; then
      DESIGN_DIGEST_SRC="$(cd "$cand" && pwd)"
      break
    fi
  done
fi
