---
title: Origin-aware popover and menu animations
slug: origin-aware-animations
summary: Make dropdowns, popovers and menus scale from the element that opened them, not from their own center.
pieces: W7
sources: https://x.com/emilkowalski/status/2123029498694410401
credit: Principle and agent prompt by @emilkowalski. The code here is an independent illustration of the principle.
requires: Any modern browser. The anchored variant uses the Popover API.
---

# Origin-aware popover and menu animations

## What it looks like

A menu opens and appears to grow out of the button that triggered it: its scale-in starts at the corner or edge nearest the trigger. The default (`transform-origin: center`) makes the menu inflate from its own middle, which looks detached from the button.

## When to use it

Every trigger-based surface: dropdowns, popovers, context menus, tooltips, select lists. Not for centered modals, which have no trigger edge (they can scale from the center).

## The one-line prompt from the source

Send this to a coding agent:

> Make all trigger-based UI elements in this app animate from their trigger, not their center.

## Prerequisites

None for the CSS version. The JS helper below is vanilla.

## Implementation

Save as `index.html`. It computes the transform origin from where the trigger sits relative to the popover, so it works wherever the popover ends up.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Origin-aware popover</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0a0a0a; color: #fff; font: 15px system-ui, sans-serif; }
  button { font: inherit; padding: 8px 14px; border-radius: 999px; border: 1px solid rgb(255 255 255 / .2); background: #141414; color: #fff; cursor: pointer; }
  .wrap { position: relative; }
  .menu {
    position: absolute; top: calc(100% + 8px); left: 0;
    min-width: 180px; padding: 6px; border-radius: 12px;
    background: #141414; border: 1px solid rgb(255 255 255 / .12);
    transform-origin: var(--ox, 0%) var(--oy, 0%);   /* set from the trigger */
    transform: scale(0.95); opacity: 0; visibility: hidden;
    transition: transform .16s cubic-bezier(.2,.8,.2,1), opacity .12s, visibility 0s .16s;
  }
  .menu[data-open="true"] { transform: scale(1); opacity: 1; visibility: visible; transition-delay: 0s; }
  .menu a { display: block; padding: 8px 10px; border-radius: 8px; color: #fff; text-decoration: none; }
  .menu a:hover { background: rgb(255 255 255 / .08); }
  @media (prefers-reduced-motion: reduce) { .menu { transition: opacity .12s; transform: none; } }
</style>
</head>
<body>
  <div class="wrap">
    <button id="trigger" aria-haspopup="menu" aria-expanded="false" aria-controls="menu">Open menu</button>
    <div class="menu" id="menu" role="menu" data-open="false">
      <a role="menuitem" href="#">Profile</a>
      <a role="menuitem" href="#">Settings</a>
      <a role="menuitem" href="#">Sign out</a>
    </div>
  </div>
<script>
  // Origin = the point on the popover nearest the trigger's center.
  function setOrigin(trigger, pop) {
    const t = trigger.getBoundingClientRect();
    const p = pop.getBoundingClientRect();
    const cx = t.left + t.width / 2;
    const cy = t.top + t.height / 2;
    const ox = Math.min(Math.max(cx - p.left, 0), p.width);
    const oy = Math.min(Math.max(cy - p.top, 0), p.height);
    pop.style.setProperty('--ox', ox + 'px');
    pop.style.setProperty('--oy', oy + 'px');
  }
  const trigger = document.getElementById('trigger');
  const menu = document.getElementById('menu');
  function toggle(open) {
    if (open) setOrigin(trigger, menu);          // measure before the open state is applied
    menu.dataset.open = String(open);
    trigger.setAttribute('aria-expanded', String(open));
  }
  trigger.addEventListener('click', () => toggle(menu.dataset.open !== 'true'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  document.addEventListener('click', (e) => { if (!trigger.contains(e.target) && !menu.contains(e.target)) toggle(false); });
</script>
</body>
</html>
```

### Libraries with a built-in variable

Radix UI exposes the origin as a CSS variable on popper content: `transform-origin: var(--radix-popover-content-transform-origin)` (similarly `--radix-dropdown-menu-content-transform-origin`, `--radix-select-content-transform-origin`, `--radix-tooltip-content-transform-origin`). Base UI exposes `--transform-origin` on its positioner. Use the variable instead of the helper above when you use these libraries.

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| initial `scale` | `0.95` | How far it grows. Keep it subtle (0.9 to 0.98). |
| duration | `160ms` | Under 200ms feels responsive for menus. |
| easing | `cubic-bezier(.2,.8,.2,1)` | Ease-out. |

## Accessibility and reduced motion

Keep focus management and `aria-expanded`/`aria-controls` as in the example. Under `prefers-reduced-motion: reduce` the example fades only, with no scale.

## Performance notes

Only `transform` and `opacity` animate, so it stays on the compositor. Measure the origin once per open, not every frame.

## Source

- Post: https://x.com/emilkowalski/status/2123029498694410401
