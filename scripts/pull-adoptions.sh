#!/bin/bash
# Pull the owner's "For site" adoption marks (GET /api/adoptions, owner key) into
# /workspace/design-digest-prefs/site-adoptions.json (private, never committed).
# Called by pull-likes.sh. Never prints the owner key.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=env.sh
. "$ROOT/scripts/env.sh"
KEY_FILE="${OWNER_KEY_FILE:-}"
PREFS_DIR="${PREFS:-}"
if [ -z "$PREFS_DIR" ] || [ ! -d "$PREFS_DIR" ] || [ -z "$KEY_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  echo "pull-adoptions: missing prefs dir or owner key file" >&2
  exit 1
fi
OUT_FILE="$PREFS_DIR/site-adoptions.json"
TMP="$(mktemp /tmp/design-digest-adoptions.XXXXXX.json)"
trap 'rm -f "$TMP"' EXIT
code="$(curl -sS -o "$TMP" -w "%{http_code}" -H "X-Owner-Key: $(tr -d '\n' < "$KEY_FILE")" "$LIVE_URL/api/adoptions")"
if [ "$code" != "200" ]; then
  echo "pull-adoptions: HTTP $code (skipped)" >&2
  exit 0
fi
python3 - "$OUT_FILE" "$TMP" "${LEDGER:-}" << 'PY'
import json, os, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path

out_path, src_path = Path(sys.argv[1]), Path(sys.argv[2])
ledger_path = Path(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] else None

data = json.loads(src_path.read_text(encoding="utf-8"))
if not data.get("owner"):
    print("pull-adoptions: not owner (skipped)", file=sys.stderr)
    sys.exit(0)

rows = data.get("rows") or []
piece_idx = {}
if ledger_path and ledger_path.is_file():
    ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
    for p in ledger.get("pieces") or []:
        if p.get("code"):
            piece_idx[p["code"]] = p

items = []
for r in rows:
    code = r.get("code")
    if not code:
        continue
    p = piece_idx.get(code) or {}
    items.append({
        "code": code,
        "adopted_at": r.get("adopted_at"),
        "title": p.get("title") or "",
        "section": p.get("section") or "",
        "author": p.get("author") or "",
        "url": p.get("url") or "",
        "guide": p.get("guide") or "",
    })

payload = {
    "pulled_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "codes": [item["code"] for item in items],
    "items": items,
}

fd, tmp = tempfile.mkstemp(prefix=".site-adoptions.", suffix=".tmp", dir=str(out_path.parent))
with os.fdopen(fd, "w", encoding="utf-8") as fh:
    fh.write(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")
os.chmod(tmp, 0o600)
os.replace(tmp, out_path)
print(f"adoptions: {len(items)} marked for site -> {out_path}")
PY
