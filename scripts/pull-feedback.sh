#!/bin/bash
# Pull the owner's weekly panel feedback (GET /api/feedback?all=1, owner key) into the local ledger as
# explicit_feedback. The server is the source of truth: the latest row per (kind, key) across weeks wins,
# a cleared choice disappears. Never prints the key or the note text. Called by pull-likes.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=env.sh
. "$ROOT/scripts/env.sh"
KEY_FILE="${OWNER_KEY_FILE:-}"
if [ -z "${LEDGER:-}" ] || [ ! -f "$LEDGER" ] || [ -z "$KEY_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  echo "pull-feedback: missing ledger or owner key file" >&2
  exit 1
fi
TMP="$(mktemp /tmp/design-digest-feedback.XXXXXX.json)"
trap 'rm -f "$TMP"' EXIT
code="$(curl -sS -o "$TMP" -w "%{http_code}" -H "X-Owner-Key: $(tr -d '\n' < "$KEY_FILE")" "$LIVE_URL/api/feedback?all=1")"
if [ "$code" != "200" ]; then
  echo "pull-feedback: HTTP $code (skipped)" >&2
  exit 0
fi
python3 - "$LEDGER" "$TMP" << 'PY'
import json, os, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path
path, src = Path(sys.argv[1]), Path(sys.argv[2])
ledger = json.loads(path.read_text(encoding="utf-8"))
rows = json.loads(src.read_text(encoding="utf-8")).get("rows") or []
ef = ledger.get("explicit_feedback") or {}
topics, creators, notes = {}, {}, []
for r in sorted(rows, key=lambda r: r.get("updated_at") or ""):
    meta = {}
    try:
        meta = json.loads(r.get("meta") or "{}") or {}
    except ValueError:
        pass
    if r["kind"] == "topic":
        topics[r["key"]] = {"value": r["value"], "tags": meta.get("tags") or [], "label": meta.get("label") or r["key"],
                            "section": meta.get("section") or "", "week": r["week"], "updated_at": r["updated_at"]}
    elif r["kind"] == "creator":
        creators[r["key"]] = {"value": r["value"], "section": meta.get("section") or "", "week": r["week"], "updated_at": r["updated_at"]}
    elif r["kind"] == "note" and (r.get("value") or "").strip():
        notes.append({"week": r["week"], "text": r["value"], "updated_at": r["updated_at"]})
ef.update(topics=topics, creators=creators, notes=notes,
          pulled_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
ef.setdefault("applied", {"topics": {}, "creators": {}})
ledger["explicit_feedback"] = ef
fd, tmp = tempfile.mkstemp(prefix=".ledger.", suffix=".tmp", dir=str(path.parent))
with os.fdopen(fd, "w", encoding="utf-8") as fh:
    fh.write(json.dumps(ledger, indent=2, ensure_ascii=False) + "\n")
os.chmod(tmp, 0o600)
os.replace(tmp, path)
print(f"feedback: {len(topics)} topic choices, {len(creators)} maker choices, {len(notes)} notes")
PY
