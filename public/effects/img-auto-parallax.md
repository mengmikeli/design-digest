---
title: img-auto-parallax, a drop-in image with on-device depth
slug: img-auto-parallax
summary: Replace an <img> with a web component that estimates depth on the device and animates the photo with parallax and optional depth of field.
pieces: D1201-W5
sources: https://github.com/antfu/img-auto-parallax, https://img-auto-parallax.vercel.app/, https://x.com/antfu7/status/2127569937015427409
repo: https://github.com/antfu/img-auto-parallax
license: MIT (the bundled model is Apache-2.0; see the repository notice)
credit: Created by Anthony Fu (@antfu7). This guide summarizes the project's README; the library is the implementation.
requires: HTTPS (or localhost). WebGPU for live depth estimation; WebGL with a precomputed depth map as the fallback.
---

# img-auto-parallax, a drop-in image with on-device depth

## What it looks like

A normal photograph that gains depth: it shifts with pointer, device tilt or scroll, and can separate foreground from background. Depth is estimated on the device, powered by Vercel's vgpu.

## When to use it

Hero photos, portfolio images and editorial pages where one image deserves a bit of life. Use sparingly: it runs a model on the visitor's device.

## Prerequisites

- A package manager and a bundler (or a module script).
- Serve over HTTPS or use localhost. On plain HTTP every element renders as a normal `<img>`.
- WebGPU for live depth estimation. Without WebGPU, provide a precompiled depth map with `src-depth` and the image layer renders with WebGL. Depth of field and separate foreground/background layers need WebGPU.

## Implementation

Install:

```sh
pnpm add img-auto-parallax
```

Register the element once (for example in your entry module):

```ts
import 'img-auto-parallax/define'
```

Use it where an `<img>` would go:

```html
<img-auto-parallax src="/photo.jpg" alt="A mountain lake"></img-auto-parallax>
```

For devices without WebGPU, add a precomputed depth map:

```html
<img-auto-parallax src="/photo.jpg" src-depth="/photo-depth.png" alt="A mountain lake"></img-auto-parallax>
```

### Gyro permission on iOS

iOS Safari needs a user gesture before sharing device motion. Tapping an image prompts automatically. To prompt from your own UI, call `getGyroPermission()` and `requestGyroPermission()` inside a click handler. With `trigger="auto"`, touch devices fall back to scroll position until valid tilt readings arrive, and this respects reduced motion.

For all other attributes, events and options, read the playground and documentation at https://img-auto-parallax.vercel.app/ and the repository README. Do not guess attribute names that are not documented there.

## Parameters to tune

See the documentation site for the supported attributes. The ones confirmed from the README: `src`, `alt`, `src-depth`, `trigger="auto"`.

## Accessibility and reduced motion

Always provide meaningful `alt` text. The README notes that the scroll fallback (trigger="auto") respects reduced motion; still verify all triggers with `prefers-reduced-motion: reduce` enabled.

## Performance notes

Depth estimation runs a model on the device, so use it on a few key images, not a whole gallery, and prefer a precomputed `src-depth` where you can.

## Source

- Repository (MIT): https://github.com/antfu/img-auto-parallax
- Docs and playground: https://img-auto-parallax.vercel.app/
- Post: https://x.com/antfu7/status/2127569937015427409
