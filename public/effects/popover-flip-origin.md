---
title: Popover animations that follow the box that landed
slug: popover-flip-origin
summary: When a popover or menu flips above its trigger because there is no room below, its opening animation should grow from the edge nearest the trigger. Read the transform origin from the box that actually landed, because position-try fallbacks do not flip transform-origin.
pieces: D1219-I1
sources: https://x.com/agrrixm/status/2133880998504923381
credit: Idea from a post by @agrrixm on X. No source code or demo was linked; this guide is an independent reimplementation in HTML, CSS and JavaScript written from the post and its video, not the original code.
requires: CSS anchor positioning with position-area and position-try-fallbacks, and the Popover API (current Chromium; other browsers are adding support). No libraries.
---

# Popover animations that follow the box that landed

## What it looks like

Two lists of rows, each row with a small actions button that opens a menu (Rename, Duplicate, Move to…, Delete). The menu opens below its button and grows out of its top right corner, next to the button. Near the bottom of the window there is no room below, so the menu flips above the button.

On the left, `transform-origin` stays `top right`, so a flipped menu grows out of the corner farthest from the button and looks detached from it. On the right, the origin is resolved from where the menu actually landed: `bottom right` when it flipped above, `top right` when it opened below. A status line under each list names the origin in use.

## When to use it

Any anchored surface that scales or slides in from its trigger and can be repositioned by collision handling: row action menus, dropdowns, popovers, select lists, tooltips. It matters most in long lists and near the edges of the viewport, where flips happen often.

## How it works

- The menu is a `popover` placed with CSS anchor positioning: `position-anchor: --row-trigger`, `position-area: bottom span-left`, and `position-try-fallbacks: flip-block` so it flips above the button when there is no room below.
- `position-try` fallbacks change inset, margin and sizing. They do not change `transform-origin`, so a fixed origin stays on the same corner even after the flip.
- After the menu opens, measure both boxes: if the menu's bottom edge is at or above the button's top edge, it flipped above, so the origin goes to the bottom; otherwise it stays at the top. The horizontal side is the side of the menu closest to the button's centre.
- The measurement runs on the popover `toggle` event and again on the next animation frame, in case anchor positioning settles a frame later.

## Prerequisites

A browser with CSS anchor positioning and `position-try-fallbacks`. Where anchor positioning is missing, the menu still opens but is not anchored to its button; keep a JavaScript positioning fallback if you need to support those browsers.

## Implementation

