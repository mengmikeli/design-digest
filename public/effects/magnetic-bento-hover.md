---
title: Magnetic bento hover with CSS anchor positioning
slug: magnetic-bento-hover
summary: One indicator element glides between grid cells as you hover them, positioned by CSS anchor positioning with no JavaScript.
pieces: W1
sources: https://x.com/jh3yy/status/2105823926978814273
credit: Idea and core rule by @jh3yy. This guide is an independent reimplementation of the rule shown in the post.
requires: Chromium-based browsers with CSS anchor positioning (Chrome/Edge 125+). Other browsers show the plain grid.
---

# Magnetic bento hover with CSS anchor positioning

## What it looks like

A bento grid of cards. A single highlight "indicator" sits behind the cards. When the pointer enters a card, the indicator slides and resizes to that card's box (it "magnetizes" to it) instead of each card lighting up on its own. Moving between cards makes the indicator travel smoothly.

## When to use it

Navigation grids, feature bentos, settings lists, anything where a shared moving highlight reads better than per-item hover states. Skip it for touch-only UIs (there is no hover) and where the grid reflows often.

## How it works

1. The hovered card gets `anchor-name: --a`. Only one card is hovered at a time, so the name is unique.
2. The indicator has `position-anchor: --a` and `inset: anchor(inside)`, which pins all four of its edges to the anchor's box.
3. A `transition` on `inset` animates the move from the previous anchor to the next.

## Prerequisites

None. Vanilla HTML and CSS. No dependencies, no JavaScript.

## Implementation

Save as `index.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Magnetic bento hover</title>
<style>
  :root {
    --dur: 0.35s;
    --ease: cubic-bezier(0.22, 1, 0.36, 1);
    --gap: 12px;
  }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0a0a0a; color: #fff; font: 15px/1.4 system-ui, sans-serif; }
  .bento {
    position: relative;               /* containing block for the indicator */
    display: grid;
    grid-template-columns: repeat(3, 160px);
    gap: var(--gap);
  }
  .bento article {
    position: relative; z-index: 1;   /* above the indicator */
    min-height: 96px; padding: 16px;
    border: 1px solid rgb(255 255 255 / 0.1);
    border-radius: 16px;
  }
  .bento article:nth-of-type(1) { grid-column: span 2; }
  .indicator {
    position: absolute;
    z-index: 0;
    position-anchor: --a;
    inset: anchor(inside);
    border-radius: 16px;
    background: rgb(255 255 255 / 0.12);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.25);
    opacity: 0;
    transition: inset var(--dur) var(--ease), opacity 0.2s;
    pointer-events: none;
  }
  .bento article:hover { anchor-name: --a; }
  .bento:has(article:hover) .indicator { opacity: 1; }

  @media (prefers-reduced-motion: reduce) {
    .indicator { transition: opacity 0.2s; }   /* jump instead of glide */
  }
  @supports not (anchor-name: --a) {
    .indicator { display: none; }
    .bento article:hover { background: rgb(255 255 255 / 0.08); }
  }
</style>
</head>
<body>
  <div class="bento">
    <article>One</article>
    <article>Two</article>
    <article>Three</article>
    <article>Four</article>
    <article>Five</article>
    <span class="indicator" aria-hidden="true"></span>
  </div>
</body>
</html>
```

Note: the anchor is the hovered card's own box. If your cards are wrapped in extra elements, set `anchor-name` on the element whose box you want the indicator to match. The indicator is absolutely positioned, so it does not take a grid cell.

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| `--dur` | `0.35s` | Travel time. Shorter feels snappier. |
| `--ease` | `cubic-bezier(0.22, 1, 0.36, 1)` | Ease-out; try a spring via `linear()` for overshoot. |
| indicator `background` / ring | `rgb(255 255 255 / 0.12)` | Strength of the highlight. |
| `border-radius` | `16px` | Match the card radius so the highlight hugs the card. |

## Accessibility and reduced motion

- Hover is a visual aid only. Give each card a visible `:focus-visible` state (also set `anchor-name` on `article:focus-within` so keyboard focus moves the indicator).
- Under `prefers-reduced-motion: reduce` the example removes the inset transition so the indicator jumps.
- The indicator is decorative: `aria-hidden="true"` and `pointer-events: none`.

## Performance notes

Animating `inset` triggers layout for one absolutely positioned element, which is cheap. Do not apply this to hundreds of items. Keep one indicator per grid.

## Fallbacks

Without anchor positioning support, the `@supports not` branch hides the indicator and tints the hovered card instead.

## Source

- Post with the rule and video: https://x.com/jh3yy/status/2105823926978814273
