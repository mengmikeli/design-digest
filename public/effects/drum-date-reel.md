---
title: A date picker of wheels that turn like a drum
slug: drum-date-reel
summary: A date picker of three reels (day, month, year) whose rows sit on a drum, narrowing and fading as they turn away, with one quiet band across all reels, flick glide, rubber-band ends and a spring settle.
pieces: D1209-W3
sources: https://x.com/bilalgursen777/status/2130289091795190146, https://github.com/bilalgursen/liquid-glass/blob/main/src/components/liquid-glass/glass-date-reel.tsx
repo: https://github.com/bilalgursen/liquid-glass
license: MIT (the original kit)
credit: Date Reel by Bilal Gürşen (@bilalgursen777), part of his open-source Liquid Glass kit for React; its motion was measured there on Arc UI's Date reel. This guide is an independent vanilla-JS reimplementation that reuses the kit's published geometry and motion constants (DATE_REEL), its rubber-band formula and its closed-form spring step. It is not the original code: the original is a React component built on UI SDK's Date Input, which supplies typing, forms and ARIA.
requires: Any current browser. CSS transforms and requestAnimationFrame; no libraries.
---

# A date picker of wheels that turn like a drum

## What it looks like

Three reels side by side: day, month, year. The rows of each reel sit on the face of a drum. The row under the band is full size and white; rows above and below curve away, getting shorter and fainter until they disappear over the top and bottom of the drum. Drag a reel and it follows your finger, flick it and it glides on and lands exactly on an entry, drag the year past its first or last entry and it stretches and springs back. One flat band runs across all three reels, and a sharp white copy of the rows shows through it.

## When to use it

Date and time entry where a picker is touched more than typed: booking, scheduling, reminders, onboarding birthdays. It suits touch screens and small cards. For entry that is mostly typed, a plain date field is faster; the original keeps a real Date Input under the reels for exactly that reason.

## How it works

