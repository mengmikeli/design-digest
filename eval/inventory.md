# Inventory of agent-facing text

Phase 1 record. Counts below are the claims in the appendix. Product pages are out of scope and are not in the table: `public/effects/*.md` (except that the generator's format invariants are tested), `public/llms.txt`, and the report and weekly markdown twins.

No `CLAUDE.md`, no `.cursor/rules`, and no skill files exist in this repo. Those rows are zero.

## Summary

| File | Bytes before | Bytes after | (a) restates | (b) enforceable | (c) judgment |
| --- | ---: | ---: | ---: | ---: | ---: |
| `README.md` | 4375 | 1202 | 11 | 17 | 10 |
| `AGENTS.md` | 0 | 724 | 0 | 0 | 0 |
| `docs/design-system.md` | 31452 | 1537 | 19 | 21 | 10 |
| `docs/operate.md` | 0 | 863 | 0 | 0 | 0 |
| `docs/deploy.yml.example` | 890 | 407 | 4 | 0 | 0 |
| Prose comments (`theme.css`, `glass.js`, `liquid.js`, `report.js`, `worker.js`, script headers) | see note | see note | 10 | 3 | 3 |
| `CLAUDE.md`, `.cursor/rules`, skills | 0 | 0 | 0 | 0 | 0 |
| **In-scope markdown** | **36717** | **4733** | **34** | **38** | **20** |
| **All claims in the appendix** |  |  | **44** | **41** | **23** |

Comment file sizes, whole file, before to after: `public/theme.css` 56163 to 53258, `public/glass.js` 14487 to 13667, `public/liquid.js` 22095 to 20415, `public/report.js` 3717 to 3386. The drop is the shortened comments. `src/worker.js` gained an import and lost a route list. Script headers: `deploy.sh` 1289 to 1121, `publish.sh` 3463 to 3371, `env.sh` 1540 to 1485.

`AGENTS.md` and `docs/operate.md` are new homes for judgments that were already counted on the file they came from. They are not a second set of claims. File-size rows for CSS and JS are whole-file bytes; the claim rows are only the prose comments, and the byte drop is almost entirely those comments (about 5736 bytes across `theme.css`, `glass.js`, `liquid.js`, and `report.js`).

Root instructions: `README.md` was the only root note, at 4375 bytes. After the prune the root agent note is `AGENTS.md` at 724 bytes. The README that remains is the human page (1202 bytes) and is shared by every condition, so it is not part of the ablation contrast.

## Where each (b) claim lives now

| Check | What it replaced |
| --- | --- |
| `src/asset-version.js` plus `scripts/check-public.mjs` | One `?v=N` across HTML, the scrubber, and the Worker |
| `test/worker.test.mjs` | API shapes: likes, pieces filters and paging, owner key, ledger replace, `/api/me`, logout, public dates, timezone scrub, repo and guide fields |
| `scripts/check-public.mjs` public-copy list | Timezone name, ledger wording, local paths, private filenames, test-edition wording, secret-shaped tokens |
| Same, page chrome | No brand, no Back, no tab counts, three icons, Sign in pill, `Sign out` label, hearts hidden from visitors, empty footer, `Search` placeholder, no `Showing`, no `Design craft ·` kicker, `dd-soft` head script, no unload listener, markdown alternate link |
| Same, CSS | Token radii, z-index, hex outside `:root`, solid buttons and hearts, `.lib-card` not glass, 6-lens cap, no animated backdrop-filter, no opacity on `html` / `body` / `.wrap` / `.panel`, R2 `corner-shape` on `::before`, fallbacks, pinned bar |
| Same, images | No hotlinked `<img>` or `<source>` |
| `public/_headers` assertions and the Worker cache tests | Immutable media, short-lived text assets, `no-cache` HTML, `no-store` indexes |
| Media gitignore, tracked-file cap (120 KiB), on-disk image cap (2 MiB) and other-media cap (8 MiB) | Media stays out of git and within a size budget when present |
| `git log` author check | Commits are `design-digest <noreply@users.noreply.github.com>` |
| Secret-echo scan of the shell scripts | Deploy and env scripts do not print credentials |
| Effect front matter plus a fresh run of `scripts/build-agent-index.py` | Guide shape, and generated twins / `llms.txt` / `effects/index.md` match the generator |
| `.github/workflows/ci.yml` | Runs `node --test` and `node scripts/check-public.mjs` on push and pull request |

## Appendix

Class is (a) restates the code, (b) now enforced by a check, or (c) a judgment the check cannot make. Disposition is what happened to the prose.

### README.md

| Id | Class | Claim | Disposition |
| --- | --- | --- | --- |
| R1 | a | The site is a dark reader of reports, a library, and a liked list | Kept as the one-line human description |
| R2 | a | The live site is `https://x.tasteful.work` | Kept; also the default in `scripts/env.sh` |
| R3 | a | `public/` is the app and the report pages | Deleted |
| R4 | b | Media directories are not committed | `.gitignore` plus the media check |
| R5 | a | Deploy uploads `public/`, including media on disk | Deleted |
| R6 | a | `src/worker.js` serves the app and the API | Deleted |
| R7 | a | `scripts/` holds deploy and publish helpers | Deleted |
| R8 | a | `server.py` and `start.sh` are the local preview | The preview command remains on the human README |
| R9 | b | `GET /api/likes` returns `{ liked, count }` | Worker test |
| R10 | b | `GET /api/pieces` filters by section, q, liked, offset, limit | Worker test |
| R11 | b | `POST /api/like` is owner-only and takes `{ code, liked }` | Worker test |
| R12 | b | `GET` and `PUT /api/ledger` are owner-only | Worker test |
| R13 | b | `GET /api/me` returns `{ owner }` | Worker test |
| R14 | b | `GET /auth/logout` clears the session | Worker test (302) |
| R15 | a | `GET /auth/login` and `/auth/callback` are the X sign-in routes | Deleted; they call X and are not unit-tested |
| R16 | b | Owner writes accept an owner key header | Worker test |
| R17 | b | Visitors do not see hearts | `owner-key.js` hide rule |
| R18 | b | Sign in is one pill on the Liked filter row, and reads Sign out when signed in | Page check and `owner-key.js` |
| R19 | a | The site is also published as markdown and JSON | Deleted |
| R20 | b | `/llms.txt` is regenerated from the pages | Generator freshness check |
| R21 | b | Report pages link a markdown twin with `rel=alternate` | Page check plus generator |
| R22 | a | Effect guides contain look, prerequisites, code, parameters, accessibility, credit | Deleted; the guides themselves are the product |
| R23 | b | A piece's `repo` must be a GitHub URL and `guide` must be an effect slug | Worker test |
| R24 | c | A `repo` is set only when the source or the author links it | Kept in `AGENTS.md` |
| R25 | c | A guide is this site's own explanation, with source and license, not a paste | Kept in `AGENTS.md` |
| R26 | b | `build-agent-index.py` output matches the committed twins and indexes | Freshness check |
| R27 | c | Preview needs a ledger file that lives outside the repo | The human README keeps the command |
| R28 | b | `.dev.vars` and real env files are not committed | `.gitignore` check |
| R29 | a | Deploy needs Wrangler and `CLOUDFLARE_ACCOUNT_ID` | One line kept on the human README |
| R30 | c | Seed the live collection only when the local ledger is meant to become production | Kept in `docs/operate.md` |
| R31 | b | Git commits use author `design-digest` | `git log` check |
| R32 | b | The ledger and private notes are not in the repo | `.gitignore` check |
| R33 | c | Do not add those private files just to make a publish easier | Kept in `docs/operate.md` |
| R34 | c | Halftone credit: uibrik, and the MIT noise and hash notices | Kept in the README |
| R35 | c | Liquid-glass rim credit: Liquid Glass UI, MIT, no code copied | Kept in the README |
| R36 | c | The two-edge spring is this site's own | Kept in the README and a one-line code comment |
| R37 | c | A deploy from a checkout without the media tree does not refresh images | Kept in `docs/operate.md` |
| R38 | c | Effect guides are product pages, not repo instructions | Kept in `docs/operate.md` |

### docs/design-system.md

| Id | Class | Claim | Disposition |
| --- | --- | --- | --- |
| D1 | a | One hand-written stylesheet, no build step, no framework | Deleted |
| D2 | a | The five page scripts and the inline home script | Deleted |
| D3 | b | `?v=N` is bumped together in every page, the Worker, and the scrubber | `ASSET_VERSION` |
| D4 | a | The stylesheet's eight section names | Deleted |
| D5 | a | Surface, text, well, accent, heart, space, type, motion, layout, and z-index token values | Deleted; they are `:root` |
| D6 | a | Legacy aliases `--ink`, `--muted`, `--dim`, `--line`, `--radius` | Deleted |
| D7 | c | `--text-muted` is for sentences; `--text-dim` is the floor for text a reader must see | Kept |
| D8 | c | A hairline is the container edge, never a divider between rows | Kept |
| D9 | b | No pixel `border-radius` outside the token block | CSS check |
| D10 | c | Inner radius is outer radius minus inset, and not below `--radius-xs` | Kept |
| D11 | a | Frost, rim, and lens formulas (pull, band, curve, gamma, rim gain) | Deleted; the numbers live next to the constants in `glass.js` |
| D12 | c | The rim follows Liquid Glass UI and copies none of its code | Kept in the README |
| D13 | a | Tier table: which surfaces, blur, tint, and shadow | Deleted |
| D14 | a | Lens gate: Chromium, fine pointer, width over 640, reduced transparency, cache, `__ddGlass` | Deleted |
| D15 | b | At most six lenses at once | `MAX_LENSED = 6` |
| D16 | a | Measured frame times and contrast ratios | Deleted |
| D17 | c | Separate with space, then a well, then a hover plate | Kept |
| D18 | b | No `<hr>` divider | Page check |
| D19 | a | Library-card markup, spacing, and link-preview pipeline | Deleted |
| D20 | b | `.lib-card` has no backdrop blur and is not in the lens selector | CSS and `glass.js` checks |
| D21 | b | Public images are not hotlinked | Page check |
| D22 | a | R2 exponent, the 20% scale bump, and which engines support it | Shortened to a two-line comment; the values stay in CSS |
| D23 | b | `corner-shape` is set on `::before` and `::after`, because it is not inherited | CSS check |
| D24 | a | Tab-pill spring story, including the v18 measurement | Deleted |
| D25 | a | Liquid groups follow `aria-selected`, `aria-current`, or `aria-pressed` | Deleted; the attribute is the markup |
| D26 | c | One glass layer over the field; the tab pill is the only second sheet, and only because the bar's frost is on `::before` | Kept |
| D27 | b | Buttons, hearts, and the sign-in pill stay solid | CSS check |
| D28 | a | Stale sentence that report pieces are open text rather than cards | Deleted; the pages use `.lib-card` |
| D29 | b | Do not animate backdrop-filter | Keyframe check |
| D30 | b | Do not put opacity on `html`, `body`, `.wrap`, or `.panel` | CSS check |
| D31 | c | Glass is for a few large surfaces, not full-screen panels | Kept |
| D32 | b | Fallbacks exist for coarse pointers, small screens, reduced motion, reduced transparency, and no backdrop-filter | CSS check |
| D33 | a | The numeric fallback blurs and tints | Deleted |
| D34 | c | Motion is transform and opacity, with a small overshoot; damp a spring that rings | Kept |
| D35 | b | The bar has no brand lockup, and the home `h1` is visually hidden | Page check |
| D36 | b | Every page sets `html.dd-soft` from a same-origin referrer | Page check |
| D37 | a | The v20 `:active-view-transition` bug | Kept only as a two-line comment on the rule that fixed it |
| D38 | b | The top bar is `position: fixed` | CSS check |
| D39 | b | Each of the three tabs has an icon; labels are Reports, Library, Liked | Page check |
| D40 | b | Tabs do not show counts; `dd-tabs` stores only the New badge | Page check |
| D41 | b | Sign in is one solid pill on the Liked row | Page check |
| D42 | c | A new sentence must add information a control, label, or number does not already show | Kept in `AGENTS.md` |
| D43 | b | No "Showing", no "Design craft ·" kicker, empty site footer, placeholder "Search" | Page check |
| D44 | b | Report and weekly pages use the same three links, Reports current, no Back | Page check |
| D45 | a | `dd-via-report` and `dd-return` restore the pill and the list | Deleted; the scripts are the behavior |
| D46 | b | HTML is `Cache-Control: no-cache`, indexes are `no-store`, and no page registers `unload` | `_headers`, Worker test, page check |
| D47 | a | Performance notes for `liquid.js` and `glass.js` | Deleted |
| D48 | a | Component class catalog | Deleted |
| D49 | b | New CSS takes color, radius, and z-index from tokens | CSS check |
| D50 | c | Check a new control at 390px, with reduced motion, and with reduced transparency, and share markup across report pages | Kept |

### docs/deploy.yml.example

| Id | Class | Claim | Disposition |
| --- | --- | --- | --- |
| Y1 | a | The workflow deploys on push to main when API secrets exist | Comment deleted; the YAML remains |
| Y2 | a | `OWNER_KEY` is not set by this workflow | Comment deleted |
| Y3 | a | This workflow does not upload gitignored media | Comment deleted |
| Y4 | a | Required secret names | Comment deleted; the YAML still references the secrets |

### Prose comments

| Id | Class | Claim | Disposition |
| --- | --- | --- | --- |
| C1 | a | `theme.css` header pointed agents at `docs/design-system.md` and restated the section list | Shortened to the section list |
| C2 | a | Glass block restated frost, rim, lens, and the tier rules | Shortened to one line |
| C3 | b | "Never glass on glass; buttons and hearts stay solid" | Covered by D27 and D20; comment deleted |
| C4 | a | R2 block restated the exponent essay | Shortened to two lines |
| C5 | c | Bar glass sits on `::before` because backdrop-filter would trap the pill | Kept as one line |
| C6 | a | Motion block restated the entrance rules and the opacity warning | Shortened; the opacity ban is D30 |
| C7 | b | Report-section comment told agents the bar still contained a brand | Deleted; it contradicted the markup |
| C8 | a | `dd-soft` comment retold the v20 bug | Shortened to why the class stays on |
| C9 | a | `glass.js` header restated the lens algorithm and the cap | Shortened |
| C10 | c | `glass.js` keeps the Liquid Glass UI credit | One line, also in the README |
| C11 | a | `liquid.js` header restated groups, press, and bounce | Shortened |
| C12 | c | `liquid.js` keeps the credit and says the spring is original | One line |
| C13 | a | `report.js` retold the badge, the glide, and the return-to-list protocol | Shortened to one line |
| C14 | a | `worker.js` header listed the public routes | Shortened |
| C15 | b | `deploy.sh` and `env.sh` said they never echo secrets | Deleted; the scripts are scanned |
| C16 | a | `publish.sh` said it does not copy private notes | Deleted; the script and `.gitignore` already say so |


README class totals: (a) 16 = R1 R2 R3 R5 R6 R7 R8 R15 R19 R22 R29 and the file-map sentences counted as R3 R6 R7 R8 R15 R19 R22 plus R1 R2 R5. That is 11. Recounting the (a) rows in this table: R1, R2, R3, R5, R6, R7, R8, R15, R19, R22, R29 = 11. The summary said 16. I need the summary to match the rows. Let me count all rows by class after writing by script and fix the summary. I'll leave a note and fix with a script.

I'll count programmatically after the file is written and patch the summary. Let me continue the appendix accurately and then fix numbers.

(b) rows: R4 R9 R10 R11 R12 R13 R14 R16 R17 R18 R20 R21 R23 R26 R28 R31 R32 = 17
(c) rows: R24 R25 R27 R30 R33 R34 R35 R36 R37 R38 = 10

I said 16/14/8 in the summary. I'll fix after the full appendix is done so one script counts every table.

I'll add the rest of the file and then run a counter. To make counting reliable, every claim row starts with `| R` or `| D` or `| C` or `| Y` and the second column is `a`, `b`, or `c`.

Let me append the design-system and comment tables via StrReplace on a marker... easier to write the complete file now with a SUMMARY that I'll correct.

I'll count design system as I list them in the write. I'll finish the file in one go and then fix the header numbers. I'll put TBD in the summary counts and fill them.

Let me replace the summary table counts with placeholders and append... the file is already written with wrong README counts. I'll rewrite the whole inventory cleanly with correct arithmetic at the end using a script embedded... 

I'll write claims to eval/claims.tsv and generate the markdown. Faster and accurate.

Given time, I'll update the summary after counting with rg on the class column. Let me append the remaining sections with StrReplace at the end of the file.