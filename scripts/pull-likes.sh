#!/bin/bash
# Pull the live ledger and overlay likes, weights, and history onto the local ledger.
# New local-only pieces are kept. Live is the source of truth for like state on shared codes.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=env.sh
. "$ROOT/scripts/env.sh"
KEY_FILE="${OWNER_KEY_FILE:-}"
if [ -z "${LEDGER:-}" ] || [ ! -f "$LEDGER" ]; then
  echo "missing ledger file (set LEDGER)" >&2
  exit 1
fi
if [ -z "$KEY_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  echo "missing owner key file (set OWNER_KEY_FILE)" >&2
  exit 1
fi
KEY="$(tr -d '\n' < "$KEY_FILE")"
TMP="$(mktemp /tmp/design-digest-live.XXXXXX.json)"
OUT="$(mktemp /tmp/design-digest-merged.XXXXXX.json)"
cleanup() { rm -f "$TMP" "$OUT"; }
trap cleanup EXIT
code="$(curl -sS -o "$TMP" -w "%{http_code}" -H "X-Owner-Key: $KEY" "$LIVE_URL/api/ledger")"
if [ "$code" != "200" ]; then
  echo "failed to pull live ledger: HTTP $code" >&2
  exit 1
fi
python3 - "$LEDGER" "$TMP" "$OUT" << 'PY'
import json, sys
from pathlib import Path
from datetime import datetime

local_path, live_path, out_path = map(Path, sys.argv[1:4])
local = json.loads(local_path.read_text(encoding="utf-8"))
live = json.loads(live_path.read_text(encoding="utf-8"))

def index(pieces):
    return {p["code"]: p for p in pieces if p.get("code")}

live_idx = index(live.get("pieces") or [])
local_pieces = list(local.get("pieces") or [])
local_codes = {p["code"] for p in local_pieces}

for piece in local_pieces:
    remote = live_idx.get(piece["code"])
    if not remote:
        continue
    piece["liked"] = bool(remote.get("liked"))
    piece["liked_at"] = remote.get("liked_at")
    piece["liked_source"] = remote.get("liked_source")

for code, remote in live_idx.items():
    if code not in local_codes:
        local_pieces.append(remote)

local["pieces"] = local_pieces
# Weights: three-way merge. Live moves by heart deltas; local moves by learning from X likes.
# merged = local + (live - base), where base is the live value at the last pull or seed.
# With no base yet, live wins for keys it has and local-only keys are kept.
base_all = local.get("weights_sync_base") or {}
new_base = {}
for field in ("creator_weights", "topic_weights"):
    if field not in live:
        continue
    live_w = live.get(field) or {}
    local_w = local.get(field) or {}
    base = base_all.get(field)
    if base is None:
        merged = dict(live_w)
        for key, value in local_w.items():
            merged.setdefault(key, value)
    else:
        merged = {}
        for key in set(live_w) | set(local_w):
            value = float(local_w.get(key, 1.0)) + float(live_w.get(key, 1.0)) - float(base.get(key, 1.0))
            merged[key] = round(max(value, 0.0), 2)
    local[field] = merged
    new_base[field] = dict(live_w)
if new_base:
    local["weights_sync_base"] = new_base
if "likes_history" in live:
    local["likes_history"] = live["likes_history"]

def ts(value):
    return value or ""

local["updated_at"] = max(ts(local.get("updated_at")), ts(live.get("updated_at")))
# Prefer live library unless local has a newer schema/object.
if live.get("library") and not local.get("library"):
    local["library"] = live["library"]

out_path.write_text(json.dumps(local, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
likes = [p["code"] for p in local_pieces if p.get("liked")]
print(f"merged {len(local_pieces)} pieces, {len(likes)} likes, updated_at {local['updated_at']}")
PY
# Atomic replace
python3 - "$OUT" "$LEDGER" << 'PY'
import os, sys, tempfile
from pathlib import Path
src, dest = Path(sys.argv[1]), Path(sys.argv[2])
data = src.read_bytes()
fd, tmp = tempfile.mkstemp(prefix=".ledger.", suffix=".tmp", dir=str(dest.parent))
try:
    os.write(fd, data)
    os.fsync(fd)
    os.close(fd)
    os.replace(tmp, dest)
except Exception:
    try:
        os.close(fd)
    except OSError:
        pass
    try:
        os.unlink(tmp)
    except OSError:
        pass
    raise
PY
echo "wrote $LEDGER"
# Owner feedback from the weekly panel (explicit signal), merged into the same ledger.
"$ROOT/scripts/pull-feedback.sh" || echo "pull-feedback failed (likes were still merged)" >&2
# Owner "For site" adoption marks, saved privately to $PREFS/site-adoptions.json.
"$ROOT/scripts/pull-adoptions.sh" || echo "pull-adoptions failed (likes were still merged)" >&2