- **Drum.** Each row `i` at a fractional position `pos` turns the drum by `theta = (i - pos) * 20°`. With radius `R = 3.36 rows` and the eye `D = 4R` away, the row moves to `y = R sin(theta)` and is scaled by `p = D / (D + R(1 - cos theta))` across and `p * cos theta` down. Its opacity is `cos(theta)^1.5`. Past 90° a row is hidden, so only 5 rows a side are drawn, recycled as the reel turns.
- **Band and lens.** The band is a flat fill. A second set of rows, clipped to the band's height, is drawn in white at full opacity, so the entry in the band reads sharp.
- **Drag.** 42 px of pointer travel moves one row. Past either end of a non-cyclic reel the position goes through `rubberBand(d, 3, 0.5) = sign(d) * 3 * (1 - 1 / (|d| * 0.5 / 3 + 1))`.
- **Flick.** On release the glide follows `v * e^(-3t)`, so its total travel is `v / 3` rows; the reel lands on the entry nearest to where the glide would end.
- **Settle.** The reel springs to that entry on a spring of ω 17.5, ζ 1.04 (slightly overdamped, so no wobble), stepped in closed form each frame. The mouse wheel uses a stiffer spring (ω 52.5, ζ 1.18).
- **Tap.** A tap above or below the band turns that row in: the tap height is mapped back through `asin` to a row offset.
- Month and day go round (cyclic); the year ends. A shorter month pulls the day back to its last entry.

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
<title>Drum date reel</title>
<style>
  :root { color-scheme: dark; --row: 36px; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center;
    background: #0b0b0c; color: #f5f5f7;
    font: 500 18px/1.2 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  }
  .wrap { display: grid; gap: 18px; justify-items: center; }
  .picker {
    position: relative; display: flex; gap: 4px; padding: 0 10px;
    border-radius: 18px; background: #151517;
    box-shadow: 0 0 0 1px #ffffff12, 0 30px 60px -20px #000c;
  }
  /* the band: one quiet fill across every reel */
  .band {
    position: absolute; left: 6px; right: 6px; top: 50%; height: var(--row);
    margin-top: calc(var(--row) / -2); border-radius: 10px; background: #ffffff14;
    pointer-events: none;
  }
  .reel {
    position: relative; overflow: hidden; cursor: grab; touch-action: none;
    font-variant-numeric: tabular-nums; outline: none; border-radius: 10px;
    -webkit-user-select: none; user-select: none;
  }
  .reel:focus-visible { box-shadow: 0 0 0 2px #3291ff; }
  .reel.dragging { cursor: grabbing; }
  .reel .row {
    position: absolute; left: 0; right: 0; top: 50%;
    height: var(--row); margin-top: calc(var(--row) / -2); line-height: var(--row);
    text-align: center; color: #8e8e93; will-change: transform, opacity;
  }
  /* a sharp copy of the rows, clipped to the band, shows what the band holds */
  .reel .lens {
    position: absolute; left: 0; right: 0; top: 50%; height: var(--row);
    margin-top: calc(var(--row) / -2); overflow: hidden; pointer-events: none;
  }
  .reel .lens .row { color: #fff; top: 50%; }
  .out { color: #8e8e93; font-size: 14px; min-height: 1.2em; }
</style>
</head>
<body>
<div class="wrap">
  <div class="picker" id="picker" role="group" aria-label="Date">
    <div class="band"></div>
  </div>
  <div class="out" id="out" aria-live="polite"></div>
</div>
<script>
// Geometry and motion constants from Bilal Gürşen's open-source Date Reel
// (github.com/bilalgursen/liquid-glass, MIT), measured there on Arc UI's Date reel.
const R_ = {
  row: 36, angle: 20 * Math.PI / 180, radius: 3.36, depth: 4, fade: 1.5,
  drag: 42, friction: 3,
  spring: { omega: 17.5, zeta: 1.04 },
  stretch: { limit: 3, resistance: 0.5 },
  wheelStep: 100, wheelSpring: { omega: 52.5, zeta: 1.18 },
};
const SIDE = 5, NODES = SIDE * 2 + 1;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const mod = (a, n) => ((a % n) + n) % n;
function rubberBand(offset, limit, resistance) {
  return Math.sign(offset) * limit * (1 - 1 / ((Math.abs(offset) * resistance) / limit + 1));
}
// critically/over-damped spring step, closed form (same approach as the kit's stepSpring)
function stepSpring(s, target, { omega, zeta }, dt) {
  const d = s.x - target;
  if (zeta > 0.9995) {
    const b = s.v + omega * d, e = Math.exp(-omega * dt);
    s.x = target + (d + b * dt) * e;
    s.v = (s.v - omega * b * dt) * e;
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const b = (s.v + zeta * omega * d) / wd, e = Math.exp(-zeta * omega * dt);
    const c = Math.cos(wd * dt), sn = Math.sin(wd * dt), x = (d * c + b * sn) * e;
    s.x = target + x; s.v = e * wd * (b * c - d * sn) - zeta * omega * x;
  }
  if (Math.abs(s.x - target) < 5e-4 && Math.abs(s.v) < 0.005) { s.x = target; s.v = 0; return false; }
  return true;
}

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString(undefined, { month: 'short' }));
const now = new Date();
const Y0 = now.getFullYear() - 100, Y1 = now.getFullYear() + 20;
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

class Reel {
  constructor(name, spec, start, width) {
    this.name = name; this.spec = spec;          // spec: { count(), label(i), cyclic }
    this.s = { x: start, v: 0 }; this.target = start; this.pace = R_.spring;
    this.el = document.createElement('div');
    this.el.className = 'reel'; this.el.tabIndex = 0;
    this.el.setAttribute('role', 'spinbutton'); this.el.setAttribute('aria-label', name);
    this.el.style.width = width + 'px';
    this.el.style.height = 2 * R_.radius * R_.row + 'px';
    this.drum = []; this.lensRows = [];
    const lens = document.createElement('div'); lens.className = 'lens';
    for (let k = 0; k < NODES; k++) {
      const a = document.createElement('div'); a.className = 'row'; a.setAttribute('aria-hidden', 'true');
      const b = a.cloneNode(); this.el.append(a); lens.append(b); this.drum.push(a); this.lensRows.push(b);
    }
    this.el.append(lens);
    this.bind(); this.draw(); this.announce();
  }
  get count() { return this.spec.count(); }
  index() { return mod(Math.round(this.s.x), this.count); }
  // nearest entry; non-cyclic reels clamp to their ends
  land(pos) { const r = Math.round(pos); return this.spec.cyclic ? r : Math.max(0, Math.min(this.count - 1, r)); }
  draw() {
    const R = R_.radius * R_.row, D = R_.depth * R, pos = this.s.x, base = Math.round(pos);
    // the lens copy sits inside a band-high clip, so shift it back to the drum centre
    for (let k = -SIDE; k <= SIDE; k++) {
      const i = base + k, slot = mod(i, NODES), theta = (i - pos) * R_.angle;
      const inside = this.spec.cyclic || (i >= 0 && i < this.count);
      const visible = Math.abs(theta) < Math.PI / 2 - 1e-3;
      const cos = Math.cos(theta), p = D / (D + R * (1 - cos));
      const t = visible ? `translate3d(0, ${(R * Math.sin(theta)).toFixed(2)}px, 0) scale(${p.toFixed(4)}, ${(p * cos).toFixed(4)})` : 'scale(0)';
      const text = inside ? this.spec.label(mod(i, this.count)) : '';
      for (const [node, isLens] of [[this.drum[slot], false], [this.lensRows[slot], true]]) {
        if (node.textContent !== text) node.textContent = text;
        node.style.transform = t;
        node.style.opacity = visible ? (isLens ? 1 : Math.pow(cos, R_.fade).toFixed(3)) : 0;
      }
    }
  }
  announce() {
    const i = this.index();
    this.el.setAttribute('aria-valuenow', i);
    this.el.setAttribute('aria-valuetext', this.spec.label(i));
  }
  settle(to, pace = R_.spring) {
    this.target = to; this.pace = pace;
    { const i = mod(Math.round(to), this.count); this.el.setAttribute('aria-valuenow', i); this.el.setAttribute('aria-valuetext', this.spec.label(i)); }
    if (reduce.matches) { this.s.x = to; this.s.v = 0; this.draw(); this.done(); return; }
    loop.add(this);
  }
  tick(dt) {
    const moving = stepSpring(this.s, this.target, this.pace, dt);
    this.draw();
    if (!moving) { this.done(); return false; }
    return true;
  }
  done() {
    if (this.spec.cyclic) { const n = this.count; const w = mod(this.s.x, n); this.target = w; this.s.x = w; }
    this.announce(); onChange();
  }
  bind() {
    let startY = 0, startPos = 0, lastY = 0, lastT = 0, vel = 0, dragging = false;
    this.el.addEventListener('pointerdown', e => {
      dragging = true; this.el.setPointerCapture(e.pointerId); this.el.classList.add('dragging');
      loop.delete(this); startY = lastY = e.clientY; startPos = this.s.x; lastT = e.timeStamp; vel = 0;
    });
    this.el.addEventListener('pointermove', e => {
      if (!dragging) return;
      const raw = startPos - (e.clientY - startY) / R_.drag, last = this.count - 1;
      const { limit, resistance } = R_.stretch;
      this.s.x = this.spec.cyclic ? raw : raw < 0 ? -rubberBand(-raw, limit, resistance)
        : raw > last ? last + rubberBand(raw - last, limit, resistance) : raw;
      const dt = (e.timeStamp - lastT) / 1000;
      if (dt > 0) vel = 0.8 * (-(e.clientY - lastY) / R_.drag / dt) + 0.2 * vel;
      lastY = e.clientY; lastT = e.timeStamp; this.draw();
    });
    const up = e => {
      if (!dragging) return; dragging = false; this.el.classList.remove('dragging');
      if (Math.abs(e.clientY - startY) < 4) {
        // a tap above or below the band turns that entry in
        const r = this.el.getBoundingClientRect(), y = (e.clientY - (r.top + r.height / 2)) / (R_.radius * R_.row);
        const rows = Math.asin(Math.max(-1, Math.min(1, y))) / R_.angle;
        this.settle(this.land(this.s.x + rows)); return;
      }
      // a flick glides on with v·e^(−friction·t): total travel v / friction, landing on an entry
      this.s.v = vel; this.settle(this.land(this.s.x + vel / R_.friction));
    };
    this.el.addEventListener('pointerup', up);
    this.el.addEventListener('pointercancel', up);
    // trackpads send many small deltas: add them up and turn one entry per ~100 px
    let wheelAcc = 0;
    this.el.addEventListener('wheel', e => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * R_.row : e.deltaMode === 2 ? e.deltaY * this.el.clientHeight : e.deltaY;
      if (Math.sign(dy) !== Math.sign(wheelAcc)) wheelAcc = 0;
      wheelAcc += dy;
      const steps = Math.trunc(wheelAcc / R_.wheelStep);
      if (!steps) return;
      wheelAcc -= steps * R_.wheelStep;
      this.settle(this.land(this.target + steps), R_.wheelSpring);
    }, { passive: false });
    this.el.addEventListener('keydown', e => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key];
      if (step) { e.preventDefault(); this.settle(this.land(Math.round(this.target) + step)); }
      if (e.key === 'Home' && !this.spec.cyclic) { e.preventDefault(); this.settle(0); }
      if (e.key === 'End' && !this.spec.cyclic) { e.preventDefault(); this.settle(this.count - 1); }
    });
  }
}

