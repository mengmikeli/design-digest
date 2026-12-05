# Design system

Design Digest uses one hand-written stylesheet, `public/theme.css`, with no build step and no framework. Pages are static HTML plus five small scripts: `halftone.js` (the background field), `glass.js` (the refraction lens and rim light), `liquid.js` (liquid motion: the selection pills, button press squish and the top bar bounce; every page), `report.js` (hearts on report pages) and the inline script on the home page. Assets are cache-busted with a `?v=N` query; bump it in every page, `src/worker.js` and `scripts/scrub-public-copy.py` whenever any of them changes.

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
| Hairline | `--border rgba(255,255,255,.10)`, `--border-hover .18`. Only for the rim of a glass or card container, never as a divider (see Separation below). |
| Well | `--well-bg rgba(255,255,255,.045)`, `--well-hover .08`, `--well-shadow inset 0 1px 3px rgba(0,0,0,.30)`, `--well-inset` = `--space-2`, `--well-row` = `max(--space-1, --radius-sm - --well-inset)` |
| Accent | `--accent #fff`, `--accent-soft .10`, `--link #e4e4e7`, `--focus .35`, `--button-bg #fff`, `--button-fg #0a0a0a` |
| Heart | `--heart #f43f5e` |
| Space | `--space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64 px; `--space-4h` 20px is the card inset |
| Radius | `--radius-xs`, `-sm`, `-md`, `-card`, `-pill`. R1 base: 8, 12, 16, 20, 999px. With R2 corners (below): 10, 14, 20, 24, 999px. `--radius-lg` is a legacy alias of `--radius-card` (the top bar is a card-radius surface; it was 22px). Concentric rule: inner radius = outer radius minus inset (liked-card thumbnail = card 24 - inset 12 = 12 with R2, 8 with R1; tab and tab pill = bar 24 - bar inset 8 = 16). |
| Type | `--fs-2xs..2xl` = 11, 12, 13, 14, 15, 17, 20, 28 px |
| Motion | `--ease`, `--ease-out`, `--ease-spring` (6% overshoot), `--dur-fast 120ms`, `--dur-base 180ms`, `--dur-spring 560ms`, `--dur-enter 520ms`, `--stagger 45ms`, `--dur-view 180ms`, `--dur-tab 520ms`, `--dur-tab-press 160ms` |
| Layout and controls | `--measure 760px`, `--measure-text 72ch`, `--pill-h 32px` (44px on coarse pointers), `--bar-inset`, `--focus-ring` (2px focus outline) |
| Z-index | `--z-base 0` field, `--z-content 1`, `--z-float 20`, `--z-chrome 40` |

Legacy aliases (`--ink`, `--muted`, `--dim`, `--line`, `--radius`) remain and point at the names above.

Text rules: `--text-muted` for sentences; `--text-dim` is for short labels and meta and is held at 4.5:1 or better on cards and glass. Do not go dimmer for anything a reader needs.

## Glass

Glass is a control-layer material in three layers, each an enhancement of the one below:

1. **Frost** (all browsers): backdrop blur and saturate, a translucent tint, a 1px inner highlight, a faint specular gradient and a soft two-layer drop shadow with a dark hairline outside the edge.
2. **Rim** (tiers 2 and 3): a crisp light line just inside the edge, all the way round, in a `::after` ring (`--glass-line` .42 where the light hits and on its echo at the far corner, `--glass-line-far` .24 between). Its angle is `--glass-light` (140 to 180deg), which `glass.js` moves slightly with the pointer on fine pointers without reduced motion.
3. **Lens** (Chromium only): the rim bends the field. `glass.js` draws a displacement map on a canvas at the element's size and corner radius (CSS px resolution), wraps it in an SVG filter and sets `--lens: url(#id)` and `.is-lensed` on the element. CSS then uses `backdrop-filter: var(--lens) blur(1px) saturate(150%)`. The map is a radial rim: each point near the edge looks toward the centre by up to 6.5% of the viewport per axis (viewport capped at 1600px, bucketed to 40px so resizes reuse maps, never past the centre), falling off as `(1 - depth / (0.7 x half the short side))^12`, so the bend lives in a band about 10px wide and pools what lies further in along the edge. In the same filter, after the bend, a gamma of 0.72 lifts the dim halftone dots behind the glass (black stays black) and the rim band is brightened by up to 60% (`x(1 + 0.6k)`, k being the falloff). The face stays calm under the tint. No colour split. No network cost.

The rim model (radial pull, its 6.5% / 0.7 / ^12 constants, the light 1.5x-saturated frost and the line inside the rim) follows the GlassCard of Liquid Glass UI by Bilal Abdullah Gürşen (https://github.com/bilalgursen/liquid-glass, MIT). That kit draws it in WebGL2 from a snapshot of the page; ours is an independent reimplementation as an SVG displacement map through `backdrop-filter`, with no code copied. See the README third-party notices.

| Tier | Use | Frost blur | Lens blur | Frost tint | Lens tint | Shadow |
| --- | --- | --- | --- | --- | --- | --- |
| 1 `glass-1` | Masthead, quiet surfaces. Frost only. | 8px | n/a | `rgba(14,14,14,.62)` | n/a | hairline |
| 2 `glass-2` | Cards: report, liked, taught, empty state | 8px | 1px | `rgba(20,20,22,.68)` | `rgba(20,20,22,.68)` | `0 16px 36px` + `0 26px 56px` |
| 3 `glass-3` | Floating chrome: the pinned top bar | 10px | 1px | `rgba(18,18,20,.62)` | `rgba(18,18,20,.62)` | `0 12px 32px` + `0 24px 56px` |

Frost saturates at 140%; the lens at 150% (`--glass-lens-brightness: 1`; the lift is the gamma inside the filter). On lens glass the field shows through the face, so `--text-dim` steps up to `--text-dim-on-lens` (`#96969e`) inside `.is-lensed`.

Lens gating (`glass.js`): Chromium, `(pointer: fine)`, width over 640px, no `prefers-reduced-transparency`. At most 6 elements (top bar first, then those nearest the viewport centre, within a 35% margin) are lensed at once; filters are cached per size, radius and viewport bucket and removed when unused; the lens turns off if the halftone field steps its quality down. `window.__ddGlass` exposes state for tests.

Measured (headless Chromium, software rendering, an upper bound): lens on, 100 ms median frame while scrolling the reports list with the field running; frost only, 83 ms; no backdrop filter, 67 ms. A map takes about 5 ms to draw (cached after). Text contrast at the 95th percentile of pixels behind cards and bar, lens on, at 1400 / 1000 / 820px wide: white 15:1 or better, muted 5.9:1 or better, dim on lens (`#96969e`) 5.2:1 or better (99th percentile 4.2:1, the darkest being badge and active-tab fills). Frost only: dim (`#8b8b94`) 5.0:1. Not measured on a real GPU or in Safari.

### Separation: no divider lines

Dividers (`hr`, `border-top` or `border-bottom` between rows, section rules) do not belong on glass: a hard line across a surface that reads as a lit slab of glass looks like a sticker. Inside and between containers, separate with, in order of preference:

1. **Space.** The 4px scale: `--space-3` between list rows, `--space-7` between pieces, `--space-4` to `--space-5` between a container's header and its content. Footer, section heads, pieces and weekly lists use space only.
2. **A well.** A group of rows (`.link-list`, the report "From the hearts" box `.taught ul`, masthead stats `.mast-stats`) sits in an inset, tint-only recess: `--well-bg` fill, `--well-shadow` inset shadow, `--radius-sm` corners (R2 where supported) and `--well-inset` padding. Wells are flat tints: no blur, no lens, so they cost nothing against the 6-lens cap. Rows inside have the concentric radius `--well-row` (outer radius minus inset), so the corners nest.
3. **A hover plate.** Rows in a well get a soft `--well-hover` plate on hover (mouse only: `hover: hover` and `pointer: fine`) and on `:focus-within`, with a 160ms background transition. Nothing is drawn at rest, and the plate is the row's own box, so nothing shifts.

Contrast: a well adds 4.5% white over a card and the hover plate 8%. Computed for `--text-dim` (`#8b8b94`): about 5.1:1 on a well and 4.6:1 on a hover plate, so the 4.5:1 floor holds (computed from the tints, not re-measured on the lens). The rim line of a container (`--border`) stays; it is the edge of the glass, not a divider. Rule of thumb: if you want to add a line, add space; if space is not enough, add a well.

### Library and report cards (`.lib-card`)

Each Library piece and each piece on a report page (and the Creators block in both) is its own container; the same markup and CSS serve both (report pages: `dd_partials.piece_card`; the Creators block is `section.block.lib-card.creators`, a card holding a links well in a grid of 180px columns). Each container is its own, so cards read as separate things in a long list. Markup, from `renderLibraryCard` in `index.html`: `article.piece.lib-card` with `header.lib-head` (title with the New direction tag, then a meta row: code, section chip, heart), the media `figure`, `div.lib-body` (facts `dl.props`, summary paragraphs) and `footer.lib-foot` (Repo and guide pill links, then the links well). Space and tint separate the parts; no rules. Rhythm from the 4px scale: card inset `--lib-inset` (16px, 20px at the bottom), 16px between header, media, body and foot, 16px between cards; a section head (`.theme-heading` and its lede) sits 32px above the first card of a group.

Surface: tier 2 in look (tint `--glass-bg-tint`, specular, a light top edge, a `--glass-border` rim line, one small shadow, `--radius-card` with R2 corners) but not glass: no backdrop blur, no masked rim layer, and it is not in the `glass.js` selector, so it never takes a lens and the 6-lens budget is untouched. Frost on every card cost about 2x scroll frame time in the software-rendered test (24 cards with large images); the masked rim and the two-layer shadow were most of the rest, so those stay with the big surfaces. The tint is denser (0.80 against 0.68) to make up for the missing blur. Inner radii are concentric: media and the links well use `--lib-inner` = card radius minus `--lib-inset` (never below `--radius-xs`), and well rows use that minus `--well-inset`. Hover brightens the rim only (cards are not links). Liked cards are the other card in this family: same radius token, rim and tint family, with a thumbnail beside the text instead of a header, so the two views read as one system. The 390px layout is one column, `dl.props` stacked, no horizontal overflow (`scrollWidth` 390).

### Link previews

A link row (`.link-list li.has-thumb > a.lp`) with an image shows a thumbnail in a fixed 16:10 box (144px wide, 104px at 390px; lazy, `height: auto` with the aspect box so there is no layout shift), the title (two lines at most) and a meta line; the whole row is one link, with the well's hover plate. A row with no image keeps the plain title-and-meta layout. Thumbnail radius is concentric with the row. Where the data comes from, at build time (private tool `link_previews.py`, cache `link-previews.json`, public projection `public/link-previews.json`): an X post link that is a piece's own source post uses that piece's already hosted media (no fetch, no hotlink); any other page is fetched once for og:image, og:title and og:site_name and the image is re-hosted as a 480px webp under `public/media/previews/` (hotlinking third-party images is unreliable and leaks visits, so none is hotlinked). A generic label (Live demo, Source, Making-of, Tutorial, Walkthrough video, Plugins) gives way to the page title and moves to the meta line. X profile links and pages without an image are title-only. Report pages carry the rows in their HTML (`dd_partials.link_item`); the home page reads `/link-previews.json` and builds the same rows for Library pieces (`linkItemHtml`). Liked cards already show a thumbnail and title and are unchanged.

### Corners (R2)

Every non-pill radius is a token (`--radius-xs` skeletons and link focus outlines, `--radius-sm` images, figures and list blocks, `--radius-card` cards, masthead, the top bar and, minus the bar inset, the tabs and the tab pill). No stray pixel radii remain in `theme.css` or the generated pages. Capsules (`--radius-pill`: filters, hearts, links, badges, inputs, the filter pill) stay circular.

Where `corner-shape` is supported (Chromium 139+, checked with `@supports (corner-shape: superellipse(1.8))`) the non-pill radii use R2, continuous-curvature corners: `corner-shape: var(--corner)` with `--corner: superellipse(1.8)`. The exponent is 2^1.8, about 3.5: between a circle (2, R1) and a squircle (`corner-shape: squircle` is `superellipse(2)`, exponent 4), close to Figma's 60% corner smoothing. A superellipse corner reads smaller than a circle of the same radius, so the same block raises the scale about 20% (xs 8 to 10, sm 12 to 14, md 16 to 20, card 20 to 24). Border, `box-shadow`, `outline`, background clip and `backdrop-filter` follow the shape in Chromium; pseudo-elements that draw the rim or the bar's glass (`::before`, `::after`, `border-radius: inherit`) need `corner-shape` set too, because it is not inherited (they are in the same list). Safari and Firefox keep R1 at the base values. `glass.js` reads each element's computed `corner-shape`, and its displacement-map distance uses the same exponent in the corner squares, so the lens band follows the curve (the cache key includes the exponent). The tab pill stretches with a scale transform, as before; its corners stretch with it.

### Tab indicator

One glass pill (`.tab-pill`, made by `public/liquid.js`) sits behind the selected tab in the top bar. It is a second glass layer over the bar's: the same rim line, tint and shadow, and on Chromium the same lens through `glass.js` (inside the 6-element cap, right after the bar). To make that possible the bar's own glass moved to `.topbar-inner::before` (`z-index: -1`): an element with `backdrop-filter` is a backdrop root, so a pill inside it could only see the bar, never the field. This is the one exception to "no glass on glass".

Motion, on a switch: the pill's left and right edges are separate springs. The edge in the direction of travel is stiff and leads, the other is softer and follows, so the pill stretches (capped at 1.55x its width, and thinner as it stretches: 22% of height per unit of stretch). When the leading edge first reaches its target the pill squashes (up to 10% of its height; the squash spring is damping 0.5, so it eases back with at most one small rebound) and settles with a soft overshoot (damping 0.64, about 7%). The overshoot is held inside the bar's rim. A press squishes it (height -9%, width -3.5%) on a spring. Everything moves with `transform` only, so there is no layout work, and the lens map is built once for the pill's resting size (from `offsetWidth`, never the painted box): the stretch scales it, and a resize costs one small map (about 2 ms).

The ending is a different spring from the travel. Measured at 60fps (virtual time) on v18, the end of a move was jagged for two reasons: the slow, under-damped trailing edge (0.6x stiffness, damping 0.82) left the pill 2.3% narrower than rest for about 400ms and then crept back, a sub-pixel crawl lasting about 600ms; and the squash spring (damping 0.34) rang, so the height reversed direction 3 to 5 times in the last 600ms. The rest test was also stricter than a pixel can show (0.05px, 0.5px/s), which kept the loop alive longer. Now, once the leading edge has landed, the trailing edge closes in at the leading edge's stiffness, critically damped (ratio 1, no sag); once the overshoot has turned back the leading edge is critically damped at 1.4x stiffness (a glide, no long tail); both are eased in over 120ms (`BLEND`) so the velocity has no kink; and rest is 0.1px and 2px/s. Result: rest in about 0.83s instead of 1.17s, no width sag, 0 to 2 direction changes in the last 600ms, no frame-to-frame acceleration spike after 250ms. Constants in `liquid.js`: `LAND_TRAIL`, `BLEND`, `HOME_BOOST`, `SQUASH_ZETA`, `REST_PX`, `REST_V`.

| Token | Value | Use |
| --- | --- | --- |
| `--dur-tab` | 520ms | Settle time of the leading edge; `liquid.js` derives the spring stiffness from it (trailing edge 0.6x). Every liquid pill uses it. |
| `--dur-tab-press` | 160ms | Settle time of the press squish (pills and buttons). |

Sync: the pill follows `aria-selected` through one MutationObserver, so clicks, arrow keys (roving tabindex; Left, Right, Home, End move focus and activate), hash routes, back and forward all take the same path. A click also starts the move immediately, ahead of the view transition's update callback, so the pill and the page cross-fade run together (the pill is part of the root snapshot, so the old pill fades while the live one travels). The first paint has no animation: the pill is `visibility: hidden` until placed. Resize, font load and zoom re-measure and jump.

Fallbacks: not Chromium, a coarse pointer or width up to 640px gives the same pill with a 2px frost instead of the lens (the bar fits one row at 390px, tabs 44px tall). Reduced motion: the pill jumps, no stretch, no squash, no press. Reduced transparency or no `backdrop-filter`: a flat `--accent-soft` pill, no rim. Without JavaScript the selected tab keeps its flat `--accent-soft` fill. Selected tab count text is lifted to 86% white on the pill; labels on the pill measure white 7.7:1 and count text 5.6:1 at the 95th percentile with the lens on (13:1 and 9.4:1 with frost only), in a measurement of the label area at 1400 and 820px.

The motion idea (a glass lens that travels between options and swells while it moves) comes from the tabs of Liquid Glass UI (MIT); the two-edge spring model is this site's own. Tested standalone versions are steps 3 (tab indicator) and 4 (liquid groups, press, container bounce) of the liquid glass effects guide.

Rules:

- One glass layer over the field. Never put glass inside glass.
- Buttons, hearts and the sign-in pill stay solid.
- Piece articles on report pages are open text, not boxed cards, so they are not glass. In the Library every piece is a card (`.lib-card`, below): a container, but a cheap one, not glass.
- Never animate the blur. Never put opacity on an ancestor of glass (it cuts the glass off from the field); animate the glass element itself.
- No glass for full-screen panels.

### Fallbacks

- Not Chromium (Safari, Firefox), coarse pointer, width up to 640px: frost plus rim, no lens.
- No `backdrop-filter` support: solid `--card`, no rim, no shadow.
- `prefers-reduced-transparency: reduce`: solid `--card`, no blur, specular, rim, shadow or lens.
- `prefers-reduced-motion: reduce`: blur capped at 8px (6px for tier 1), saturate 120%, rim does not follow the pointer.
- Coarse pointer or width up to 640px: blur 6 / 8 / 10px and tints raised to .72 / .72 / .66.

## Motion

Only opacity and transform move, so nothing shifts layout. The moving parts are springs: `liquid.js` steps analytic damped springs in one frame loop, and CSS uses `--ease-spring`, a damped spring (damping ratio 0.66, about 6% overshoot) sampled into `linear()` (older engines get `--ease-out`). Tasteful, not jelly: every overshoot is a few percent.

**Liquid groups.** Any set of sibling options with a selected state is marked `data-liquid-group` with the attribute it follows, and gets one pill behind the selected option that travels as a liquid (the two-edge spring of the tab indicator above: stretches up to 1.55x the wider end, squashes on arrival, a press squishes it; it also moves vertically when a row wraps):

| Group | Attribute | Pill |
| --- | --- | --- |
| Top bar tabs (Reports, Library, Liked) | `aria-selected` | `.tab-pill`, glass, lensed on Chromium |
| Reports Type and Section, Library Section, Liked Section and Sort filter rows | `aria-pressed` | `.lq-pill`, frost only (2px blur, `--accent-soft` tint): the lens budget stays at 6 |

The pill follows the attribute through a MutationObserver, so clicks, keys, filter resets and the first paint take one path. A row inside a hidden panel is placed when the panel appears (a ResizeObserver re-measures it). The selected filter keeps its text colour; its own fill and border give way to the pill.

**Press.** Hearts (home and report pages), Repo and guide links (`.pill-link`), Load more, Back and the sign-in pill squish on press (96% wide, 90% high, settles in `--dur-tab-press`) and spring back past rest on release (stiffness 26/s, damping 0.36: about a 2% overshoot), from the pointer or from Enter and Space. With a mouse (`hover: hover` and `pointer: fine`) they swell 3% on hover, elastically (damping 0.42). A heart that becomes liked pops outward. Their CSS transitions skip `transform` (class `.lq-press`) so the spring owns it.

**Container bounce.** The top bar (`.topbar-inner`) breathes about its centre as the tab pill sets off, so it reads as expand and contract, the same on both sides: a spring (stiffness 15/s, damping 0.5, so a free spring swings back past rest by about 16% and settles in about 0.7s) kicked at 24/s for a jump across half the bar or more (35% minimum). `transform-origin` is the centre and there is no translate: at the peak the bar is 1.8% wider and 2.5% flatter, and the contraction past rest is narrower and taller by the same measure. When the pill's leading edge lands the bar takes a small symmetric vertical squash (up to 3%). The bar's glass is a `::before` layer, so the scale carries its backdrop-filter with it; measured, that cost nothing visible (see Performance below). Cards lift 3px on hover on the spring (`--dur-spring` 560ms) and sink to 98.5% on press; entrance (`dd-rise`: up 14px from 97% scale, `--dur-enter` 520ms on `--ease-spring`) staggers headings then up to 8 cards by `--stagger`, and runs on first load and on tab switch (class `.is-entering` on the panel), not when search results re-render.

**No brand or title in the bar (v23).** The bar holds only the three tabs; the "Design Digest" link and the v20 click-to-Reports behaviour are gone (the Reports tab does that). The home `h1` ("Design Craft Collection") and each panel's `h2` stay in the document as `.sr-only` headings, because the tabs already name the page; the document `<title>`, `llms.txt` and the markdown twins keep the full names for search and agents.

**Stillness on a tab switch.** The page title and description never move when tabs change: the masthead and `h1` have no entrance on a switch, and the panel's own `h2`, summary, filters and status line have no entrance at all; only the incoming cards and rows rise. (A bug in v20 made them bounce: the same-origin arrival rule was written with `:active-view-transition`, which matched only while a view transition ran, so the `.wrap` entrance animation returned when the transition ended and replayed. The rule is now a persistent class, `html.dd-soft`, set by a one-line script in each page's head when the referrer is the same origin.) Measured at animation-frame resolution over a tab switch: masthead and `h1` have one position, transform and opacity throughout.

**Pinned bar and tab icons (v23).** `.topbar` is `position: fixed` (it was sticky, which sat 8px lower at the top than once scrolled): one box (`height: var(--topbar-h)`, 53px, 54px on coarse pointers) at one place on home, report and weekly pages at every scroll offset; `body` reserves `--bar-reserve` above the content and `html` has `scroll-padding-top`, so nothing starts under it and anchors land clear. No scroll handler was added; glass.js still lenses it first (tier 3, lens kept while fixed). Each tab leads with a 16px outline icon (Reports a page, Library a grid, Liked the heart outline; `currentColor`, stroke 1.75, `aria-hidden`), then the label, which is always kept. The tabs are equal-width flex items, so liquid.js's pill measurement follows the same boxes; at 430px and below the New badge hides and icon + label fit (116px each at 390px).

**No tab counts (v24).** The Library and Liked tabs no longer show numbers (the masthead card has the figures); a tab is icon + label, and Reports keeps only its New badge, a distinct signal. `dd-tabs` in localStorage now carries just that badge for report pages.

**Sign in on the Liked row (v25).** The Sign in with X control is no longer in the page footer or fixed at the bottom of a report. A single pill sits at the right end of the Liked tab’s Section/Sort row: the X logo and the label “Sign in”, or “Sign out” when the owner is signed in. It uses the same solid liquid button as the other pills (press squish, R2 corners). After sign-in the session returns to `/#liked`. Hearts on report pages still work for the signed-in owner; visitors still cannot change likes.

**Copy rule (v23).** Say nothing a control, a label or a number already says: no panel subtitles, no filter-group labels (the groups keep `aria-label`), a bare "Search" placeholder (the label is `.sr-only`), no "Showing n of m" unless a search or filter narrows the list, one-line empty states, no "x.com" under every creator, no footer text (the footer is empty; Sign in lives on the Liked filter row), no "Design craft ·" prefix on report kickers, no topic chip on report cards that repeats the title and date. Add new copy only when it carries information.

**Reports are part of the same app (v22).** Every report and weekly page carries the home page's top bar: the same three tabs, in the same order and boxes, with Reports current (`<nav class="tabs" data-liquid-group="aria-current">` of `<a class="tab" href="/#…">` links, `aria-current="page"` on Reports). There is no Back button. The bar measures identically on both pages (checked at 1100px and 390px), so the cross-document cross-fade is invisible on it and it never jumps. Tab counts and the New badge on a report come from what the home page last showed (`localStorage` `dd-tabs`, written by the home page), with the liked count refreshed from `/api/likes`.

- **Leaving a report.** Any tab goes to home with that tab (`/#reports`, `/#library`, `/#liked`). They are plain links (modifier clicks, new tabs and no-JS work); a plain click leaves a one-shot `sessionStorage` note, `dd-via-report`. On arrival the home page paints its pill on Reports, where the report page had it, then hands the selection to the target tab two frames later, so the pill glides there (instant with reduced motion). The report page itself never moves the pill on click, so nothing jumps back.
- **Landing where you left.** Opening a report from the list records `dd-return` (card href, scroll position, Type and Section filters). Returning by the Reports tab or the browser's Back restores the filters and the scroll position and gives the card you opened a brief, quiet ring that fades (no ring motion with reduced motion). Opening a report starts at the top.
- **Back/forward cache.** HTML is served `Cache-Control: no-cache` (always revalidated, but bfcache-eligible; it was `no-store`), and no page has an `unload` handler, so the browser's Back can restore the home page as it was. On a `pageshow` with `persisted`, the home page re-measures the pills and refreshes the liked counts; halftone resumes from its own `pageshow` handler. When the page is not restored from bfcache, the `dd-return` path above restores it.
- **Stillness.** The `dd-soft` head script also applies on back/forward navigations, so nothing replays its entrance on any in-site navigation.

Opening a report and going back use cross-document view transitions (`@view-transition { navigation: auto; }`), and switching tabs uses `document.startViewTransition` when available; both are a root cross-fade of `--dur-view`, so the glass keeps its backdrop in both snapshots. The tab pill starts moving on the click, ahead of the transition's callback. Without view transitions the entrance animation runs instead.

**Performance.** One `requestAnimationFrame` loop drives every spring and stops when all of them are at rest, so nothing from `liquid.js` runs at idle. The loop reads no layout: rects and sizes are measured once per move (on click, resize, font load), and every frame only writes `transform`. `will-change: transform` is set on a moving element and cleared when it settles. Lens maps come from layout size, so a transform never builds one. Headless Chromium on software rendering, tab switch Reports to Liked to Library: `liquid.js` costs about 2ms of script in total, 0 idle frames; the bar scale is within noise of a bar that does not move (GPU 256 to 296ms either way). The one real cost found was in `glass.js`: `canvas.toDataURL` on a GPU-backed canvas took about 710ms when the lens map was built, fixed by creating the map canvas with `willReadFrequently` (CPU-backed): the same tab switch now spends about 10 to 25ms in `glass.js` instead of about 720ms. The home page's halftone field has its own frame loop (about 10 frames a second at idle here); that is separate from the liquid motion.

Reduced motion removes all of it: pills jump, nothing squishes, bounces, lifts or rises. Coarse pointers keep the pills and press squish (no hover swell). `window.__ddLiquid` exposes the springs for tests (`hold`, `advance(dt)`); `window.__ddTabs` is the tab group.

Focus: one 2px `--focus-ring` outline with a 2px offset (inset on tabs). Touch: controls are 44px high on coarse pointers.

## Components

Top bar (`.topbar`, `.topbar-inner`; `.brand` and `.back` retired in v22–v23) and tabs (`.tabs`, `.tab`, `.tab-icon`, `.tab-badge`, `.subtabs`); chips and badges (`.chip`, `.badge`, `.badge-new`, `.nd-tag`); filters (`.filters`, `.filter-group`, `.filter`); input (`.search`); pagination (`.show-status`, `.load-more`, `.more-row`, `.sentinel`); sign-in pill (`.dd-auth`, `.btn-primary`); masthead (`.masthead`, `.mast-stats` well, `.stat`); cards (`.report-card`, `.liked-card`, `.taught`); states (`.empty-state`, `.skeleton`); library card (`.lib-card`, `.lib-head`, `.lib-body`, `.lib-foot`); piece (`article.piece`, `.heart-row`, `.code`, `dl.props`, `.link-list` well); heart (`.heart`, `.is-liked`, `.save-msg`); piece actions (`.piece-actions`, `.pill-link`: Repo and Implementation guide links).

## Adding a component

1. Use tokens only: no raw hex, pixel radii or z-index numbers. Add a token first if one is missing.
2. Put the rules in section 4, next to related components, with a one-line comment.
3. Pick a material. Containers on the field opt into glass with `glass-1`, `glass-2` or `glass-3` (or by adding the selector to the tier lists in section 5). Controls stay solid.
4. Give it `:hover`, `:focus-visible` and `[hidden]` states where they apply, using `--focus-ring`, and size controls with `--pill-h`.
5. Check it at 390px wide, with reduced motion and with reduced transparency. Glass elements are picked up by `glass.js` through its selector list.
6. If report pages use it, add its markup to the shared page partials used by the report generator so every page stays identical.
7. Bump `?v=` everywhere the assets are referenced.
