---
title: Exit faster than enter
slug: exit-faster-than-enter
summary: A dialog, drawer or popover that takes about 250 ms to arrive and about 150 ms to leave, so opening feels smooth and closing gets out of the way, built with a native dialog, CSS transitions and @starting-style.
pieces: D1217-I1
sources: https://x.com/Nil_phy_dreamer/status/2133228355629498485
credit: Idea from a "Design engineering tip" by @Nil_phy_dreamer on X. No source code was linked; this guide is an independent reimplementation in HTML, CSS and a few lines of JavaScript written from the post and its video, not the original code.
requires: Native <dialog> with ::backdrop, CSS transitions on display and overlay with allow-discrete, and @starting-style (current Chrome, Edge, Safari and Firefox). No libraries.
---

# Exit faster than enter

## What it looks like

A modal dialog fades in and settles from slightly below and slightly smaller, over about a quarter of a second. When it is closed, it fades and shrinks away faster, in about 150 ms, and the page behind is usable again straight away. The backdrop darkens and clears on the same two timings. A checkbox on the demo switches to equal timing both ways so the difference can be compared.

## When to use it

Any element that appears on top of the page and is dismissed: dialogs, drawers, sheets, popovers, menus, toasts. Opening is something the user is watching and following, so it can take its time. Closing happens after the user has decided and moved on, so a slow exit only holds them up. The same asymmetry suits tabs, drawers and side panels.

## How it works

- Two custom properties hold the timings: `--enter: 250ms` and `--exit: 150ms`.
- CSS transitions always use the values of the state being moved **to**. So the exit timing is written on the closed `dialog` rule, and the entry timing is written on `dialog[open]`.
- A closed `<dialog>` is `display: none`. Transitioning `display` and `overlay` with `allow-discrete` keeps it rendered while it fades out, and keeps it in the top layer until the exit finishes.
- `@starting-style` gives the browser the "before" values for the first frame after the dialog opens, so the entry animates from transparent and slightly offset instead of appearing at once.
- The entry uses an ease-out curve (fast start, soft landing). The exit uses an ease-in curve (gentle start, quick departure).
- The JavaScript only calls `showModal()` and `close()`; all timing is CSS.

## Prerequisites

None. One HTML file.

## Implementation

