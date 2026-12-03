---
title: Bigger elements move slower, farther moves take longer
slug: heavy-things-move-slower
summary: A timing rule for UI motion: scale duration with an element's size and its travel distance so motion feels physically plausible.
pieces: W8
sources: https://x.com/emilkowalski/status/2108531407786242389
credit: Rule stated by @emilkowalski. The formula and code here are an independent illustration, not from the post.
requires: Any browser.
---

# Bigger elements move slower, farther moves take longer

## What it looks like

Small items (cursors, chips, icons) animate quickly. Large items (panels, sheets, hero images) animate more slowly because they feel heavier. Independently, the farther something travels, the longer it takes. The result feels coherent without being sluggish.

## When to use it

Any UI that animates elements of mixed size or mixed distance: drawers, shared-element transitions, onboarding sequences, layout reflows.

## The rule

1. Heavier (larger) element: longer duration.
2. Longer travel: longer duration.
3. Cap both so nothing becomes slow enough to feel broken.

## Prerequisites

None. A small helper in vanilla JS, usable with CSS transitions or the Web Animations API.

## Implementation

```js
// Returns a duration in ms. Tune the constants; clamp to a sane range.
function motionDuration({ distance, size }) {
  var BASE = 140;        // ms for a small element moving a short way
  var PER_PX = 0.18;     // ms added per px of travel
  var SIZE_WEIGHT = 0.05;// ms added per px of the element's longest side
  var MIN = 120, MAX = 600;
  var d = BASE + distance * PER_PX + size * SIZE_WEIGHT;
  return Math.max(MIN, Math.min(MAX, Math.round(d)));
}

function moveTo(el, x, y) {
  var r = el.getBoundingClientRect();
  var dx = x - r.left, dy = y - r.top;
  var duration = motionDuration({
    distance: Math.hypot(dx, dy),
    size: Math.max(r.width, r.height)
  });
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return el.animate(
    [{ transform: 'translate(0,0)' }, { transform: 'translate(' + dx + 'px,' + dy + 'px)' }],
    { duration: reduce ? 1 : duration, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }
  );
}
```

Example values from the defaults: a 24px chip moving 100px takes about 159ms; a 600px panel moving 100px takes about 188ms; the same panel moving 600px takes about 278ms.

## Parameters to tune

`BASE`, `PER_PX`, `SIZE_WEIGHT`, `MIN`, `MAX`. Start with the defaults and adjust until the largest and smallest elements in your UI feel consistent next to each other.

## Accessibility and reduced motion

The helper collapses the duration when `prefers-reduced-motion: reduce` is set. Do not rely on motion alone to communicate state changes.

## Performance notes

Animate `transform` and `opacity` only. Measure once per move; do not re-measure inside the animation.

## Source

- Post: https://x.com/emilkowalski/status/2108531407786242389
