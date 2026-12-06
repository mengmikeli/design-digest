# Design Digest

A dark reader for a design-craft collection: reports, a searchable library, and a liked list.

Live site: https://x.tasteful.work

```bash
LEDGER=/path/to/ledger.json ./start.sh
./scripts/deploy.sh --no-seed
```

Wrangler needs `CLOUDFLARE_ACCOUNT_ID`. Copy `.env.example` to `.dev.vars` for a local Worker.

## Third-party notices

The halftone field (`public/halftone.js`) is a WebGL2 port of the free Halftone component by uibrik (https://uibrik.com/components/halftone), free for personal and commercial use. It includes 3D simplex noise by Ian McEwan (Ashima Arts) and Stefan Gustavson, MIT (https://github.com/stegu/webgl-noise), and a hash by David Hoskins, MIT (https://www.shadertoy.com/view/4djSRW).

The card and top-bar rim (`public/glass.js`, glass section of `public/theme.css`) follows the GlassCard of Liquid Glass UI by Bilal Abdullah Gürşen (https://github.com/bilalgursen/liquid-glass), MIT. That kit draws the effect in WebGL2; this site reimplements the rim as an SVG displacement map through `backdrop-filter`. The tab indicator (`public/liquid.js`) takes the traveling lens from the same kit's tabs; the two-edge spring is this site's own. No code was copied.
