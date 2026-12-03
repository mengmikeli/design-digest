/*
 * Liquid glass, the refraction layer.
 *
 * Progressive enhancement over the frosted glass in theme.css. On Chromium with a
 * fine pointer and transparency allowed, the raised cards and the top bar in view
 * get a real lens: backdrop-filter: url(#filter), an SVG feDisplacementMap whose
 * displacement map is drawn here, procedurally, at the element's own size and corner
 * radius (no network, no image files). Everything else keeps the frost.
 *
 * It also sets --glass-light, the rim light direction, from the pointer (subtle).
 * Nothing here moves layout, and the page works without it.
 */
(function () {
  "use strict";
  if (window.__ddGlass) return;

  var doc = document.documentElement;
  var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
  var brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
  var chromium = brands.length
    ? brands.some(function (b) { return /Chromium/i.test(b.brand); })
    : /Chrome\/\d+/.test(navigator.userAgent) && !/Edge?\//.test(navigator.userAgent);
  var hasBackdrop = !!(window.CSS && CSS.supports && CSS.supports("backdrop-filter", "blur(1px)"));
  var reducedMotion = mq("(prefers-reduced-motion: reduce)");

  var state = { enabled: false, lensed: 0, filters: 0, maps: 0, reason: "", mapMs: 0 };
  window.__ddGlass = state;

  /* ---- pointer light (frost and lens both use the rim) ---- */
  if (!reducedMotion && mq("(pointer: fine)")) {
    var lx = 0.5, ly = 0.3, queued = false, angle = 160;
    window.addEventListener("pointermove", function (e) {
      lx = e.clientX / Math.max(1, window.innerWidth);
      ly = e.clientY / Math.max(1, window.innerHeight);
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        /* 140 to 180 degrees: the light drifts a little toward the pointer */
        var a = Math.round(140 + lx * 30 + ly * 10);
        if (a !== angle) { angle = a; doc.style.setProperty("--glass-light", a + "deg"); }
      });
    }, { passive: true });
  }

  /* ---- lens support gate ---- */
  if (!chromium) { state.reason = "not-chromium"; return; }
  if (!hasBackdrop) { state.reason = "no-backdrop-filter"; return; }
  if (mq("(prefers-reduced-transparency: reduce)")) { state.reason = "reduced-transparency"; return; }
  if (mq("(pointer: coarse)")) { state.reason = "coarse-pointer"; return; }
  if (window.innerWidth <= 640) { state.reason = "small-screen"; return; }

  var SELECTOR = ".report-card, .liked-card, .taught, .empty-state, .glass-2, .topbar-inner, .glass-3";
  var MAX_LENSED = 6;       /* hard cap on lensed elements at once */
  var BEZEL = 30;           /* px of edge that bends */
  var SHIFT = 9;            /* max sample shift in px at the very edge; keeps SHIFT*2/BEZEL < 0.65 so the rim stays monotonic (no smear) */
  var DISPERSION = 0.07;    /* channel scale spread; top bar only */
  var NS = "http://www.w3.org/2000/svg";

  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  var defs = document.createElementNS(NS, "defs");
  svg.appendChild(defs);

  var cache = new Map();    /* key -> { id, node } */
  var lensedEls = new Map();/* element -> key */
  var seq = 0;

  /* Displacement map: inside a rounded rect of w x h, radius r. Red/green carry the
     inward unit normal scaled by a lens profile that is strongest at the edge and
     eases to zero BEZEL px in. 128 = no shift. Drawn at half size and stretched. */
  function drawMap(w, h, r) {
    var t0 = performance.now();
    var k = 0.5;
    var W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
    var c = document.createElement("canvas");
    c.width = W; c.height = H;
    var g = c.getContext("2d");
    var img = g.createImageData(W, H);
    var d = img.data;
    var hx = w / 2, hy = h / 2;
    var rr = Math.min(r, hx, hy);
    var bz = Math.min(BEZEL, Math.min(w, h) / 2);
    for (var j = 0; j < H; j++) {
      var py = (j + 0.5) / k - hy;
      for (var i = 0; i < W; i++) {
        var px = (i + 0.5) / k - hx;
        var qx = Math.abs(px) - (hx - rr);
        var qy = Math.abs(py) - (hy - rr);
        var ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        var len = Math.sqrt(ox * ox + oy * oy);
        var depth = -(len + Math.min(Math.max(qx, qy), 0) - rr); /* px inside the edge */
        var nx = 0, ny = 0, m = 0;
        if (depth < bz) {
          if (len > 0) { nx = ox / len; ny = oy / len; }
          else if (qx > qy) { nx = 1; } else { ny = 1; }
          nx *= px < 0 ? 1 : -1;      /* inward = opposite the outward normal */
          ny *= py < 0 ? 1 : -1;
          var u = Math.max(0, 1 - Math.max(depth, 0) / bz);
          m = u * u;                   /* convex lens: strongest at the rim, calm inside */
        }
        var o = (j * W + i) * 4;
        d[o] = Math.round(127.5 + 127.5 * m * nx);
        d[o + 1] = Math.round(127.5 + 127.5 * m * ny);
        d[o + 2] = 128;
        d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    state.maps++;
    state.mapMs = Math.round((performance.now() - t0) * 10) / 10;
    return c.toDataURL("image/png");
  }

  function el(name, attrs) {
    var n = document.createElementNS(NS, name);
    for (var a in attrs) n.setAttribute(a, attrs[a]);
    return n;
  }

  function buildFilter(id, w, h, r, dispersed) {
    var f = el("filter", { id: id, x: "0", y: "0", width: String(w), height: String(h), filterUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
    var im = el("feImage", { x: "0", y: "0", width: String(w), height: String(h), preserveAspectRatio: "none", result: "map" });
    var uri = drawMap(w, h, r);
    im.setAttribute("href", uri);
    im.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", uri);
    f.appendChild(im);
    var S = SHIFT * 2;
    if (!dispersed) {
      f.appendChild(el("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: String(S), xChannelSelector: "R", yChannelSelector: "G" }));
    } else {
      /* red bends least, blue most: a thin colored fringe at the rim */
      var ch = [["R", 1 - DISPERSION, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"], ["G", 1, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"], ["B", 1 + DISPERSION, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"]];
      ch.forEach(function (c) {
        f.appendChild(el("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: String(S * c[1]), xChannelSelector: "R", yChannelSelector: "G", result: "d" + c[0] }));
        f.appendChild(el("feColorMatrix", { in: "d" + c[0], type: "matrix", values: c[2], result: "c" + c[0] }));
      });
      f.appendChild(el("feComposite", { in: "cR", in2: "cG", operator: "arithmetic", k1: "0", k2: "1", k3: "1", k4: "0", result: "rg" }));
      f.appendChild(el("feComposite", { in: "rg", in2: "cB", operator: "arithmetic", k1: "0", k2: "1", k3: "1", k4: "0" }));
    }
    return f;
  }

  function lensFor(node) {
    var r = node.getBoundingClientRect();
    var w = Math.round(r.width), h = Math.round(r.height);
    if (w < 80 || h < 40) return null;
    var radius = parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0;
    radius = Math.round(radius);
    var dispersed = node.classList.contains("topbar-inner") || node.classList.contains("glass-3");
    var key = w + "x" + h + "r" + radius + (dispersed ? "d" : "");
    var hit = cache.get(key);
    if (!hit) {
      var id = "dd-lens-" + (++seq);
      var f = buildFilter(id, w, h, radius, dispersed);
      defs.appendChild(f);
      hit = { id: id, node: f };
      cache.set(key, hit);
      state.filters = cache.size;
    }
    return { key: key, id: hit.id };
  }

  function apply(node) {
    var l = lensFor(node);
    if (!l) return release(node);
    if (lensedEls.get(node) === l.key) return;
    node.style.setProperty("--lens", "url(#" + l.id + ")");
    node.classList.add("is-lensed");
    lensedEls.set(node, l.key);
  }
  function release(node) {
    if (!lensedEls.has(node)) return;
    node.classList.remove("is-lensed");
    node.style.removeProperty("--lens");
    lensedEls.delete(node);
  }
  function sweep() {
    var used = {};
    lensedEls.forEach(function (key) { used[key] = true; });
    cache.forEach(function (v, key) {
      if (!used[key]) { if (v.node.parentNode) v.node.parentNode.removeChild(v.node); cache["delete"](key); }
    });
    state.filters = cache.size;
    state.lensed = lensedEls.size;
  }

  /* ---- which elements get the lens: those near the viewport, nearest first ---- */
  var scheduled = false;
  function schedule() {
    if (scheduled || !state.enabled) return;
    scheduled = true;
    (window.requestIdleCallback || function (f) { return setTimeout(f, 60); })(refresh);
  }
  function refresh() {
    scheduled = false;
    if (!state.enabled) return;
    var vh = window.innerHeight, mid = vh / 2, margin = vh * 0.35;
    var cand = [];
    document.querySelectorAll(SELECTOR).forEach(function (n) {
      if (n.closest(".glass-2 .glass-2, .glass-2 .liked-card, .glass-2 .report-card")) return;
      var r = n.getBoundingClientRect();
      if (r.width === 0 || r.bottom < -margin || r.top > vh + margin) return;
      var top = n.classList.contains("topbar-inner") ? -1e6 : 0;
      cand.push({ n: n, d: top + Math.abs((r.top + r.bottom) / 2 - mid) });
    });
    cand.sort(function (a, b) { return a.d - b.d; });
    var keep = new Set(cand.slice(0, MAX_LENSED).map(function (c) { return c.n; }));
    Array.from(lensedEls.keys()).forEach(function (n) { if (!keep.has(n)) release(n); });
    keep.forEach(apply);
    sweep();
  }

  function enable() {
    if (state.enabled) return;
    state.enabled = true;
    state.reason = "";
    document.body.appendChild(svg);
    doc.classList.add("dd-lens");
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function (entries) {
        entries.forEach(function (e) { if (lensedEls.has(e.target)) lensedEls.set(e.target, ""); });
        schedule();
      });
      new MutationObserver(function () {
        document.querySelectorAll(SELECTOR).forEach(function (n) { if (!n.__ddRO) { n.__ddRO = true; ro.observe(n); } });
        schedule();
      }).observe(document.body, { childList: true, subtree: true });
      document.querySelectorAll(SELECTOR).forEach(function (n) { n.__ddRO = true; ro.observe(n); });
    }
    schedule();
  }
  function disable(reason) {
    if (!state.enabled) return;
    state.enabled = false;
    state.reason = reason;
    Array.from(lensedEls.keys()).forEach(release);
    sweep();
    doc.classList.remove("dd-lens");
  }
  state.disable = disable;
  state.enable = enable;
  state.refresh = refresh;

  /* Step down when the field renderer reports it is struggling, or the user
     changes the system setting while the page is open. */
  var tm = window.matchMedia("(prefers-reduced-transparency: reduce)");
  if (tm.addEventListener) tm.addEventListener("change", function (e) { e.matches ? disable("reduced-transparency") : enable(); });
  setInterval(function () {
    var h = window.__halftone;
    if (state.stepDown !== false && h && h.quality < 1 && state.enabled) disable("field-step-down");
  }, 2000);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enable);
  else enable();
})();