Save as `index.html` and open it in a current browser. Make the window short, then open the last row's menu so it flips above the button:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Popover animations that follow the box that landed</title>
<style>
  :root { --bg: #0b0b0c; --panel: #111113; --line: #232327; --text: #e8e8ea; --muted: #8a8a92; --danger: #e5484d; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--text);
         font: 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .page { max-width: 1040px; margin: 0 auto; padding: 28px 20px 40px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .sub { color: var(--muted); margin: 0 0 22px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  @media (max-width: 760px) { .cols { grid-template-columns: 1fr; } }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 18px; }
  .card h2 { font-size: 13px; margin: 0 0 12px; color: var(--muted); font-weight: 600; letter-spacing: .02em; }
  .list { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
  .row { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-top: 1px solid var(--line); }
  .row:first-child { border-top: 0; }
  .more { width: 30px; height: 30px; border-radius: 8px; border: 1px solid transparent; background: transparent;
          color: var(--muted); font: inherit; cursor: pointer; anchor-name: none; }
  .more:hover, .more[aria-expanded="true"] { background: #1c1c20; color: var(--text); }
  .more:focus-visible { outline: 2px solid #6e6eff; outline-offset: 2px; }
  .status { margin: 12px 4px 0; font-size: 13px; color: var(--muted); min-height: 1.4em; }

  /* The menu: opens below its button, and flips above it when there is no room below. */
  .menu {
    position: fixed; margin: 0; padding: 6px; min-width: 170px;
    border: 1px solid var(--line); border-radius: 12px; background: #17171a; color: var(--text);
    box-shadow: 0 12px 32px rgb(0 0 0 / .45);
    position-anchor: --row-trigger;
    position-area: bottom span-left;
    margin-top: 6px;
    position-try-fallbacks: flip-block;
    /* The opening animation grows out of the corner nearest the button. */
    transform-origin: var(--ox, 100%) var(--oy, 0%);
    opacity: 0; transform: scale(.92);
    transition: opacity .16s ease-out, transform .18s cubic-bezier(.2,.8,.2,1),
                overlay .18s allow-discrete, display .18s allow-discrete;
  }
  .menu:popover-open { opacity: 1; transform: scale(1); }
  @starting-style { .menu:popover-open { opacity: 0; transform: scale(.92); } }
  .menu button { display: block; width: 100%; text-align: left; padding: 8px 10px; border: 0; border-radius: 8px;
                 background: transparent; color: inherit; font: inherit; cursor: pointer; }
  .menu button:hover, .menu button:focus-visible { background: #23232a; outline: none; }
  .menu button.danger { color: var(--danger); }
  @media (prefers-reduced-motion: reduce) {
    .menu { transition: opacity .12s ease-out, overlay .12s allow-discrete, display .12s allow-discrete; transform: none; }
    @starting-style { .menu:popover-open { transform: none; } }
  }
</style>
</head>
<body>
  <div class="page">
    <h1>Popover animations that follow the box that landed</h1>
    <p class="sub">Open a row menu near the top, then one near the bottom so it flips above its button. Left: the origin stays top right. Right: the origin is read from the box that actually landed.</p>
    <div class="cols">
      <section class="card">
        <h2>transform-origin: top right</h2>
        <div class="list" id="list-fixed"></div>
        <p class="status" id="status-fixed"></p>
      </section>
      <section class="card">
        <h2>origin resolved from the flipped box</h2>
        <div class="list" id="list-smart"></div>
        <p class="status" id="status-smart"></p>
      </section>
    </div>
  </div>

  <template id="menu-template">
    <div class="menu" popover role="menu">
      <button role="menuitem">Rename</button>
      <button role="menuitem">Duplicate</button>
      <button role="menuitem">Move to…</button>
      <button role="menuitem" class="danger">Delete</button>
    </div>
  </template>

<script>
  const rows = ['Overview', 'Activity', 'Members', 'Permissions', 'Integrations', 'Webhooks', 'Audit log'];

  function buildList(listEl, statusEl, mode) {
    const menu = document.getElementById('menu-template').content.firstElementChild.cloneNode(true);
    menu.id = listEl.id + '-menu';
    document.body.appendChild(menu);
    let trigger = null;

    rows.forEach((name) => {
      const row = document.createElement('div');
      row.className = 'row';
      const label = document.createElement('span');
      label.textContent = name;
      const btn = document.createElement('button');
      btn.className = 'more';
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Actions for ' + name);
      btn.setAttribute('aria-haspopup', 'menu');
      btn.setAttribute('aria-expanded', 'false');
      btn.textContent = '⋮';
      // Light dismiss closes the menu on pointerdown, before click fires; remember that it was open.
      let wasOpen = false;
      btn.addEventListener('pointerdown', () => { wasOpen = trigger === btn && menu.matches(':popover-open'); });
      btn.addEventListener('click', () => {
        if (wasOpen) { wasOpen = false; if (menu.matches(':popover-open')) menu.hidePopover(); return; }
        if (menu.matches(':popover-open')) menu.hidePopover();
        trigger = btn;
        // Each button gets its own anchor name while it is the trigger.
        document.querySelectorAll('.more').forEach((b) => { b.style.anchorName = ''; });
        btn.style.anchorName = '--row-trigger';
        menu.style.positionAnchor = '--row-trigger';
        menu.showPopover();
      });
      row.append(label, btn);
      listEl.appendChild(row);
    });

    function setOrigin() {
      if (!trigger) return;
      if (mode === 'fixed') {
        menu.style.setProperty('--ox', '100%');
        menu.style.setProperty('--oy', '0%');
        statusEl.textContent = 'origin: top right';
        return;
      }
      // Read the box that actually landed, after position-try fallbacks ran.
      const m = menu.getBoundingClientRect();
      const t = trigger.getBoundingClientRect();
      const flippedAbove = m.bottom <= t.top + 1;
      const anchorOnRight = t.left + t.width / 2 > m.left + m.width / 2;
      menu.style.setProperty('--ox', anchorOnRight ? '100%' : '0%');
      menu.style.setProperty('--oy', flippedAbove ? '100%' : '0%');
      statusEl.textContent = 'origin: ' + (flippedAbove ? 'bottom ' : 'top ') + (anchorOnRight ? 'right' : 'left')
        + (flippedAbove ? ' (flipped above the button)' : '');
    }

    menu.querySelectorAll('button').forEach((item) => item.addEventListener('click', () => menu.hidePopover()));
    menu.addEventListener('toggle', (e) => {
      if (trigger) trigger.setAttribute('aria-expanded', String(e.newState === 'open'));
      if (e.newState !== 'open') return;
      setOrigin();
      // Anchor positioning can settle a frame later; read the landed box again.
      requestAnimationFrame(setOrigin);
    });
  }

  buildList(document.getElementById('list-fixed'), document.getElementById('status-fixed'), 'fixed');
  buildList(document.getElementById('list-smart'), document.getElementById('status-smart'), 'smart');
</script>
</body>
</html>
```

## Parameters to tune

| Token | Default | Effect |
| --- | --- | --- |
| initial `scale` | `.92` | How far the menu grows. Keep it subtle (0.9 to 0.98). |
| `transform` duration | `.18s` | Under 200 ms feels responsive for menus. |
| easing | `cubic-bezier(.2,.8,.2,1)` | Ease-out. |
| `margin-top` | `6px` | Gap between the button and the menu. |
| `position-try-fallbacks` | `flip-block` | Add `flip-inline` if menus can also run out of room sideways; the horizontal check already handles that case. |

## Accessibility and reduced motion

The buttons carry `aria-haspopup="menu"` and `aria-expanded`, the menu uses `role="menu"` with `role="menuitem"` entries, and Escape closes the popover through the browser's own popover behaviour. Under `prefers-reduced-motion: reduce` the menu fades only, with no scale, so the origin no longer matters.

## Performance notes

Only `transform` and `opacity` animate. The origin is measured once per open (plus one follow-up frame), never per frame.

## Source

- Post: https://x.com/agrrixm/status/2133880998504923381
- Related guide: origin-aware popover and menu animations (scaling from the trigger).
