# Design system

Taste the checker cannot score. Tokens and the markup bans live in `public/theme.css` and `scripts/check-public.mjs`.

- A hairline is the edge of a container. Between rows, separate with space, then a well, then a hover plate. A line across glass reads as a sticker.
- Glass is for a few large surfaces over the field. Library cards stay a tint and a rim: no blur, no lens. Buttons, hearts, the copy-link control, and the sign-in pill stay solid. Do not animate blur. Do not put opacity on an ancestor of glass; that punches the glass out of the field.
- The tab pill is the only second sheet of glass, and only because the bar's frost sits on `.topbar-inner::before`. An element with `backdrop-filter` is a backdrop root, so a pill inside the bar itself would see the bar, not the field.
- Motion is transform and opacity, with a small overshoot. If a spring rings or crawls under a pixel, damp it. Do not cover a bad spring with a second animation.
- The bar is the three tabs, icon and label. Report and weekly pages use the same bar as links. Sign-in is one solid pill at the end of the Liked filter row.
- Body text uses `--text-muted`. `--text-dim` is the floor for text a reader must see. Do not add a dimmer ink.
- Non-pill corners go R2 where `corner-shape` exists. Pills stay circular. An inner radius is the outer radius minus the inset, and not below `--radius-xs`.
- A new control is checked at 390px, with reduced motion, and with reduced transparency. If report pages use it, every report and weekly page gets the same markup.
