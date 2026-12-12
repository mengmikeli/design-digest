---
title: Riso duotone card
slug: riso-duotone-card
summary: A poster card printed in two flat inks whose plates sit slightly out of register, like a risograph print; hover or focus slides the plates into line, and a small swatch picker swaps the ink pair.
pieces: D1213-W3
sources: https://x.com/ClodronStudio/status/2131826513007804871
credit: Riso Duotone Card by Clodron (@ClodronStudio), from Clodshow. No source code was linked; this guide is an independent reimplementation in HTML, CSS and a little JavaScript written from the video, not the original code.
requires: CSS mix-blend-mode, custom properties and transforms (all current browsers). No libraries.
---

# Riso duotone card

## What it looks like

A cream poster card, printed in two inks. One plate carries the headline, a solid disc, a wavy rule and a colour band; the other carries a thin frame, a dotted halftone disc, the body copy and a dark date block. At rest the second plate is shifted a few pixels and turned a fraction of a degree, so the colours overlap and leave slivers of paper the way a two-drum risograph print does. Hover or focus the card and the plates slide into register with a slight overshoot. Under the card, three swatches swap the ink pair (pink and purple, orange and teal, yellow and brown); the overlaps change colour with them because the plates multiply like real ink.

## When to use it

Event posters, zine shops, print studios, merch and editorial cards: anywhere the subject is print and a hover state can show it. It works best with flat shapes, bold type and one halftone area per plate.

## How it works

