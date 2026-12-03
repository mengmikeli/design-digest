# Design system

Design Digest uses one hand-written stylesheet, `public/theme.css`, with no build step and no framework. Pages are static HTML plus three small scripts: `halftone.js` (the background field), `report.js` (hearts on report pages) and the inline script on the home page. Assets are cache-busted with a `?v=N` query; bump it in every page, `src/worker.js` and `scripts/scrub-public-copy.py` whenever any of them changes.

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
| Space | `--space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64 px |
| Radius | `--radius-xs 8`, `-sm 12`, `-md 16`, `-lg 22`, `-pill 999` |
| Type | `--fs-2xs..2xl` = 11, 12, 13, 14, 15, 17, 20, 28 px |
| Motion | `--ease`, `--dur-fast 120ms`, `--dur-base 160ms` |
| Z-index | `--z-base 0` field, `--z-content 1`, `--z-float 20`, `--z-chrome 40` |

Legacy aliases (`--ink`, `--muted`, `--dim`, `--line`, `--radius`) remain and point at the names above.

Text rules: `--text-muted` for sentences; `--text-dim` is for short labels and meta and is held at 4.5:1 or better on cards and glass. Do not go dimmer for anything a reader needs.

## Glass

Glass is a control-layer material: frosted translucency from a backdrop blur and saturate, a translucent tint, a 1px inner highlight (inset shadow) and a faint specular gradient. No SVG refraction.

| Tier | Use | Blur | Tint | Shadow |
| --- | --- | --- | --- | --- |
| 1 `glass-1` | Masthead, quiet surfaces. Use sparingly. | 8px | `rgba(14,14,14,.62)` | hairline |
| 2 `glass-2` | Cards: report, liked, taught, empty state | 18px | `rgba(14,14,14,.52)` | `0 8px 28px` |
| 3 `glass-3` | Floating chrome: the sticky top bar | 24px | `rgba(12,12,12,.44)` | `0 10px 36px` |

All tiers saturate at 140%.

Rules:

- One glass layer over the field. Never put glass inside glass.
- Buttons, hearts and the sign-in pill stay solid.
- Piece articles are open text, not boxed cards, so they are not glass.
- Never animate the blur. Keep blur moderate; the field redraws behind every glass box each frame.
- No glass for full-screen panels.

### Fallbacks

- No `backdrop-filter` support: solid `--card`, no shadow.
- `prefers-reduced-transparency: reduce`: solid `--card`, no blur, specular or shadow.
- `prefers-reduced-motion: reduce`: blur capped at 8px (6px for tier 1) and saturate 120%.
- Coarse pointer or width up to 640px: blur 6 / 12 / 16px and tints raised to .72 / .66 / .60.

## Components

Top bar (`.topbar`, `.topbar-inner`, `.brand`, `.back`) and tabs (`.tabs`, `.tab`, `.tab-badge`, `.tab-count`, `.subtabs`); chips and badges (`.chip`, `.badge`, `.badge-new`, `.nd-tag`); filters (`.filters`, `.filter-group`, `.filter`); input (`.search`); pagination (`.show-status`, `.load-more`, `.more-row`, `.sentinel`); sign-in pill (`.dd-auth`, `.btn-primary`); masthead (`.masthead`, `.stat`); cards (`.report-card`, `.liked-card`, `.taught`); states (`.empty-state`, `.skeleton`); piece (`article.piece`, `.heart-row`, `.code`, `dl.props`, `.link-list`); heart (`.heart`, `.is-liked`, `.save-msg`); piece actions (`.piece-actions`, `.pill-link`: Repo and Implementation guide links).

## Adding a component

1. Use tokens only: no raw hex, pixel radii or z-index numbers. Add a token first if one is missing.
2. Put the rules in section 4, next to related components, with a one-line comment.
3. Pick a material. Containers on the field opt into glass with `glass-1`, `glass-2` or `glass-3` (or by adding the selector to the tier lists in section 5). Controls stay solid.
4. Give it `:hover`, `:focus-visible` and `[hidden]` states where they apply, using `--focus`.
5. Check it at 390px wide, with reduced motion and with reduced transparency.
6. If report pages use it, add its markup to the shared page partials used by the report generator so every page stays identical.
7. Bump `?v=` everywhere the assets are referenced.
