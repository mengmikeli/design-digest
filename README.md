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

Owner actions accept a Sign in with X session cookie or an owner key header used by publish scripts. Hearts stay hidden for visitors. Visitors see a small “Sign in with X” link; the signed-in owner sees “Signed in” and “Sign out”.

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