- Each ink is a layer (`.plate`) covering the card, drawn in `currentColor` so a single custom property (`--ink-a`, `--ink-b`) recolours the whole plate.
- Both plates use `mix-blend-mode: multiply` over the paper colour, so where they overlap the inks darken each other like overprinted ink.
- The second plate rests at `translate(var(--dx), var(--dy)) rotate(var(--rot))`. `:hover`, `:focus-visible` and an `.is-aligned` class (set while a finger is down on touch screens) reset it to `none`; a springy `cubic-bezier` gives the overshoot.
- The halftone disc is one `radial-gradient` dot tiled with `background-size`. A small SVG `feTurbulence` tile, multiplied on top, adds paper grain.
- The swatches are a `radiogroup`: click, arrow keys, or click/Enter on the card itself to cycle the ink pair.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Riso duotone card</title>
<style>
  :root { --paper: #f4efe4; --page: #f3f1ee; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--page);
         font-family: "Helvetica Neue", Arial, sans-serif; color: #222; }
  .riso { display: grid; gap: 14px; justify-items: center; }

  /* The card: two ink plates stacked on paper. */
  .card { --ink-a: #ff3d9a; --ink-b: #5b2a86; --dx: 7px; --dy: -5px; --rot: .8deg;
          position: relative; width: 300px; aspect-ratio: 3 / 4; background: var(--paper);
          border-radius: 4px; overflow: hidden; outline: none; cursor: pointer;
          box-shadow: 0 1px 2px rgb(0 0 0 / .08), 0 12px 30px rgb(0 0 0 / .10); }
  .card:focus-visible { box-shadow: 0 0 0 3px var(--page), 0 0 0 5px var(--ink-b); }
  .plate { position: absolute; inset: 0; mix-blend-mode: multiply;
           transition: transform .55s cubic-bezier(.2,.9,.25,1.15), color .35s, background-color .35s; }
  .plate-a { color: var(--ink-a); }
  .plate-b { color: var(--ink-b); transform: translate(var(--dx), var(--dy)) rotate(var(--rot)); }
  .card:hover .plate-b, .card:focus-visible .plate-b, .card.is-aligned .plate-b { transform: none; }
  .card:hover .plate-a, .card:focus-visible .plate-a { transform: none; }

  /* Grain: a tiny SVG noise tile multiplied over both plates. */
  .card::after { content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .35; mix-blend-mode: multiply;
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5  0 0 0 0 .45  0 0 0 0 .4  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"); }

  /* Plate A: headline, solid circle, wave rule, price band. */
  .title { position: absolute; left: 18px; top: 52px; margin: 0; font: 800 44px/0.9 "Helvetica Neue", Arial, sans-serif;
           letter-spacing: -.02em; text-transform: uppercase; }
  .sun { position: absolute; right: 26px; top: 40px; width: 96px; height: 96px; border-radius: 50%; background: currentColor; }
  .wave { position: absolute; left: 0; right: 0; top: 168px; width: 100%; height: 26px; }
  .band { position: absolute; left: 0; right: 0; bottom: 18px; height: 50px; background: currentColor; }

  /* Plate B: frame, halftone disc, body copy, date block, price. */
  .frame { position: absolute; inset: 12px 12px 18px; border: 1.5px solid currentColor; }
  .kicker { position: absolute; left: 22px; top: 22px; font: 700 8px/1 ui-monospace, Menlo, monospace; letter-spacing: .12em; }
  .dots { position: absolute; right: 50px; top: 74px; width: 92px; height: 92px; border-radius: 50%;
          background: radial-gradient(circle, currentColor 1.4px, transparent 1.7px) 0 0 / 7px 7px; }
  .body { position: absolute; left: 22px; right: 60px; top: 204px; margin: 0; font: 500 9.5px/1.35 "Helvetica Neue", Arial, sans-serif; }
  .when { position: absolute; left: 12px; bottom: 18px; width: 58%; height: 50px; background: currentColor; }
  .when span { position: absolute; left: 10px; top: 12px; color: var(--paper); font: 700 8.5px/1.4 ui-monospace, Menlo, monospace; }
  .price { position: absolute; right: 22px; bottom: 33px; font: 800 16px/1 "Helvetica Neue", Arial, sans-serif; }

  /* Ink pair picker. */
  .pairs { display: flex; gap: 8px; align-items: center; font: 600 9px/1 ui-monospace, Menlo, monospace; letter-spacing: .12em; color: #888; }
  .pairs button { width: 34px; height: 26px; border: 1px solid #ddd; border-radius: 7px; background: #fff; cursor: pointer; padding: 0;
                  display: grid; place-items: center; }
  .pairs button[aria-checked="true"] { border-color: #333; box-shadow: 0 0 0 1px #333; }
  .pairs button:focus-visible { outline: 2px solid #333; outline-offset: 2px; }
  .swatch { position: relative; width: 16px; height: 12px; }
  .swatch i { position: absolute; width: 11px; height: 11px; border-radius: 2px; mix-blend-mode: multiply; }
  .swatch i:first-child { left: 0; top: 1px; } .swatch i:last-child { left: 5px; top: 0; }

  @media (prefers-reduced-motion: reduce) { .plate { transition: color .2s, background-color .2s; } }
</style>
</head>
<body>
<div class="riso">
  <div class="card" id="card" tabindex="0" role="img"
       aria-label="Night Press Fair poster printed in two inks. Hover or focus to align the plates.">
    <div class="plate plate-a" aria-hidden="true">
      <div class="sun"></div>
      <h2 class="title">Night<br>Press<br>Fair</h2>
      <svg class="wave" viewBox="0 0 300 26" preserveAspectRatio="none"><path d="M0 18 C 50 4, 90 4, 150 14 S 250 26, 300 8" fill="none" stroke="currentColor" stroke-width="5"/></svg>
      <div class="band"></div>
    </div>
    <div class="plate plate-b" aria-hidden="true">
      <div class="frame"></div>
      <div class="kicker">RISO CLUB · VOL. 12</div>
      <div class="dots"></div>
      <p class="body">Forty small presses, a live two-drum printing lane and zines traded until midnight.</p>
      <div class="when"><span>FRI 14 NOV · 19:00<br>Hall 3</span></div>
      <div class="price">€8</div>
    </div>
  </div>
  <div class="pairs" role="radiogroup" aria-label="Ink pair">
    INK PAIR
    <button role="radio" aria-checked="true"  tabindex="0"  data-a="#ff3d9a" data-b="#5b2a86" aria-label="Fluorescent pink and purple"><span class="swatch"><i></i><i></i></span></button>
    <button role="radio" aria-checked="false" tabindex="-1" data-a="#ff6c2f" data-b="#00838a" aria-label="Orange and teal"><span class="swatch"><i></i><i></i></span></button>
    <button role="radio" aria-checked="false" tabindex="-1" data-a="#ffd23f" data-b="#7a4a2a" aria-label="Yellow and brown"><span class="swatch"><i></i><i></i></span></button>
  </div>
</div>
<script>
  const card = document.getElementById('card');
  const buttons = [...document.querySelectorAll('.pairs button')];
  buttons.forEach(b => { const [a, c] = b.querySelectorAll('i'); a.style.background = b.dataset.a; c.style.background = b.dataset.b; });

  function choose(i, focus) {
    buttons.forEach((b, j) => { b.setAttribute('aria-checked', j === i); b.tabIndex = j === i ? 0 : -1; });
    card.style.setProperty('--ink-a', buttons[i].dataset.a);
    card.style.setProperty('--ink-b', buttons[i].dataset.b);
    if (focus) buttons[i].focus();
  }
  buttons.forEach((b, i) => b.addEventListener('click', () => choose(i)));
  document.querySelector('.pairs').addEventListener('keydown', e => {
    const i = buttons.findIndex(b => b.getAttribute('aria-checked') === 'true');
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { choose((i + 1) % buttons.length, true); e.preventDefault(); }
    if (e.key === 'ArrowLeft'  || e.key === 'ArrowUp')   { choose((i + buttons.length - 1) % buttons.length, true); e.preventDefault(); }
  });
  // Click the card (or press Enter/Space on it) to cycle ink pairs; touch users get the aligned state while pressing.
  const cycle = () => choose((buttons.findIndex(b => b.getAttribute('aria-checked') === 'true') + 1) % buttons.length);
  card.addEventListener('click', cycle);
  card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { cycle(); e.preventDefault(); } });
  card.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') card.classList.add('is-aligned'); });
  addEventListener('pointerup', () => card.classList.remove('is-aligned'));
</script>
</body>
</html>
```

## Parameters to tune

- `--dx`, `--dy`, `--rot` on `.card`: how far out of register the plates rest. 3 to 8 px and under 1 degree reads as print; more looks broken.
- The transition curve on `.plate`: `cubic-bezier(.2,.9,.25,1.15)` overshoots a little; use `ease-out` for a calmer snap.
- Ink pairs: the `data-a` and `data-b` colours on each swatch button. Fluorescent pink, orange, yellow, teal, purple and brown are classic riso drum colours.
- Halftone size: the `7px 7px` tile and the `1.4px` dot radius in `.dots`.
- Grain: the `opacity` of `.card::after` and `baseFrequency` in the SVG noise.

## Accessibility and reduced motion

- The card is focusable with `tabindex="0"` and `role="img"` with a text label; focus aligns the plates just as hover does, and Enter or Space cycles the inks.
- The swatch picker is a labelled `radiogroup` with roving `tabindex`, arrow-key navigation and a visible focus ring.
- With `prefers-reduced-motion: reduce` the plates jump into register with no slide; only the colour change fades.
- Text stays real text inside the plates, but the poster is decorative, so the plates are `aria-hidden` and the card label describes it.

## Performance notes

- Only `transform` and `color` animate, so hover never triggers layout.
- Two blended layers and one noise tile are cheap; for a grid of many cards, drop the grain or render it once as a PNG.

## Source

- Original: https://x.com/ClodronStudio/status/2131826513007804871, Riso Duotone Card by Clodron (@ClodronStudio), from Clodshow.
- This guide is an independent reimplementation from the video. It does not use the original code, which was not published. Poster text here is placeholder copy modelled on the clip.
