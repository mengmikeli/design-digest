# Design system

Design Digest uses one hand-written stylesheet, `public/theme.css`, with no build step and no framework. Pages are static HTML plus four small scripts: `halftone.js` (the background field), `glass.js` (the refraction lens and rim light), `report.js` (hearts on report pages) and the inline script on the home page. Assets are cache-busted with a `?v=N` query; bump it in every page, `src/worker.js` and `scripts/scrub-public-copy.py` whenever any of them changes.

## File map

| Section | What lives there |
| --- | --- |
| 1. Tokens | Every color, space, radius, type size, motion value, z-index and glass value, as CSS variables on `:root` |
| 2. Base | Reset, document, headings, links, figures |
| 3. Layout | Content column, panels, filter rows, footer |
| 4. Components | Top bar, tabs, chips, badges, filters, inputs, pagination, sign-in pill, masthead, cards, empty and skeleton states, piece, heart |
| 5. Glass | The three material tiers and their fallbacks |
| 6. Utilities | `[hidden]`, `.sr-only` |
| 7. Report-specific | Rules only report pages need |
| 8. Responsive | Small-screen overrides |

## Tokens

| Group | Tokens |
| --- | --- |
| Surface | `--bg #0a0a0a`, `--surface #0e0e0e`, `--surface-raised #141414`, `--card rgba(14,14,14,.82)` |
| Text | `--text #fff`, `--text-muted #a1a1aa`, `--text-dim #8b8b94` |
| Hairline | `--border rgba(255,255,255,.10)`, `--border-hover .18` |
| Accent | `--accent #fff`, `--accent-soft .10`, `--link #e4e4e7`, `--focus .35`, `--button-bg #fff`, `--button-fg #0a0a0a` |
| Heart | `--heart #f43f5e` |
| Space | `--space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64 px; `--space-4h` 20px is the card inset |
| Radius | `--radius-xs 8`, `-sm 12`, `-md 16`, `-lg 22`, `-card 20`, `-pill 999`. Concentric rule: inner radius = outer radius minus inset (liked-card thumbnail = 20 - 12 = 8; tab = bar 22 - bar inset). |
| Type | `--fs-2xs..2xl` = 11, 12, 13, 14, 15, 17, 20, 28 px |
| Motion | `--ease`, `--ease-out`, `--dur-fast 120ms`, `--dur-base 180ms`, `--dur-enter 360ms`, `--stagger 45ms`, `--dur-view 180ms` |
| Layout and controls | `--measure 760px`, `--measure-text 72ch`, `--pill-h 32px` (44px on coarse pointers), `--bar-inset`, `--focus-ring` (2px focus outline) |
| Z-index | `--z-base 0` field, `--z-content 1`, `--z-float 20`, `--z-chrome 40` |

Legacy aliases (`--ink`, `--muted`, `--dim`, `--line`, `--radius`) remain and point at the names above.

Text rules: `--text-muted` for sentences; `--text-dim` is for short labels and meta and is held at 4.5:1 or better on cards and glass. Do not go dimmer for anything a reader needs.

## Glass

Glass is a control-layer material in three layers, each an enhancement of the one below:

1. **Frost** (all browsers): backdrop blur and saturate, a translucent tint, a 1px inner highlight and a faint specular gradient.
2. **Rim** (tiers 2 and 3): a 1px specular ring in a `::after`, brightest where the light hits. Its angle is `--glass-light` (140 to 180deg), which `glass.js` moves slightly with the pointer on fine pointers without reduced motion.
3. **Lens** (Chromium only): real refraction at the edge. `glass.js` draws a displacement map on a canvas at the element's size and corner radius, wraps it in an SVG `feDisplacementMap` filter, and sets `--lens: url(#id)` and `.is-lensed` on the element. CSS then uses `backdrop-filter: var(--lens) blur() saturate() brightness()`. Only the outer 30px bends (max shift 9px, profile `u^2`, slope kept under 0.65 so the rim never smears); the interior is untouched. The top bar also has a 7% red/green/blue split. No network cost.

| Tier | Use | Frost blur | Lens blur | Tint | Shadow |
| --- | --- | --- | --- | --- | --- |
| 1 `glass-1` | Masthead, quiet surfaces. Frost only. | 8px | n/a | `rgba(14,14,14,.62)` | hairline |
| 2 `glass-2` | Cards: report, liked, taught, empty state | 18px | 8px | `rgba(14,14,14,.52)` | `0 8px 28px` |
| 3 `glass-3` | Floating chrome: the sticky top bar | 24px | 10px | `rgba(12,12,12,.44)` | `0 10px 36px` |

Frost saturates at 140%; the lens at 160% with `--glass-lens-brightness: 1.12`.

Lens gating (`glass.js`): Chromium, `(pointer: fine)`, width over 640px, no `prefers-reduced-transparency`. At most 6 elements (top bar first, then those nearest the viewport centre, within a 35% margin) are lensed at once; filters are cached per size and removed when unused; the lens turns off if the halftone field steps its quality down. `window.__ddGlass` exposes state for tests.

Measured (headless Chromium, software rendering, an upper bound): lens on, 100 ms median frame while scrolling the reports list with the field running; frost only, 83 ms; no backdrop filter, 83 ms. Text contrast at the 95th percentile of pixels behind cards and bar, lens on: white 16:1, muted 6.4:1, dim 4.8:1. Not measured on a real GPU or in Safari.

Rules:

- One glass layer over the field. Never put glass inside glass.
- Buttons, hearts and the sign-in pill stay solid.
- Piece articles are open text, not boxed cards, so they are not glass.
- Never animate the blur. Never put opacity on an ancestor of glass (it cuts the glass off from the field); animate the glass element itself.
- No glass for full-screen panels.

### Fallbacks

- Not Chromium (Safari, Firefox), coarse pointer, width up to 640px: frost plus rim, no lens.
- No `backdrop-filter` support: solid `--card`, no rim, no shadow.
- `prefers-reduced-transparency: reduce`: solid `--card`, no blur, specular, rim, shadow or lens.
- `prefers-reduced-motion: reduce`: blur capped at 8px (6px for tier 1), saturate 120%, rim does not follow the pointer.
- Coarse pointer or width up to 640px: blur 6 / 12 / 16px and tints raised to .72 / .66 / .60.

## Motion

Only opacity and transform move, so nothing shifts layout. Entrance (`dd-rise`, 8px, `--dur-enter`) staggers headings then up to 8 cards by `--stagger`, and runs on first load and on tab switch (class `.is-entering` on the panel, set by the home script), not when search results re-render. Hover lifts report cards 2px and brightens the rim; press scales controls to .97 to .995. Opening a report and going back use cross-document view transitions (`@view-transition { navigation: auto; }`), and switching tabs uses `document.startViewTransition` when available; both are a root cross-fade of `--dur-view`, so the glass keeps its backdrop in both snapshots. Without view transitions the entrance animation runs instead. Reduced motion removes all of it.

Focus: one 2px `--focus-ring` outline with a 2px offset (inset on tabs). Touch: controls are 44px high on coarse pointers.

## Components

Top bar (`.topbar`, `.topbar-inner`, `.brand`, `.back`) and tabs (`.tabs`, `.tab`, `.tab-badge`, `.tab-count`, `.subtabs`); chips and badges (`.chip`, `.badge`, `.badge-new`, `.nd-tag`); filters (`.filters`, `.filter-group`, `.filter`); input (`.search`); pagination (`.show-status`, `.load-more`, `.more-row`, `.sentinel`); sign-in pill (`.dd-auth`, `.btn-primary`); masthead (`.masthead`, `.stat`); cards (`.report-card`, `.liked-card`, `.taught`); states (`.empty-state`, `.skeleton`); piece (`article.piece`, `.heart-row`, `.code`, `dl.props`, `.link-list`); heart (`.heart`, `.is-liked`, `.save-msg`); piece actions (`.piece-actions`, `.pill-link`: Repo and Implementation guide links).

## Adding a component

1. Use tokens only: no raw hex, pixel radii or z-index numbers. Add a token first if one is missing.
2. Put the rules in section 4, next to related components, with a one-line comment.
3. Pick a material. Containers on the field opt into glass with `glass-1`, `glass-2` or `glass-3` (or by adding the selector to the tier lists in section 5). Controls stay solid.
4. Give it `:hover`, `:focus-visible` and `[hidden]` states where they apply, using `--focus-ring`, and size controls with `--pill-h`.
5. Check it at 390px wide, with reduced motion and with reduced transparency. Glass elements are picked up by `glass.js` through its selector list.
6. If report pages use it, add its markup to the shared page partials used by the report generator so every page stays identical.
7. Bump `?v=` everywhere the assets are referenced.
