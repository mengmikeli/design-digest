---
title: Fabric Kit’s zipper: pull the tab and the cloth parts
slug: fabric-zipper-reveal
summary: A zipped cloth panel over hidden content. Drag the pull down and the teeth part one by one with a tick each, the flaps peel back into a V, and past halfway the pull runs to the bottom by itself; there the halves part with a clack and slide away.
pieces: D1208-W1
sources: https://x.com/AdityaSur11/status/2129855938245099608, https://fabrickit.org/docs/zipper, https://github.com/inkspireadi/fabric-kit
repo: https://github.com/inkspireadi/fabric-kit
license: MIT (Fabric Kit)
credit: Zipper by Adi (@AdityaSur11), part of Fabric Kit. This guide is a simplified, independent Canvas 2D reimplementation that follows the structure of the repo's zipper-engine.js (the part curve, the release rule, the keyboard map and the synthesized tick and clack). The original uses a WebGL cloth simulation for the flaps; this version draws them as flat shaded shapes. For the real component, install it from Fabric Kit.
requires: Canvas 2D (with roundRect), Pointer Events, Web Audio for the optional sound. No libraries.
---

# Fabric Kit’s zipper: pull the tab and the cloth parts

## What it looks like

A dark card covered by two flaps of cloth zipped shut down the middle. Grab the metal pull and drag down: the slider follows your finger along the seam, the teeth above it part one by one with a tiny tick each, and the parted edges open into a V that shows what is underneath. The pull swings on its hinge, pointing at your finger, and lifts a little while held. Let go past halfway (or flick it) and it runs to the bottom by itself; let go earlier and it zips back up. At the bottom the halves part with a clack and slide away, and the content (here a discount code) becomes usable. “Zip it back up” brings the flaps back and runs the slider to the top.

## When to use it

Reveals that should feel earned: a reward or discount code, a spoiler, a gift, an “inside pocket” on a product page. It is a toy, so use one per view, and never hide something the user needs to get their work done.

## Use the original

Fabric Kit ships the real component (cloth simulation, sound, haptics) through the shadcn CLI. From the repo README and the zipper docs entry:

```bash
npx shadcn@latest add https://fabrickit.org/r/theme.json
npx shadcn@latest add https://fabrickit.org/r/zipper.json
```

```tsx
"use client";
import * as React from "react";
import { Zipper } from "@/components/fabricui/zipper";

export function Pocket() {
  const [open, setOpen] = React.useState(false);
  return (
    <Zipper open={open} onOpenChange={setOpen} className="w-80">
      <div className="grid h-96 place-items-center"><p>20% off: ZIPPED-20</p></div>
    </Zipper>
  );
}
```

Props listed in the docs entry: `open`, `defaultOpen`, `onOpenChange`, `sound` (default true), `haptics` (default true), `label` (default "Unzip"), `children`, and a `ref` with `open()` and `close()`. It needs React 19.

The rest of this guide is a framework-free version of the same behaviour.

## How it works

