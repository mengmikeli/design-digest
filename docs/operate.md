# Operating the digest

- `./scripts/deploy.sh` seeds D1 from the local ledger unless you pass `--no-seed`. Seed only when that ledger is the collection you want live. A text-only fix uses `--no-seed`.
- Media is not in git. A deploy from a checkout without `public/media` and `public/reports/media` publishes the text and leaves the previous images in place. Confirm the media tree is on disk before a visual publish.
- `scripts/build-agent-index.py` overwrites `public/llms.txt`, `public/effects/index.md`, and the report and weekly markdown twins. Edit the HTML or an effect guide, then regenerate.
- Effect guides under `public/effects/` (except the generated `index.md`) are product pages for readers. Change one when the technique changes; do not treat them as repo instructions.
- The ledger, taste notes, and the edition generator stay outside this repo.
