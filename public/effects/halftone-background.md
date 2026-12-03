---
title: Animated halftone dot field background (WebGL2)
slug: halftone-background
summary: A full-screen field of dots whose size and brightness follow slowly drifting noise ribbons, drawn in one fragment shader.
pieces: (site background)
sources: https://uibrik.com/components/halftone, https://x.tasteful.work/halftone.js
credit: The site's production version (/halftone.js) is a WebGL2 port adapted from the free Halftone component by uibrik, with MIT-licensed simplex noise (Ashima Arts, Stefan Gustavson) and an MIT hash (David Hoskins). The minimal version below uses its own value noise and is much simpler.
requires: WebGL2 (all current browsers). Falls back to a static dot lattice.
---

# Animated halftone dot field background (WebGL2)

## What it looks like

A grid of round dots. A slowly moving noise field decides each dot's size and brightness, forming soft flowing ribbons of larger, brighter dots against a near-black background. Optionally a soft highlight follows the pointer.

## When to use it

A calm, dark page background behind content. Keep it dim (this site draws it at about 28% opacity) so text and cards stay readable.

## How it works

1. One canvas, `position: fixed`, behind the page, `pointer-events: none`.
2. One fullscreen triangle and one fragment shader.
3. In the shader, snap the pixel to a grid cell, sample smooth noise at the cell center (warped by a second noise for ribbons), map the value to a tone, and draw a circle whose radius grows with the tone.
4. Brightness is controlled with CSS `opacity` on the canvas, not in the shader.

## Prerequisites

None. Vanilla HTML and JS, no libraries.

## Implementation

Save as `index.html` (a reduced, self-contained version; see "Production version" below for the full one):

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Halftone field</title>
<style>
  html, body { margin: 0; background: #050608; color: #fff; font: 16px system-ui, sans-serif; }
  #field { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; opacity: .28; }
  main { position: relative; z-index: 1; width: min(640px, calc(100% - 32px)); margin: 0 auto; padding: 64px 0; }
</style>
</head>
<body>
<canvas id="field" aria-hidden="true"></canvas>
<main><h1>Halftone field</h1><p>Content sits above a dim animated dot field.</p></main>
<script>
(function () {
  var SPACING = 7;        // dot spacing in CSS px
  var DOT = 0.95;         // largest dot, share of spacing
  var MIN_DOT = 0.3;      // smallest dot, share of the largest
  var SPEED = 0.08;       // field drift speed
  var MAX_DPR = 1.5;
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var cv = document.getElementById('field');
  var gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) {   // static fallback: a faint lattice
    cv.style.background = 'radial-gradient(#5c7a9a 1.4px, transparent 1.9px) 0 0 / ' + SPACING + 'px ' + SPACING + 'px, #050608';
    return;
  }

  var VS = '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }';
  var FS = '#version 300 es\nprecision highp float;\n' +
    'uniform vec2 u_res; uniform float u_time, u_spacing, u_dot, u_minDot;\n' +
    'out vec4 o;\n' +
    'float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }\n' +
    'float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);\n' +
    '  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }\n' +
    'float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*n(p); p*=2.02; a*=.5; } return s; }\n' +
    'void main(){\n' +
    '  vec2 px = gl_FragCoord.xy;\n' +
    '  vec2 cell = floor(px / u_spacing);\n' +
    '  vec2 center = (cell + .5) * u_spacing;\n' +
    '  vec2 uv = center / u_res.y * 1.3;\n' +
    '  float t = u_time;\n' +
    '  vec2 warp = vec2(fbm(uv + t), fbm(uv + 7.3 - t));\n' +
    '  float v = fbm(uv + 1.2 * warp + vec2(0., t * .5));\n' +
    '  float band = smoothstep(.35, .75, v);            // ribbons\n' +
    '  float tone = clamp(band * 1.1, 0., 1.);\n' +
    '  float r = u_spacing * .5 * u_dot * mix(u_minDot, 1., tone);\n' +
    '  float d = length(px - center);\n' +
    '  float m = 1. - smoothstep(r - .6, r + .6, d);\n' +
    '  vec3 dark = vec3(.106,.145,.2), mid = vec3(.36,.48,.6), hi = vec3(.79,.84,.88);\n' +
    '  vec3 c = mix(dark, mix(mid, hi, tone), tone);\n' +
    '  o = vec4(mix(vec3(.02,.024,.03), c, m * (.35 + .65 * tone)), 1.);\n' +
    '}';

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr); gl.useProgram(pr);
  var U = {}; ['u_res','u_time','u_spacing','u_dot','u_minDot'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
  gl.bindVertexArray(gl.createVertexArray());

  var dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    gl.viewport(0, 0, cv.width, cv.height);
  }
  function draw(sec) {
    gl.uniform2f(U.u_res, cv.width, cv.height);
    gl.uniform1f(U.u_time, 12 + sec * SPEED);
    gl.uniform1f(U.u_spacing, SPACING * dpr);
    gl.uniform1f(U.u_dot, DOT);
    gl.uniform1f(U.u_minDot, MIN_DOT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  resize(); addEventListener('resize', function () { resize(); if (reduced) draw(0); });

  if (reduced) { draw(0); cv.style.opacity = .12; return; }   // one faint still frame
  var raf = 0, t0 = performance.now();
  function frame(now) { draw((now - t0) / 1000); raf = requestAnimationFrame(frame); }
  function start() { if (!raf) raf = requestAnimationFrame(frame); }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
  start();
})();
</script>
</body>
</html>
```

## Parameters to tune

| Constant | Default | Effect |
| --- | --- | --- |
| `SPACING` | 7 px | Dot grid pitch. Larger is chunkier and cheaper. |
| `DOT` | 0.95 | Largest dot as a share of the pitch. |
| `MIN_DOT` | 0.3 | Smallest dot as a share of the largest. |
| `SPEED` | 0.08 | Drift speed. |
| canvas `opacity` | 0.28 | The only brightness knob. Lower is dimmer. |
| `MAX_DPR` | 1.5 | Render-resolution cap; lower for weak GPUs. |
| palette | `#1b2533` to `#5c7a9a` to `#c9d6e0` | Dark, mid and highlight dot colors. |

## Accessibility and reduced motion

- Decorative: `aria-hidden="true"` and `pointer-events: none`.
- With `prefers-reduced-motion: reduce` draw one faint still frame and never start the loop.
- Keep the field dim and verify text contrast over its brightest patches.

## Performance notes

- One draw call per frame, no textures. Cap the DPR (1.5 here), pause the loop when the tab is hidden, and consider a 30 fps cap on phones.
- Brightness via CSS opacity avoids shader work.
- If WebGL2 is unavailable, show the static lattice fallback.

## Production version

The site's own `/halftone.js` is the full implementation: simplex-noise ribbons with OKLCH palette interpolation, pointer highlight with a liquid trail that fades over about three seconds after the pointer rests, an adaptive quality step, a reduced-motion still frame, and a debug hook at `window.__halftone`. Read it at https://x.tasteful.work/halftone.js. Its constants (`VISIBILITY_DESKTOP`, `VISIBILITY_MOBILE`, `REST_DELAY_MS`, `REST_FADE_SECONDS`) are documented at the top of the file.

## Source

- Original component: https://uibrik.com/components/halftone
- This site's version: https://x.tasteful.work/halftone.js
