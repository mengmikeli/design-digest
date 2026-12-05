# Implementation guides

Agent-readable markdown guides for visual and UI effects, written to be implemented as-is: what it looks like, prerequisites, complete code, tunable parameters, accessibility and performance notes, and source credit.

Site index: https://x.tasteful.work/llms.txt

- [Swipe-to-dismiss with friction instead of a hard stop](https://x.tasteful.work/effects/friction-swipe-dismiss.md): A toast or sheet that can be dragged the wrong way but resists more and more, then stops, instead of refusing to move. (piece W9)
- [Animated halftone dot field background (WebGL2)](https://x.tasteful.work/effects/halftone-background.md): A full-screen field of dots whose size and brightness follow slowly drifting noise ribbons, drawn in one fragment shader.
- [Bigger elements move slower, farther moves take longer](https://x.tasteful.work/effects/heavy-things-move-slower.md): A timing rule for UI motion: scale duration with an element's size and its travel distance so motion feels physically plausible. (piece W8)
- [Hold-to-delete button with a filling progress bar](https://x.tasteful.work/effects/hold-to-delete.md): A destructive button that only fires after you hold it for about a second, with a red fill and a countdown that drains if you let go early. (piece D1205-W2)
- [img-auto-parallax, a drop-in image with on-device depth](https://x.tasteful.work/effects/img-auto-parallax.md): Replace an <img> with a web component that estimates depth on the device and animates the photo with parallax and optional depth of field. (piece D1201-W5) Repo: https://github.com/antfu/img-auto-parallax
- [Frosted "liquid glass" surfaces in three tiers (CSS only)](https://x.tasteful.work/effects/liquid-glass-surfaces.md): The glass material used on this site: frosted tiers (blur, tint, highlight), a crisp light line inside the rim, an optional liquid rim lens (an SVG displacement map that pulls the background toward the centre at the edge), a liquid glass tab indicator that stretches, squashes and settles on a spring, and the same liquid motion on filter rows, buttons, cards and the bar that holds the tabs, with fallbacks.
- [Magnetic bento hover with CSS anchor positioning](https://x.tasteful.work/effects/magnetic-bento-hover.md): One indicator element glides between grid cells as you hover them, positioned by CSS anchor positioning with no JavaScript. (piece W1)
- [Origin-aware popover and menu animations](https://x.tasteful.work/effects/origin-aware-animations.md): Make dropdowns, popovers and menus scale from the element that opened them, not from their own center. (piece W7)
- [Type wound along a turning torus knot](https://x.tasteful.work/effects/torus-knot-type.md): Lines of text laid along a 3D torus knot that slowly turns, with near glyphs bright and far glyphs faded, and a few words set as coloured label chips. (piece D1206-G2)
