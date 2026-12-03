#!/bin/bash
# Publish an edition: merge live likes, optionally sync reports/media, commit, deploy, seed.
# Does not copy internal notes, taste profile, editions JSON, or ledger.json into the repo.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=env.sh
. "$ROOT/scripts/env.sh"
cd "$ROOT"

SRC="${DESIGN_DIGEST_SRC:-}"
COMMIT_MSG="${COMMIT_MSG:-Publish Design Digest edition}"
PULL="${PULL_LIKES:-1}"
PUSH="${GIT_PUSH:-1}"
DEPLOY="${DEPLOY:-1}"

if [ "${1:-}" = "--no-pull" ]; then PULL=0; shift; fi
if [ "${1:-}" = "--no-deploy" ]; then DEPLOY=0; shift; fi
if [ "${1:-}" = "--no-push" ]; then PUSH=0; shift; fi

if [ "$PULL" = "1" ]; then
  echo "pulling live likes..."
  LEDGER="$LEDGER" LIVE_URL="$LIVE_URL" "$ROOT/scripts/pull-likes.sh"
fi

# Sync reports and media from a local source tree when it exists.
# index.html is not overwritten (the public page has its own chrome).
# Set PUBLISH_INDEX_FROM_SRC=1 to copy it anyway, then re-scrub.
if [ -n "$SRC" ] && [ -d "$SRC" ]; then
  echo "syncing reports and media from source tree"
  python3 - "$SRC" "$ROOT" << 'PY'
import os, shutil, sys
from pathlib import Path
src, root = Path(sys.argv[1]), Path(sys.argv[2])
public = root / "public"

def copytree(a, b):
    if not a.exists():
        return
    if b.exists():
        shutil.rmtree(b)
    def ignore(dir, names):
        return [n for n in names if n == ".DS_Store"]
    shutil.copytree(a, b, ignore=ignore)

owner = (public / "owner-key.js").read_bytes() if (public / "owner-key.js").exists() else None
headers = (public / "_headers").read_bytes() if (public / "_headers").exists() else None
if os.environ.get("PUBLISH_INDEX_FROM_SRC") == "1" and (src / "index.html").exists():
    shutil.copy2(src / "index.html", public / "index.html")
copytree(src / "reports", public / "reports")
copytree(src / "media", public / "media")
if (src / "weekly").exists():
    copytree(src / "weekly", public / "weekly")
if owner:
    (public / "owner-key.js").write_bytes(owner)
if headers:
    (public / "_headers").write_bytes(headers)
print("synced public assets")
PY
else
  echo "no source tree set; leaving public/ as-is"
fi

if [ -x "$ROOT/scripts/scrub-public-copy.py" ] || [ -f "$ROOT/scripts/scrub-public-copy.py" ]; then
  python3 "$ROOT/scripts/scrub-public-copy.py"
fi

# Agent-readable files: markdown twins of the reports, effects index, llms.txt.
python3 "$ROOT/scripts/build-agent-index.py"

# Commit text sources (media and the ledger are gitignored).
if [ -d "$ROOT/.git" ]; then
  git add -A
  if git diff --cached --quiet; then
    echo "no git changes to commit"
  else
    git commit -m "$COMMIT_MSG"
  fi
  if [ "$PUSH" = "1" ]; then
    if git remote get-url origin >/dev/null 2>&1; then
      if [ -n "${GITHUB_TOKEN:-}" ]; then
        AUTH=$(printf 'x-access-token:%s' "$GITHUB_TOKEN" | base64 -w0)
        git -c http.extraheader="Authorization: Basic $AUTH" push origin HEAD
      else
        git push origin HEAD
      fi
    else
      echo "no git remote 'origin'; skip push"
    fi
  fi
else
  echo "not a git repo yet; skip commit"
fi

if [ "$DEPLOY" = "1" ]; then
  LEDGER="${LEDGER:-}" "$ROOT/scripts/deploy.sh"
fi

if [ -n "${MASTER_LEDGER:-}" ] && [ -n "${LEDGER:-}" ] && [ -f "$LEDGER" ]; then
  if [ "$LEDGER" -ef "$MASTER_LEDGER" ]; then
    :
  elif [ -d "$(dirname "$MASTER_LEDGER")" ]; then
    cp -a "$LEDGER" "$MASTER_LEDGER"
    echo "updated master ledger"
  fi
fi

echo "publish done"
