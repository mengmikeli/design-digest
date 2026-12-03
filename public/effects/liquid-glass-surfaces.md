---
title: Frosted "liquid glass" surfaces in three tiers (CSS only)
slug: liquid-glass-surfaces
summary: The glass material used on this site: backdrop blur plus a tint, an inner highlight and a faint specular gradient, in three tiers with fallbacks.
pieces: (site design system)
sources: https://x.tasteful.work/theme.css
credit: Original to this site; no external source.
requires: backdrop-filter (all current browsers). Fallbacks are included.
---

# Frosted "liquid glass" surfaces in three tiers (CSS only)

## What it looks like

Translucent panels that blur and slightly saturate whatever is behind them, with a 1px inner highlight on the top edge and a faint diagonal sheen. Three strengths: a barely-there surface, a card, and a floating bar.

## When to use it

Containers over a moving or textured background: top bars, cards, sheets. Not for buttons or primary actions (keep those solid), not for panels inside other glass panels, and not for full-screen panels.

## Prerequisites

None. CSS only. The effect needs something interesting behind the glass (an image, gradient or animated canvas).

## Implementation

Save as `index.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Glass tiers</title>
<style>
  :root {
    --card: rgba(14, 14, 14, 0.82);              /* solid fallback */
    --line: rgba(255, 255, 255, 0.10);
    --glass-saturate: 140%;
    --glass-border: rgba(255, 255, 255, 0.12);
    --glass-highlight: rgba(255, 255, 255, 0.20);
    --glass-highlight-soft: rgba(255, 255, 255, 0.08);
    --glass-specular: linear-gradient(165deg, rgba(255,255,255,.07) 0%, rgba(255,255,255,.02) 34%, transparent 62%);
    --glass-blur-1: 8px;   --glass-bg-1: rgba(14, 14, 14, 0.62); --glass-shadow-1: 0 1px 0 rgba(255,255,255,.04);
    --glass-blur-2: 18px;  --glass-bg-2: rgba(14, 14, 14, 0.52); --glass-shadow-2: 0 8px 28px rgba(0,0,0,.28);
    --glass-blur-3: 24px;  --glass-bg-3: rgba(12, 12, 12, 0.44); --glass-shadow-3: 0 10px 36px rgba(0,0,0,.38);
  }
  body {
    margin: 0; min-height: 100vh; color: #fff; font: 15px/1.5 system-ui, sans-serif;
    /* something to blur: replace with your own image or canvas */
    background:
      radial-gradient(circle at 20% 20%, #5c7a9a 0, transparent 40%),
      radial-gradient(circle at 80% 60%, #c9d6e0 0, transparent 35%),
      repeating-linear-gradient(45deg, #111 0 12px, #1b2533 12px 24px);
  }
  .page { width: min(720px, calc(100% - 32px)); margin: 0 auto; padding: 8px 0 64px; }

  /* Tier 1: surface. Tier 2: card. Tier 3: floating chrome. */
  .glass-1 { background: var(--glass-specular), var(--glass-bg-1);
    -webkit-backdrop-filter: blur(var(--glass-blur-1)) saturate(var(--glass-saturate));
            backdrop-filter: blur(var(--glass-blur-1)) saturate(var(--glass-saturate));
    box-shadow: inset 0 1px 0 var(--glass-highlight-soft), var(--glass-shadow-1); }
  .glass-2 { background: var(--glass-specular), var(--glass-bg-2);
    -webkit-backdrop-filter: blur(var(--glass-blur-2)) saturate(var(--glass-saturate));
            backdrop-filter: blur(var(--glass-blur-2)) saturate(var(--glass-saturate));
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow-2); }
  .glass-3 { background: var(--glass-specular), var(--glass-bg-3);
    -webkit-backdrop-filter: blur(var(--glass-blur-3)) saturate(var(--glass-saturate));
            backdrop-filter: blur(var(--glass-blur-3)) saturate(var(--glass-saturate));
    box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow-3); }
  .glass-1, .glass-2, .glass-3 { border: 1px solid var(--glass-border); }

  .bar { position: sticky; top: 8px; z-index: 10; margin-top: 8px; padding: 12px 16px; border-radius: 22px; }
  .card { margin: 16px 0; padding: 16px 18px; border-radius: 16px; }
  .glass-1.card { border-radius: 16px; }
  .glass-2 .glass-2 { background: var(--card); -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none; } /* no glass on glass */
  button.solid { font: inherit; padding: 6px 14px; border: 0; border-radius: 999px; background: #fff; color: #0a0a0a; font-weight: 600; } /* actions stay solid */

  /* Lighter blur and a more opaque tint on small or touch screens. */
  @media (pointer: coarse), (max-width: 640px) {
    :root { --glass-blur-1: 6px; --glass-blur-2: 12px; --glass-blur-3: 16px;
            --glass-bg-1: rgba(14,14,14,.72); --glass-bg-2: rgba(14,14,14,.66); --glass-bg-3: rgba(12,12,12,.60); }
  }
  /* Reduced motion: cap blur at 8px. */
  @media (prefers-reduced-motion: reduce) {
    :root { --glass-blur-1: 6px; --glass-blur-2: 8px; --glass-blur-3: 8px; --glass-saturate: 120%; }
  }
  /* No backdrop-filter support: the solid card. */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .glass-1, .glass-2, .glass-3 { background: var(--card); box-shadow: none; }
  }
  /* Reduced transparency: solid card, no sheen or shadow. */
  @media (prefers-reduced-transparency: reduce) {
    .glass-1, .glass-2, .glass-3 { background: var(--card); border-color: var(--line);
      -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none; }
  }
</style>
</head>
<body>
  <div class="page">
    <header class="bar glass-3"><strong>Tier 3: floating bar</strong></header>
    <section class="card glass-1"><strong>Tier 1: surface</strong><p>Barely there. Use sparingly.</p></section>
    <section class="card glass-2"><strong>Tier 2: card</strong><p>Blur 18px, saturate 140%, inner highlight.</p><button class="solid">Solid action</button></section>
    <section class="card glass-2"><strong>Another card</strong><p>Text must keep at least 4.5:1 contrast over the brightest part of the background.</p></section>
  </div>
</body>
</html>
```

## Parameters to tune

| Token | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | --- | --- |
| blur | 8px | 18px | 24px |
| tint | `rgba(14,14,14,.62)` | `rgba(14,14,14,.52)` | `rgba(12,12,12,.44)` |
| shadow | hairline | `0 8px 28px` | `0 10px 36px` |
| coarse or small screen | 6px / .72 | 12px / .66 | 16px / .60 |

All tiers use `saturate(140%)`, a 1px inner highlight (`inset 0 1px 0`) and the same specular gradient.

## Accessibility and reduced motion

- Check contrast against the brightest part of whatever sits behind the glass, not the average. This site holds body text at 7:1 and small labels at 4.5:1 or better.
- `prefers-reduced-transparency: reduce` falls back to a solid card. `prefers-reduced-motion: reduce` caps blur at 8px.

## Performance notes

`backdrop-filter` re-filters every frame the backdrop changes. Over an animated canvas, cost grows with glass area, blur radius and stacking. Keep blur moderate, never animate the blur itself, never stack glass on glass, and avoid full-screen glass.

## Source

- Design system rules for this site: docs/design-system.md in the site repository
- Stylesheet: https://x.tasteful.work/theme.css