- State: `s` is the slider position from 0 (top) to 1 (bottom); `vs` its speed per second. While dragging, `s` tracks the pointer 1:1 along the seam at the offset where it was grabbed.
- Part curve (same shape as the repo): an edge `o` px above the slider sits `3 + wide * (1 - exp(-o / 95))` px from the seam, with `wide = min(cx * 0.34, 64)`, and lifts `15 * (1 - exp(-o / 60))`. Below the slider the edges meet. Each flap is a polygon from its outer edge to that curve; the lift drives the fold shading along the curled edge.
- Teeth alternate sides every `PITCH` px and ride the edge. Each frame counts how many tooth positions the slider crossed and plays that many ticks, spread over the frame, so a fast pull becomes a buzz.
- Release rule (from the repo): `ahead = s + vs * 0.22`; if `ahead > 0.5`, or `vs > 1.1` with `s > 0.12`, it runs to the bottom, otherwise back to the top.
- At the bottom the state goes `closed → revealing → open`: the flaps slide out over 0.95 s, the content scales from 0.965 to 1 and stops being `inert`. Closing reverses it, then zips the slider up.
- The pull is a damped pendulum whose target angle points at the finger while held, nudged by the slider's acceleration so it swings when you start or stop.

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
<title>Zipper reveal</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; gap: 14px; background: #0b0b0b; font: 14px/1.4 system-ui, sans-serif; color: #eee; }
  .stack { display: flex; flex-direction: column; align-items: center; gap: 14px; }
  .zip { position: relative; width: 320px; height: 380px; border-radius: 22px; overflow: hidden; background: #1b1b1b;
         box-shadow: 0 0 0 1px rgb(255 255 255 / .06), 0 20px 40px rgb(0 0 0 / .5); isolation: isolate;
         --cloth: 44 43 42; --tooth: #d6d6d6; --tooth-lo: #7a7a7a; --tape: rgb(0 0 0 / .3); --stitch: rgb(255 255 255 / .18);
         --metal-hi: #f4f4f4; --metal-lo: #8c8c8c; --metal-edge: rgb(0 0 0 / .5); }
  .zip__content { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 0 28px;
                  transform: scale(calc(.965 + .035 * var(--zip-open, 0))); }
  .zip__content .dim { color: #8a8a8a; font-size: 12.5px; margin: 0; }
  .zip__content .big { font-size: 48px; font-weight: 500; letter-spacing: -.045em; margin: 10px 0 0; line-height: 1; }
  .zip__content .code { margin-top: 26px; display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 232px; height: 44px; box-sizing: border-box;
                        padding: 0 8px 0 16px; border: 1px dashed #444; border-radius: 12px; font-family: ui-monospace, monospace; letter-spacing: .06em; }
  button { font: inherit; color: inherit; }
  .soft { background: #2a2a2a; border: 0; border-radius: 9px; padding: 6px 10px; cursor: pointer; }
  .ghost { position: absolute; bottom: 20px; background: none; border: 0; color: #aaa; cursor: pointer; padding: 6px 10px; border-radius: 9px; }
  .zip__canvas { position: absolute; left: 0; top: 0; pointer-events: none; }
  .zip__pull { position: absolute; left: 0; top: 0; width: 48px; height: 60px; padding: 0; border: 0; border-radius: 14px; background: transparent;
               cursor: grab; touch-action: none; -webkit-tap-highlight-color: transparent; z-index: 3; }
  .zip[data-dragging], .zip[data-dragging] .zip__pull { cursor: grabbing; }
  .zip__pull:focus-visible { outline: 2px solid #7ab8ff; outline-offset: -6px; }
  .zip[data-open] .zip__pull, .zip[data-open] .zip__canvas { visibility: hidden; }
  .hint { color: #8a8a8a; font-size: 12.5px; margin: 0; transition: opacity .2s; }
  .zip[data-open] + .hint { opacity: 0; }
</style>
</head>
<body>
<div class="stack">
  <div class="zip" id="zip">
    <div class="zip__content" inert>
      <p class="dim">You found the inside pocket</p>
      <p class="big">20% off</p>
      <div class="code"><span>ZIPPED-20</span><button class="soft" id="copy" type="button">Copy</button></div>
      <button class="ghost" id="rezip" type="button">Zip it back up</button>
    </div>
    <canvas class="zip__canvas" aria-hidden="true"></canvas>
    <button class="zip__pull" type="button" role="slider" aria-label="Unzip the pocket" aria-orientation="vertical"
            aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></button>
  </div>
  <p class="hint">Pull the tab down</p>
</div>
<script>
(() => {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const PAD = 12, END = 22, PITCH = 3.4, TAB = 34, HINGE = 2;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // Sound: noise bursts through a band-pass, one per tooth; a low knock + click at the end.
  const audio = {
    ctx: null, last: 0,
    ready() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      const c = this.ctx = new AC(); this.out = c.createGain(); this.out.gain.value = .9; this.out.connect(c.destination);
      const n = Math.round(c.sampleRate * .05); this.noise = c.createBuffer(1, n, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return true;
    },
    wake() { if (this.ready() && this.ctx.state === 'suspended') this.ctx.resume(); },
    burst(t, f, q, gain, len) {
      const c = this.ctx, s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; s.playbackRate.value = .8 + Math.random() * .4;
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .0015); g.gain.exponentialRampToValueAtTime(.0005, t + len);
      s.connect(bp).connect(g).connect(this.out); s.start(t, Math.random() * .02); s.stop(t + len + .01);
    },
    ticks(n, span, speed) {
      if (!n || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime, fast = clamp(speed / 1600, 0, 1), m = Math.min(n, 12);
      for (let i = 0; i < m; i++) {
        const t = Math.max(now, this.last + .004, now + span * i / m); this.last = t;
        this.burst(t, 2600 + Math.random() * 1400 + fast * 900, 5, .09 - fast * .035, .014 + Math.random() * .006);
      }
    },
    clack() {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const c = this.ctx, t = c.currentTime + .002, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(70, t + .09);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.32, t + .003); g.gain.exponentialRampToValueAtTime(.0005, t + .12);
      o.connect(g).connect(this.out); o.start(t); o.stop(t + .14);
      this.burst(t, 1900, 3, .22, .03); this.burst(t + .012, 3800, 6, .08, .02);
    }
  };

  const root = document.getElementById('zip');
  const content = root.querySelector('.zip__content');
  const cv = root.querySelector('canvas'), g = cv.getContext('2d');
  const pull = root.querySelector('.zip__pull');
  let W, H, cx, y0, y1, dpr, col;
  const st = { state: 'closed', s: 0, vs: 0, anim: null, drag: null, th: 0, om: 0, lift: 0, out: 0, outT: 0, teeth: 0, raf: 0, last: 0 };

  function measure() {
    const r = root.getBoundingClientRect(); W = r.width; H = r.height; cx = W / 2; y0 = END; y1 = H - END;
    dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const cs = getComputedStyle(root), v = n => cs.getPropertyValue(n).trim();
    col = { cloth: v('--cloth').split(/\s+/).map(Number), tooth: v('--tooth'), toothLo: v('--tooth-lo'), tape: v('--tape'),
            stitch: v('--stitch'), hi: v('--metal-hi'), lo: v('--metal-lo'), edge: v('--metal-edge') };
  }
  const sy = () => lerp(y0, y1, st.s);
  // how far an edge is pulled apart o px above the slider, and how much it lifts (0-15)
  function part(o) {
    if (o <= 0) return [0, 0];
    const wide = Math.min(cx * .34, 64);
    return [3 + wide * (1 - Math.exp(-o / 95)), 15 * (1 - Math.exp(-o / 60))];
  }

  // ---------- input
  const local = e => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  pull.addEventListener('pointerdown', e => {
    if (st.state !== 'closed' || e.button > 0) return;
    e.preventDefault(); pull.focus({ preventScroll: true, focusVisible: false }); audio.wake();
    const [x, y] = local(e);
    st.drag = { id: e.pointerId, off: y - (sy() + HINGE), x, y }; st.anim = null;
    root.setPointerCapture?.(e.pointerId); root.setAttribute('data-dragging', ''); wake();
  });
  root.addEventListener('pointermove', e => { const d = st.drag; if (d && e.pointerId === d.id) [d.x, d.y] = local(e); });
  const up = e => {
    const d = st.drag; if (!d || (e.pointerId !== undefined && e.pointerId !== d.id)) return;
    st.drag = null; root.removeAttribute('data-dragging');
    if (st.state !== 'closed') return;
    // past halfway (or flicked) it runs on to the bottom, otherwise it zips back up
    const ahead = st.s + st.vs * .22;
    st.anim = (ahead > .5 || (st.vs > 1.1 && st.s > .12)) ? { to: 1, v: st.vs } : { to: 0, v: st.vs }; wake();
  };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', up);
  pull.addEventListener('keydown', e => {
    if (st.state !== 'closed') return;
    const to = { ArrowDown: st.s + .1, ArrowRight: st.s + .1, ArrowUp: st.s - .1, ArrowLeft: st.s - .1, Home: 0, End: 1, PageDown: 1, PageUp: 0 }[e.key];
    const all = e.key === 'Enter' || e.key === ' ';
    if (to === undefined && !all) return;
    e.preventDefault(); audio.wake();
    st.anim = { to: all ? 1 : clamp(to, 0, 1), v: st.vs }; wake();
  });

  function open() { if (st.state === 'closed') { st.drag = null; st.anim = { to: 1, v: Math.max(st.vs, .6) }; wake(); } }
  function close() {
    if (st.state !== 'open') return;
    st.state = 'closing'; st.outT = 0; st.s = 1; root.removeAttribute('data-open'); content.inert = true; wake();
  }
  document.getElementById('rezip').addEventListener('click', close);
  document.getElementById('copy').addEventListener('click', e => { navigator.clipboard?.writeText('ZIPPED-20'); e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy', 1600); });

  // ---------- loop
  function wake() { if (!st.raf) { st.last = performance.now(); st.raf = requestAnimationFrame(frame); } }
  function frame(now) {
    const dt = Math.min(.05, Math.max(.001, (now - st.last) / 1000)); st.last = now;
    const s0 = st.s, v0 = st.vs, track = y1 - y0;
    if (st.state === 'closed') {
      if (st.drag) {
        st.s = clamp((st.drag.y - st.drag.off - HINGE - y0) / track, 0, 1);
        st.vs = lerp(st.vs, (st.s - s0) / dt, .35);
      } else if (st.anim) {
        const a = st.anim, dir = Math.sign(a.to - st.s) || 1;
        if (reduce.matches) st.s = a.to;
        else { a.v = dir > 0 ? Math.max(a.v, 0) + 4.5 * dt : Math.min(a.v, 0) - 4.5 * dt; st.s = clamp(st.s + a.v * dt, 0, 1); }
        if ((dir > 0 && st.s >= a.to) || (dir < 0 && st.s <= a.to)) { st.s = a.to; if (a.to < 1) st.anim = null; }
        st.vs = a.v ?? 0;
      } else st.vs *= Math.exp(-12 * dt);
      const tooth = Math.floor(st.s * track / PITCH), n = Math.abs(tooth - st.teeth);
      if (n) { audio.ticks(n, dt, Math.abs(st.vs) * track); if (st.drag && tooth % 4 === 0) navigator.vibrate?.(2); }
      st.teeth = tooth;
      if (st.s >= 1 && (st.drag || st.anim?.to === 1)) {           // the halves part
        st.state = 'revealing'; st.outT = 0; st.drag = null; st.anim = null; root.removeAttribute('data-dragging');
        audio.clack(); navigator.vibrate?.(12);
      }
    }
    if (st.state === 'revealing') {
      st.outT += dt; st.out = clamp(st.outT / (reduce.matches ? .25 : .95), 0, 1);
      if (st.out >= 1) { st.state = 'open'; root.setAttribute('data-open', ''); content.inert = false; content.querySelector('#copy').focus({ preventScroll: true }); }
    } else if (st.state === 'closing') {
      st.outT += dt; const k = clamp(st.outT / (reduce.matches ? .25 : .8), 0, 1); st.out = 1 - k;
      if (k >= 1) { st.state = 'closed'; st.out = 0; st.anim = { to: 0, v: 0 }; pull.focus({ preventScroll: true }); }
    }
    root.style.setProperty('--zip-open', (st.state === 'open' ? 1 : ease(st.out)).toFixed(3));
    // the pull: a damped pendulum that points at the finger while held
    const acc = (st.vs - v0) / dt * track;
    let target = 0;
    if (st.drag) { const px = cx, py = sy() + HINGE; target = clamp(Math.atan2(-(st.drag.x - px), Math.max(8, st.drag.y - py)), -1.2, 1.2); }
    st.om += ((target - st.th) * 120 - st.om * 14 - acc * .002) * dt; st.th = clamp(st.th + st.om * dt, -1.4, 1.4);
    st.lift = lerp(st.lift, st.drag ? 1 : 0, 1 - Math.exp(-dt / .08));
    draw();
    const still = !st.drag && !st.anim && (st.state === 'closed' || st.state === 'open') && Math.abs(st.om) < .01 && Math.abs(st.th) < .002 && st.lift < .01;
    st.raf = still ? 0 : requestAnimationFrame(frame);
  }

  // ---------- drawing
  function flap(side) {          // side -1 left, +1 right
    const away = ease(st.out) * (cx + PAD * 2 + 30), y = st.state === 'closed' ? sy() : y1 + 500 * Math.min(1, st.out * 3);
    const pts = [];
    for (let yy = -PAD; yy <= H + PAD; yy += 4) {
      const [d, z] = part(y - yy);
      pts.push([cx + side * (d + away * 1.04), yy, z]);
    }
    return { pts, away };
  }
  function drawFlap(side) {
    const { pts, away } = flap(side), [r, gg, b] = col.cloth, outer = side < 0 ? -PAD - away : W + PAD + away;
    // shadow the flap casts on what's inside
    g.save(); g.shadowColor = 'rgb(0 0 0 / .55)'; g.shadowBlur = 14; g.shadowOffsetX = side * 3;
    g.beginPath(); g.moveTo(outer, -PAD); pts.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(outer, H + PAD); g.closePath();
    g.fillStyle = `rgb(${r} ${gg} ${b})`; g.fill(); g.restore();
    // fold shading: the lifted, curled edge darkens and catches a highlight
    g.save(); g.clip();
    for (let i = 0; i < pts.length - 1; i++) {
      const [x, y, z] = pts[i]; if (z < .2) continue;
      const w = 6 + z * 2.2, gr = g.createLinearGradient(x, 0, x - side * w, 0);
      gr.addColorStop(0, `rgb(0 0 0 / ${.06 * z / 15 + .15})`); gr.addColorStop(.35, `rgb(255 255 255 / ${.05 * z / 15})`); gr.addColorStop(1, 'rgb(0 0 0 / 0)');
      g.fillStyle = gr; g.fillRect(Math.min(x, x - side * w), y, w, 4.5);
    }
    // weave grain
    g.globalAlpha = .06; g.fillStyle = '#fff';
    for (let yy = 0; yy < H; yy += 3) g.fillRect(side < 0 ? 0 : cx, yy, cx, 1);
    g.restore();
    // tape and stitch along the edge
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x - side * 3, y) : g.moveTo(x - side * 3, y));
    g.strokeStyle = col.tape; g.lineWidth = 6; g.stroke();
    g.setLineDash([3, 3]); g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x - side * 8, y) : g.moveTo(x - side * 8, y));
    g.strokeStyle = col.stitch; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
    // teeth: alternate sides every PITCH px, riding the edge
    for (let yy = y0 - 8 + (side > 0 ? PITCH : 0); yy < y1 + 8; yy += PITCH * 2) {
      const [d] = part((st.state === 'closed' ? sy() : y1 + 500) - yy);
      const x = cx + side * (d + away * 1.04);
      g.fillStyle = col.toothLo; g.fillRect(side < 0 ? x - 4.2 : x - 1.2, yy - 1.1, 5.4, 2.6);
      g.fillStyle = col.tooth; g.fillRect(side < 0 ? x - 4.2 : x - 1.2, yy - 1.1, 5.4, 1.5);
    }
  }
  function metal(x0, x1) { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, col.lo); gr.addColorStop(.45, col.hi); gr.addColorStop(1, col.lo); return gr; }
  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    drawFlap(-1); drawFlap(1);
    if (st.state !== 'closed') { pull.setAttribute('aria-valuenow', '100'); return; }
    const x = cx, y = sy();
    // bottom stop
    g.fillStyle = metal(cx - 5, cx + 5); g.fillRect(cx - 5, y1 + 4, 10, 6);
    // slider body
    g.save(); g.shadowColor = 'rgb(0 0 0 / .5)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
    g.beginPath(); g.roundRect(x - 8, y - 12, 16, 22, 5); g.fillStyle = metal(x - 8, x + 8); g.fill(); g.restore();
    g.strokeStyle = col.edge; g.lineWidth = .8; g.stroke();
    // the pull, hinged just below the slider's middle
    g.save(); g.translate(x, y + HINGE); g.rotate(st.th);
    const sc = 1 + .06 * st.lift; g.scale(sc, sc);
    g.shadowColor = `rgb(0 0 0 / ${.4 + .15 * st.lift})`; g.shadowBlur = 4 + 8 * st.lift; g.shadowOffsetY = 1.5 + 4 * st.lift;
    g.beginPath(); g.moveTo(-5, -3); g.quadraticCurveTo(0, -6.5, 5, -3); g.lineTo(8, TAB - 8); g.quadraticCurveTo(8.5, TAB, 0, TAB);
    g.quadraticCurveTo(-8.5, TAB, -8, TAB - 8); g.closePath(); g.roundRect(-3.2, TAB - 17, 6.4, 10, 3.2);
    g.fillStyle = metal(-8, 8); g.fill('evenodd'); g.shadowColor = 'transparent'; g.strokeStyle = col.edge; g.lineWidth = .8; g.stroke();
    g.restore();
    // the grab area follows the pull
    const px = x - Math.sin(st.th) * TAB / 2, py = y + HINGE + Math.cos(st.th) * TAB / 2;
    pull.style.transform = `translate(${(px - 24).toFixed(1)}px, ${(py - 30).toFixed(1)}px)`;
    pull.setAttribute('aria-valuenow', String(Math.round(st.s * 100)));
  }

  measure(); draw();
  new ResizeObserver(() => { measure(); draw(); }).observe(root);
  window.zipper = { open, close, st };   // handy for testing
})();
</script>
</body>
</html>
```

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| `END` | `22` | Distance of the top and bottom stops from the card edges. |
| `PITCH` | `3.4` | Tooth to tooth along the seam (sides alternate), and how often a tick plays. |
| `TAB` | `34` | Length of the pull, and of its grab area. |
| `wide` in `part()` | `min(cx * 0.34, 64)` | How far the V opens. |
| `95` and `60` in `part()` | | How quickly the edges spread and lift above the slider. |
| `0.5`, `0.22`, `1.1` in the release rule | | Where letting go commits to opening, and how much a flick counts. |
| reveal / close times | `0.95 s` / `0.8 s` | How long the halves take to slide away and come back. |
| `--cloth`, `--tooth`, `--metal-hi`, `--metal-lo` | CSS custom properties | Cloth and metal colours, read once at start and on resize. |

## Accessibility and reduced motion

- The pull is a real `<button role="slider">` with `aria-valuenow` 0–100 and an `aria-label`. Arrow keys move it by 10%, Home and End go to the ends, Enter or Space runs it open. The content stays `inert` until it is fully open, then focus moves into it; zipping up returns focus to the pull.
- Sound only starts from a pointer or key press (browsers require that) and is a few short noise bursts with no files. Offer a way to turn it off if the page has other sound; the original has a `sound` prop.
- `navigator.vibrate` is only called where it exists (Android browsers).
- Under `prefers-reduced-motion: reduce` the slider jumps to its target and the reveal and close take 0.25 s instead of about a second.
- Never put essential content behind it; the reveal should be a delight, not a gate.

## Performance notes

Everything is one Canvas 2D layer redrawn only while something moves: the loop stops when the slider and pull are at rest and restarts on input. Each frame draws two polygons of about 100 points, their fold shading and roughly 100 teeth, which is cheap on phones. Device pixel ratio is capped at 2. The original's WebGL cloth costs more but looks like real fabric; use it when the effect is the hero of the page.

## Source

- Post: https://x.com/AdityaSur11/status/2129855938245099608 ("Zipper component", Adi)
- Docs and live demo: https://fabrickit.org/docs/zipper
- Repo (MIT): https://github.com/inkspireadi/fabric-kit, files `components/fabricui/zipper.tsx`, `components/fabricui/zipper.css`, `lib/fabricui/zipper-engine.js`
- This guide is an independent, simplified reimplementation based on that source; it is not the original code.
