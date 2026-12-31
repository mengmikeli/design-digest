---
title: Layered shadows
slug: layered-shadows
summary: Replace one large box-shadow with three stacked layers (contact, mid, ambient) whose opacity drops as offset and blur grow, for a crisp edge and a soft lift.
pieces: D0101-I2
sources: https://x.com/karansuthardev/status/2138636310806139036
credit: Values and idea from @karansuthardev on X. No source code was linked; this guide is an independent reimplementation in HTML and CSS written from the post and its video.
requires: CSS box-shadow with multiple values and custom properties. No libraries.
---

# Layered shadows

## What it looks like

Two white cards on a light grey page. The left one carries a single `0 12px 24px` shadow: a soft grey halo with no defined edge. The right one stacks three shadows: a 1px contact shadow that draws a crisp edge where the card meets the page, a 4px mid shadow that gives lift, and a 12px ambient spread. The layered card reads as sitting on the surface rather than floating in fog. On hover or keyboard focus it rises 2px and its mid and ambient layers grow.

## When to use it

Cards, popovers, menus, dialogs and buttons: any raised surface on a light background. Define two or three elevation levels as tokens and reuse them.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html` and open it in a current browser.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Layered shadows</title>
<style>
  * { box-sizing: border-box; }
  :root {
    /* One large shadow: a blurry halo with no edge. */
    --shadow-single: 0 12px 24px rgb(0 0 0 / 0.12);
    /* Three layers: as offset and blur grow, opacity drops. */
    --shadow-layered:
      0 1px 2px rgb(0 0 0 / 0.08),   /* contact: crisp edge */
      0 4px 8px rgb(0 0 0 / 0.06),   /* mid: lift */
      0 12px 24px rgb(0 0 0 / 0.05); /* ambient: soft spread */
    --shadow-layered-hover:
      0 1px 2px rgb(0 0 0 / 0.08),
      0 8px 16px rgb(0 0 0 / 0.07),
      0 24px 48px rgb(0 0 0 / 0.06);
  }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
         background: #f3f3f1; color: #1b1b1b; font: 14px/1.4 system-ui, sans-serif; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 32px; width: min(640px, 100%); }
  figure { margin: 0; }
  figcaption { font-size: 12px; color: #777; margin-bottom: 10px; }
  .card { background: #fff; border-radius: 12px; padding: 20px; min-height: 120px;
          transition: box-shadow 200ms ease, transform 200ms ease; }
  .card code { font: 12px/1.6 ui-monospace, monospace; color: #555; white-space: pre; }
  .single { box-shadow: var(--shadow-single); }
  .layered { box-shadow: var(--shadow-layered); }
  .layered:hover, .layered:focus-visible { box-shadow: var(--shadow-layered-hover); transform: translateY(-2px); }
  .card:focus-visible { outline: 2px solid #3b6cf6; outline-offset: 3px; }
  @media (prefers-reduced-motion: reduce) { .card { transition: none; } .layered:hover, .layered:focus-visible { transform: none; } }
</style>
</head>
<body>
<div class="grid">
  <figure><figcaption>Single shadow</figcaption>
    <div class="card single" id="single" tabindex="0"><code>0 12px 24px / 0.12</code></div></figure>
  <figure><figcaption>Layered shadow</figcaption>
    <div class="card layered" id="layered" tabindex="0"><code>0 1px 2px   / 0.08  contact
0 4px 8px   / 0.06  mid
0 12px 24px / 0.05  ambient</code></div></figure>
</div>
</body>
</html>
```

## Parameters to tune

- Keep the rule: as offset and blur grow, opacity drops. Contact around 0.08, mid around 0.06, ambient around 0.05 on white.
- For higher elevation, double the mid and ambient offsets and blurs but keep the contact layer the same.
- On dark backgrounds shadows barely show; pair a lighter surface colour or a 1px inner highlight with a stronger contact layer.
- Tint the shadow colour toward the background hue (for example a blue-grey) for warmer or cooler pages.

## Accessibility and reduced motion

- Shadows are decoration; do not rely on them alone to show that something is interactive or focused. The demo uses a visible focus outline.
- The hover lift is a transform; it is removed under `prefers-reduced-motion: reduce`, leaving only the shadow change.

## Performance notes

Animating `box-shadow` repaints. For many cards animating at once, put the hover shadow on a pseudo-element and fade its `opacity` instead, which the compositor can handle.

## Source

- Post and video: https://x.com/karansuthardev/status/2138636310806139036
- This guide is an independent reimplementation, tested in a headless Chrome: the computed shadow has three layers and keyboard focus lifts the card 2px.