Save as `index.html` and open it in a current browser. Open a dialog, close it, and tick the checkbox to compare with equal timing:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Exit faster than enter</title>
<style>
  :root {
    color-scheme: dark;
    --enter: 250ms;   /* time for the dialog to arrive */
    --exit: 150ms;    /* time for it to leave: about 40% shorter */
    --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
    --ease-in: cubic-bezier(0.4, 0, 1, 1);
  }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; gap: 16px;
         background: #0e0e10; color: #e8e8e8; font: 15px/1.5 system-ui, sans-serif; }
  .stage { display: grid; gap: 12px; justify-items: center; padding: 24px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
  button { font: inherit; border-radius: 999px; border: 1px solid #3a3a40; background: #1b1b1f;
           color: inherit; padding: 8px 16px; cursor: pointer; }
  button.primary { background: #f2f2f2; color: #111; border-color: #f2f2f2; }
  button:focus-visible { outline: 2px solid #8ab4ff; outline-offset: 2px; }
  label { color: #a0a0a8; font-size: 13px; }

  /* The dialog and its backdrop. Closed state is the default; [open] is the shown state. */
  dialog.sheet {
    width: min(360px, calc(100vw - 32px));
    border: 1px solid #2c2c32; border-radius: 16px; padding: 20px;
    background: #17171b; color: inherit;
    opacity: 0; transform: translateY(8px) scale(0.98);
    /* Leaving: short, ease-in, fades and shrinks slightly. This is also the timing used
       while the dialog is being removed, so the exit rules live on the closed state. */
    transition:
      opacity var(--exit) var(--ease-in),
      transform var(--exit) var(--ease-in),
      overlay var(--exit) allow-discrete,
      display var(--exit) allow-discrete;
  }
  dialog.sheet[open] {
    opacity: 1; transform: none;
    /* Arriving: longer, ease-out. */
    transition:
      opacity var(--enter) var(--ease-out),
      transform var(--enter) var(--ease-out),
      overlay var(--enter) allow-discrete,
      display var(--enter) allow-discrete;
  }
  /* Starting point of the entry animation (before [open] styles apply). */
  @starting-style {
    dialog.sheet[open] { opacity: 0; transform: translateY(8px) scale(0.98); }
  }
  dialog.sheet::backdrop {
    background: rgb(0 0 0 / 0);
    transition: background var(--exit) var(--ease-in),
                overlay var(--exit) allow-discrete,
                display var(--exit) allow-discrete;
  }
  dialog.sheet[open]::backdrop { background: rgb(0 0 0 / 0.55); transition-duration: var(--enter); }
  @starting-style {
    dialog.sheet[open]::backdrop { background: rgb(0 0 0 / 0); }
  }

  /* Comparison mode: same durations both ways. */
  body.symmetric { --exit: var(--enter); }

  dialog.sheet h2 { margin: 0 0 6px; font-size: 17px; }
  dialog.sheet p { margin: 0 0 16px; color: #b8b8c0; }
  dialog.sheet .actions { display: flex; justify-content: flex-end; gap: 8px; }
  .hint { color: #8a8a92; font-size: 13px; }

  @media (prefers-reduced-motion: reduce) {
    dialog.sheet, dialog.sheet[open] { transform: none; transition-duration: 120ms, 0s, 120ms, 120ms; }
    @starting-style { dialog.sheet[open] { transform: none; } }
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="row">
      <button class="primary" id="openInvite">Invite a teammate</button>
      <button id="openDelete">Delete project</button>
    </div>
    <label><input type="checkbox" id="sym"> Compare: same speed in and out (250 ms both ways)</label>
    <p class="hint">Default: 250 ms to open, 150 ms to close.</p>
  </div>

  <dialog class="sheet" id="invite" aria-labelledby="inviteTitle">
    <h2 id="inviteTitle">Invite a teammate</h2>
    <p>They get an email with a link to join this workspace.</p>
    <div class="actions">
      <button data-close>Cancel</button>
      <button class="primary" data-close>Send invite</button>
    </div>
  </dialog>

  <dialog class="sheet" id="confirm" aria-labelledby="confirmTitle">
    <h2 id="confirmTitle">Delete project?</h2>
    <p>This removes the project and its history. It cannot be undone.</p>
    <div class="actions">
      <button data-close>Cancel</button>
      <button class="primary" data-close>Delete</button>
    </div>
  </dialog>

<script>
  const invite = document.getElementById('invite');
  const confirmDlg = document.getElementById('confirm');
  document.getElementById('openInvite').addEventListener('click', () => invite.showModal());
  document.getElementById('openDelete').addEventListener('click', () => confirmDlg.showModal());
  document.querySelectorAll('dialog [data-close]').forEach(b =>
    b.addEventListener('click', () => b.closest('dialog').close()));
  document.getElementById('sym').addEventListener('change', e =>
    document.body.classList.toggle('symmetric', e.target.checked));
</script>
</body>
</html>
```

For a drawer or popover that is not a `<dialog>`, use the same idea: put the exit duration on the hidden-state rule, the entry duration on the visible-state rule, and use `@starting-style` or a class toggle for the entry start.

## Parameters to tune

- `--enter` (250 ms): longer feels calmer, shorter feels snappier. Around 200-300 ms suits most dialogs.
- `--exit` (150 ms): keep it clearly shorter than the entry, roughly half to two thirds. Below about 100 ms the close can feel like a hard cut.
- Entry offset `translateY(8px) scale(0.98)`: small values read as a settle; larger travel makes the motion more noticeable.
- Easing: ease-out on entry, ease-in on exit. A springy entry curve is fine; avoid bounce on exit.

## Accessibility and reduced motion

- A modal `<dialog>` opened with `showModal()` traps focus, makes the rest of the page inert, closes on Escape, and returns focus to the trigger when it closes. Give each dialog an accessible name with `aria-labelledby`.
- Keep a visible `:focus-visible` outline on buttons and on the dialog's controls.
- With `prefers-reduced-motion: reduce`, the slide and scale are removed and only a short 120 ms opacity fade remains, the same both ways.
- Do not make the exit so fast that a state change goes unnoticed when the dialog confirms an action; pair closing with a visible result on the page when the outcome matters.

## Performance notes

Only `opacity` and `transform` animate, which the compositor can handle without layout. The `display` and `overlay` transitions are discrete and cost nothing extra. Nothing runs while the dialog is closed.

## Source

- Original idea: [@Nil_phy_dreamer on X](https://x.com/Nil_phy_dreamer/status/2133228355629498485)
- This guide is an independent reimplementation; no repository was linked from the post.
