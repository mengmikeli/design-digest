---
title: Keep shared letters when a button label changes
slug: shared-letter-label
summary: When a button changes from Continue to Confirm to Confirmed, letters that both labels share stay on screen and move into their new places, while only the remaining letters leave or enter.
pieces: D0102-I1
sources: https://x.com/aaapinen/status/2138983584144724436
credit: Idea from a design engineering tip by @aaapinen (Artemi Vaarakallio) on X. No source code was linked beyond a short snippet; this guide is an independent reimplementation in HTML, CSS and JavaScript, not the original code.
requires: Web Animations API and CSS grid. No libraries.
---

# Keep shared letters when a button label changes

## What it looks like

A pill-shaped button reads Continue. Press it and the grey button turns pale green and reads Confirm; press it again and it turns green and reads Confirmed. The letters that remain, such as the opening "Con", glide to their new positions. Letters that are no longer needed fade out, and new letters fade in.

## When to use it

A multi-step action whose labels are related, such as Continue, Confirm, Confirmed or Save, Saving, Saved. Keeping common letters visible helps people see which part of the label changed.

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
<title>Keep shared letters when a button label changes</title>
<style>
  :root { --duration: 320ms; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         background: #fffefa; color: #30302e; font: 28px/1.2 system-ui, sans-serif; }
  button { position: relative; display: inline-grid; place-items: center;
           min-width: 240px; padding: 22px 32px; border: 0; border-radius: 999px;
           background: #e8e8e6; color: #30302e; font: inherit; font-weight: 600;
           cursor: pointer; transition: background-color var(--duration), color var(--duration); }
  button[data-state="1"] { background: #ccf5df; color: #164b30; }
  button[data-state="2"] { background: #187a4c; color: #fff; }
  button:focus-visible { outline: 3px solid #164b30; outline-offset: 4px; }
  .label { position: relative; display: inline-flex; white-space: pre; }
  .letter { display: inline-block; }
  .letter.leaving { position: absolute; top: 0; pointer-events: none; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden;
        clip-path: inset(50%); white-space: nowrap; }
  @media (prefers-reduced-motion: reduce) {
    button { transition: none; }
  }
</style>
</head>
<body>
<button id="action" type="button" data-state="0">
  <span class="label" id="label" aria-hidden="true">Continue</span>
  <span class="sr" id="accessible">Continue</span>
</button>
<script>
  const labels = ['Continue', 'Confirm', 'Confirmed'];
  const button = document.getElementById('action');
  const label = document.getElementById('label');
  const accessible = document.getElementById('accessible');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let state = 0;
  let current = [];

  function makeLetter(ch, nth) {
    const el = document.createElement('span');
    el.className = 'letter';
    el.dataset.key = ch + ':' + nth;
    el.textContent = ch;
    return el;
  }

  function keyed(text) {
    const counts = new Map();
    return Array.from(text, ch => {
      const nth = counts.get(ch) || 0;
      counts.set(ch, nth + 1);
      return { ch, nth, key: ch + ':' + nth };
    });
  }

  current = keyed(labels[0]).map(k => makeLetter(k.ch, k.nth));
  label.replaceChildren(...current);

  function change() {
    state = (state + 1) % labels.length;
    const text = labels[state];
    const labelStart = label.getBoundingClientRect();

    // Capture the visible position, including any transition still running.
    const before = new Map();
    for (const el of current) {
      const r = el.getBoundingClientRect();
      before.set(el.dataset.key, {
        el, x: r.left, localX: r.left - labelStart.left,
        opacity: getComputedStyle(el).opacity
      });
    }

    for (const old of [...label.children]) {
      if (old.classList.contains('leaving')) old.remove();
    }
    for (const el of current) el.getAnimations().forEach(a => a.cancel());

    const retained = new Set();
    current = keyed(text).map(k => {
      const previous = before.get(k.key);
      if (previous) {
        retained.add(k.key);
        return previous.el;
      }
      return makeLetter(k.ch, k.nth);
    });
    label.replaceChildren(...current);
    button.dataset.state = String(state);
    accessible.textContent = text;

    if (reduced.matches) return;

    const duration = parseFloat(getComputedStyle(button).getPropertyValue('--duration')) || 320;
    const options = { duration, easing: 'cubic-bezier(.2,.8,.2,1)' };

    for (const el of current) {
      const previous = before.get(el.dataset.key);
      if (previous) {
        const dx = previous.x - el.getBoundingClientRect().left;
        el.animate([
          { transform: 'translateX(' + dx + 'px)', opacity: previous.opacity },
          { transform: 'translateX(0)', opacity: 1 }
        ], options);
      } else {
        el.animate([
          { transform: 'translateY(8px)', opacity: 0 },
          { transform: 'translateY(0)', opacity: 1 }
        ], options);
      }
    }

    // Place departing letters relative to where the centred label was.
    const shift = labelStart.left - label.getBoundingClientRect().left;
    for (const [key, previous] of before) {
      if (retained.has(key)) continue;
      const el = previous.el;
      el.classList.add('leaving');
      el.style.left = (previous.localX + shift) + 'px';
      label.appendChild(el);
      const anim = el.animate([
        { transform: 'translateY(0)', opacity: previous.opacity },
        { transform: 'translateY(-8px)', opacity: 0 }
      ], options);
      anim.onfinish = () => el.remove();
    }
  }

  button.addEventListener('click', change);
</script>
</body>
</html>
```

## How it works

Each letter is identified by the character and the number of times that character has appeared so far, so the first "o" in one label matches the first "o" in the next. Before changing the label, the script records where every letter is. It then reuses the elements for shared letters, measures their new positions, and animates each one from its old position to its new one. Removed letters are taken out of normal flow and faded away.

## Parameters to tune

- `--duration`: 320 ms in this example. Try 200–400 ms.
- Entry and exit distance: 8 px. Use a smaller value for smaller buttons.
- `min-width`: 240 px keeps this button steady across its three labels. For labels of different lengths, stack every label in one grid cell or let the button grow with its content.
- Matching: matching by occurrence works well for related short words. For substantially different text, a crossfade of the whole label is usually clearer.

## Accessibility and reduced motion

- The animated letters are hidden with `aria-hidden="true"`; the visually hidden text gives the button a single readable name.
- The control is a native button, so Enter and Space activate it, and keyboard focus has a visible outline.
- With `prefers-reduced-motion: reduce`, the label and colours change immediately.

## Performance notes

Only `transform` and `opacity` are animated. All previous positions are read before the DOM changes, which avoids repeated layout between writes. Keep this technique to short labels because every character is a separate element. Departing elements are removed when their animation ends or when the next change begins.

## Source

- Original idea: [@aaapinen on X](https://x.com/aaapinen/status/2138983584144724436)
- This guide is an independent reimplementation; no repository was linked from the post.