const loop = new Set();
let lastFrame = 0;
(function frame(t) {
  const dt = Math.min(0.05, (t - (lastFrame || t)) / 1000); lastFrame = t;
  for (const r of [...loop]) if (!r.tick(dt)) loop.delete(r);
  requestAnimationFrame(frame);
})(0);

const picker = document.getElementById('picker'), out = document.getElementById('out');
const month = new Reel('Month', { cyclic: true, count: () => 12, label: i => MONTHS[i] }, now.getMonth(), 72);
const year = new Reel('Year', { cyclic: false, count: () => Y1 - Y0 + 1, label: i => String(Y0 + i) }, now.getFullYear() - Y0, 76);
const day = new Reel('Day', { cyclic: true, count: () => daysIn(Y0 + year.index(), month.index()), label: i => String(i + 1) }, now.getDate() - 1, 52);
[day, month, year].forEach(r => picker.append(r.el));

function onChange() {
  // a shorter month pulls the day back to its last entry (raw position, before wrapping)
  const n = day.count, raw = Math.round(day.target);
  if (!loop.has(day) && raw >= n) { day.s.x = n - 1; day.target = n - 1; day.s.v = 0; }
  day.draw(); day.announce();
  const d = new Date(Y0 + year.index(), month.index(), day.index() + 1);
  out.textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
onChange();
</script>
</body>
</html>
```

## Parameters to tune

- `row` (36 px) and the CSS `--row` together set the row height.
- `angle` (20°) and `radius` (3.36 rows) set how curved the drum looks; together they decide how many rows show.
- `depth` (4 radii) sets the perspective: lower narrows the turned rows more.
- `fade` (1.5) sets how fast rows fade as they turn away.
- `drag` (42 px a row) sets how heavy the drag feels.
- `friction` (3) sets how far a flick glides.
- `spring` (ω 17.5, ζ 1.04): raise ω for a snappier land; keep ζ at or above 1 for no overshoot.
- `stretch` (limit 3 rows, resistance 0.5) sets the rubber band at the year's ends.
- `wheelStep` (100 px) is how much wheel or trackpad scroll turns one entry; small trackpad deltas add up until they reach it.
- The year range (100 years back, 20 ahead) follows the original's defaults.

## Accessibility and reduced motion

- Each reel is focusable and has `role="spinbutton"` with `aria-valuenow` and `aria-valuetext`; Arrow Up/Down step one entry, Page Up/Down five, Home/End jump to the year's ends. The selected date is read out through a polite live region.
- This demo does not provide typed entry. In production, follow the original and put a real date input (or a set of spinbutton inputs) under the reels so typing, forms and validation work.
- With `prefers-reduced-motion: reduce`, reels jump straight to their entry instead of springing; dragging still follows the pointer.

## Performance notes

- Only 11 rows per reel exist; each frame writes a transform and an opacity per row, which stays on the compositor.
- The frame loop steps only reels that are moving; the `requestAnimationFrame` callback itself keeps running, so in a larger app start and stop it with the set of moving reels.
- Text is only rewritten when a recycled row shows a new entry.

## Source

- Original component: `GlassDateReel` in [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass) (`src/components/liquid-glass/glass-date-reel.tsx`, `engine.ts`), MIT, by Bilal Gürşen. Docs and live demo: https://liquidglass.onemorethink.dev/docs/date-reel
- Post: https://x.com/bilalgursen777/status/2130289091795190146
- This guide is an independent reimplementation using the original's published constants and formulas; it does not copy its React code.
