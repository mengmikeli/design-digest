# Design Digest

A small, dark-themed reader for a design-craft collection: reports, a searchable library, and a liked list.

Live site: https://x.tasteful.work

## What’s in the repo

- `public/` — the web app, report pages, and `reports/index.json`. Media files live under `public/media/` and `public/reports/media/` on disk for deploys, but are not committed (they are large). They are uploaded as Worker static assets on deploy.
- `src/worker.js` — the Worker that serves the app and the API.
- `scripts/` — deploy and publish helpers.
- `server.py` / `start.sh` — optional local preview.

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/likes` | Public. `{ liked, count }` |
| GET | `/api/pieces` | Public. Optional `section`, `q`, `liked`, `offset`, `limit`. |
| POST | `/api/like` | Owner only. Body `{ "code", "liked" }`. |
| GET / PUT | `/api/ledger` | Owner only. Full collection record. |
| GET | `/api/me` | Public. `{ owner: true|false }`. |
| GET | `/auth/login` | Start Sign in with X. |
| GET | `/auth/callback` | OAuth callback. |
| GET | `/auth/logout` | Clear the session. |

Owner actions accept a Sign in with X session cookie or an owner key header used by publish scripts. Hearts stay hidden for visitors. Sign in is a single pill on the Liked tab’s filter row; when the owner is signed in, the same pill reads “Sign out”.

## For agents

The digest is also published as plain markdown and JSON so agents can read and reuse it.

| Path | What it is |
| --- | --- |
| `/llms.txt` | Index of the site for agents: reports, guides, data endpoints |
| `/reports/<date>.md`, `/weekly/<date>.md` | Markdown twin of each report page (also linked from the page with `<link rel="alternate" type="text/markdown">`) |
| `/effects/index.md`, `/effects/<slug>.md` | Implementation guides for visual and UI effects: what it looks like, prerequisites, complete code, tunable parameters, accessibility and performance notes, and source credit |
| `/api/pieces` | JSON. Each piece may carry `repo` (a GitHub URL, only when the source or author links one) and `guide` (path to its markdown guide) |

Repos are included only when the piece's source or its author links them. Guides are independent write-ups that credit the original and link its repo and license; they are not copies of it. `scripts/build-agent-index.py` regenerates the twins, the guide index and `llms.txt` from the published pages; `scripts/publish.sh` runs it.

## Local preview

```bash
LEDGER=/path/to/ledger.json ./start.sh
```

Or run the Worker locally with Wrangler after copying `.env.example` to `.dev.vars` (do not commit real values).

## Deploy

Requires [Wrangler](https://developers.cloudflare.com/workers/wrangler/) and `CLOUDFLARE_ACCOUNT_ID` in the environment.

```bash
./scripts/deploy.sh --no-seed
```

`./scripts/deploy.sh` also uploads everything under `public/` (including media on disk). Omit `--no-seed` only when you intend to replace the live collection from a local ledger file (`LEDGER`).

Git commits in this repository use a neutral author (`design-digest`). The collection ledger and other private notes stay outside the repo.

## Third-party notices

The halftone background (`public/halftone.js`) is a WebGL2 port adapted from the free Halftone component by uibrik (https://uibrik.com/components/halftone), which is free to use in personal and commercial projects. It includes 3D simplex noise by Ian McEwan (Ashima Arts) and Stefan Gustavson, distributed under the MIT License (https://github.com/stegu/webgl-noise), and a hash by David Hoskins, MIT License (https://www.shadertoy.com/view/4djSRW).

The rim of the liquid glass on cards and the top bar (`public/glass.js`, and the glass section of `public/theme.css`) follows the GlassCard of Liquid Glass UI by Bilal Abdullah Gürşen (https://github.com/bilalgursen/liquid-glass), MIT License. That kit draws the effect in WebGL2; this site reimplements the same rim model (a radial pull toward the centre in a thin band at the edge, a light frost, a line just inside the rim) as an SVG displacement map through `backdrop-filter`. The tab indicator and the other liquid pills (`public/liquid.js`) take the idea of a glass lens that travels between options and swells while it moves from the tabs of the same kit; its two-edge spring model is this site's own. No code was copied.
