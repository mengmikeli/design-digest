/*
 * Liquid motion: the selection pills, the press squish on buttons, and the top bar's bounce.
 *
 * 1. Liquid groups. Any set of sibling options with a selected state gets one pill behind
 *    the selected option, moved as a liquid: its two edges are separate springs, the edge in
 *    the direction of travel is stiff and leads, the other is softer and follows, so the pill
 *    stretches while it travels; when the leading edge arrives it squashes and settles with a
 *    soft overshoot. A press squishes it. A group is declared in the markup:
 *      data-liquid-group="aria-selected"   the top bar tabs (glass pill, lensed on Chromium)
 *      data-liquid-group="aria-current"    the same bar on report pages (tabs are links; the pill glides on the next page)
 *      data-liquid-group="aria-pressed"    the filter rows (frosted pill, no lens)
 *    The pill follows the attribute (a MutationObserver), so clicks, keys, hash routes,
 *    back/forward, filter resets and the first paint all go through one path.
 * 2. Press. Standalone buttons and links (.heart, .pill-link, .load-more, sign-in)
 *    squish on press and spring back past rest on release; with a mouse they also swell a
 *    little on hover, elastically. A heart that becomes liked pops.
 * 3. Container bounce. The top bar breathes about its centre as the tab pill sets off: it
 *    expands a little (wider, slightly flatter), contracts past rest and settles, then takes a
 *    small symmetric squash when the pill lands. Scale only, no shift.
 *
 * Filter pills move by translate only; since v33 their width and height are laid out at the painted
 * size each frame, so the capsule ends stay circular (a sideways scale turns them into ellipses, and
 * the box snapping back to the new width at rest made the ends jump on the last frame). The tab pill
 * still moves by translate + scale: no layout work, no new lens map per frame
 * (glass.js builds maps from layout size). Reduced motion: pills jump, nothing bounces.
 *
 * The spring model is written for this site. The idea of a glass lens that travels between
 * options and swells while it moves comes from the tabs of Liquid Glass UI by Bilal Abdullah
 * Gursen (github.com/bilalgursen/liquid-glass, MIT); no code is copied.
 */
(function () {
  "use strict";
  if (window.__ddLiquid) return;

  var root = document.documentElement;
  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var fine = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine)") : { matches: true };
  var api = { groups: [], hold: false, running: false, presses: 0, cardPresses: 0, bounces: 0 };
  window.__ddLiquid = api;
  root.classList.add("dd-liquid");

  /* ---- tunables ------------------------------------------------------------------ */
  var LEAD_ZETA = 0.64;       /* pill leading edge: stiff, one soft overshoot */
  var TRAIL_ZETA = 0.82;      /* pill trailing edge: soft, follows */
  var TRAIL_RATIO = 0.6;      /* trailing stiffness as a share of the leading one while travelling */
  var LAND_TRAIL = 1.0;       /* once the leading edge has landed the trailing edge closes in this stiff (x leading), critically damped */
  var BLEND = 0.12;           /* seconds over which the ending's spring changes are eased in */
  var HOME_BOOST = 1.4;       /* the turned-round leading edge glides in this much stiffer than it travelled */
  var SQUASH_ZETA = 0.5;      /* arrival squash damping (0.34 rang four or five times in the last half second) */
  var REST_PX = 0.1, REST_V = 2;   /* a pill is at rest within 0.1px and 2px/s: below that it is sub-pixel crawl, not motion */
  var MAX_STRETCH = 1.55;     /* the pill never gets wider than this x its resting width */
  var STRETCH_THIN = 0.22;    /* height lost per unit of stretch */
  var SQUASH_Q = 10;          /* arrival impulse: squash velocity per (arrival px/s / pill width) */
  var PRESS_X = 0.035, PRESS_Y = 0.09;            /* pill press squish */

  var BTN_PRESS_X = 0.04, BTN_PRESS_Y = 0.10;     /* button press squish (x, y share) */
  var BTN_HOVER = 0.03;                           /* button hover swell */
  var BTN_RELEASE_ZETA = 0.36;                    /* release springs past rest: about 30% back */
  var HEART_POP = 22;                             /* a new like: outward kick, press units/s */

  var BAR_OMEGA = 15, BAR_ZETA = 0.5;             /* top bar breathing spring: expands, contracts past rest (~30%), settles in ~0.75s */
  var BAR_KICK = 24;                              /* expand velocity at a full-width tab jump (peak e = ~1) */
  var BAR_STRETCH = 0.018, BAR_THIN = 0.025;      /* bar scale at e = 1: 1.8% wider, 2.5% flatter; past rest it is narrower and taller */
  var BAR_LAND = 0.45, BAR_SQUASH_Y = 0.03;       /* landing squash: share of the pill's, and its depth (symmetric too) */

  function tokenMs(name, fallback) {
    var v = parseFloat(getComputedStyle(root).getPropertyValue(name));
    return v > 0 ? v : fallback;
  }
  var cfg;
  function readTokens() {
    var T = tokenMs("--dur-tab", 520) / 1000;
    var TP = tokenMs("--dur-tab-press", 160) / 1000;
    var wl = 4.6 / (LEAD_ZETA * T);
    cfg = { wl: wl, wt: wl * TRAIL_RATIO, wq: 22, zq: SQUASH_ZETA, wp: 4.6 / (0.7 * TP), zp: 0.7 };
  }
  readTokens();

  /* analytic damped spring; s = {x, v} */
  function spring(s, target, omega, zeta, dt) {
    var d = s.x - target, e, c, n;
    if (zeta >= 0.9995) {
      var b = s.v + omega * d;
      e = Math.exp(-omega * dt);
      s.x = target + (d + b * dt) * e;
      s.v = (s.v - omega * b * dt) * e;
    } else {
      var wd = omega * Math.sqrt(1 - zeta * zeta), zo = zeta * omega;
      var k = (s.v + zo * d) / wd;
      e = Math.exp(-zo * dt); c = Math.cos(wd * dt); n = Math.sin(wd * dt);
      s.x = target + e * (d * c + k * n);
      s.v = e * ((k * wd - zo * d) * c - (zo * k + d * wd) * n);
    }
  }
  function still(s, target, eps) { return Math.abs(s.x - target) < eps && Math.abs(s.v) < eps * 12; }

  /* ---- one frame loop for everything that moves ------------------------------------ */
  var active = new Set(), raf = 0, last = 0;
  function step(dt) {
    var wasRunning = api.running;
    var steps = Math.ceil(dt / 0.008), h = dt / steps;
    active.forEach(function (a) { if (a.step(dt, steps, h)) active["delete"](a); });
    api.running = active.size > 0;
    if (wasRunning && !api.running) {
      try { window.dispatchEvent(new Event("dd:liquid-idle")); } catch (e) {}
    }
    return !api.running;
  }
  function frame(t) {
    var dt = Math.min(0.034, (t - last) / 1000 || 0.016); last = t;
    if (api.hold) { raf = requestAnimationFrame(frame); return; }   /* tests step it by hand */
    if (step(dt)) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
  }
  function wake(a) {
    active.add(a); api.running = true;
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  api.advance = function (dt) { return step(dt); };
  api.handoff = function () {
    var did = false;
    api.groups.forEach(function (g) { if (g.initHandoff && g.initHandoff()) did = true; });
    return did;
  };
  document.addEventListener("prerenderingchange", function () {
    requestAnimationFrame(function () { api.handoff(); });
  });

  /* ---- 3. container bounce (the top bar) ------------------------------------------ */
  function Bounce(el) {
    /* symmetric: scale about the centre only, no shift. e > 0 is expanded (wider, flatter),
       e < 0 is the contraction past rest (narrower, taller). */
    var B = { x: 0, v: 0 }, S = { x: 0, v: 0 };
    var self = { el: el, peak: 0, trough: 0 };
    function paint() {
      var e = Math.max(-1.3, Math.min(1.3, B.x)), s = Math.max(-1, Math.min(1.5, S.x));
      if (Math.abs(e) < 0.0005 && Math.abs(s) < 0.0005) { el.style.transform = ""; el.style.willChange = ""; return; }
      var sx = (1 + BAR_STRETCH * e) * (1 + 0.3 * BAR_SQUASH_Y * s);
      var sy = (1 - BAR_THIN * e) * (1 - BAR_SQUASH_Y * s);
      el.style.transform = "scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
      if (e > self.peak) self.peak = e;
      if (e < self.trough) self.trough = e;
    }
    self.step = function (dt, steps, h) {
      for (var i = 0; i < steps; i++) { spring(B, 0, BAR_OMEGA, BAR_ZETA, h); spring(S, 0, 20, 0.4, h); }
      var rest = still(B, 0, 0.002) && still(S, 0, 0.002);
      if (rest) { B.x = B.v = S.x = S.v = 0; }
      paint();
      return rest;
    };
    self.kick = function (share) {
      if (reduce.matches) return;
      B.v += BAR_KICK * Math.max(0.35, Math.min(1, share)); api.bounces++;
      el.style.willChange = "transform"; wake(self);
    };
    self.land = function (q) { if (reduce.matches) return; S.v += BAR_LAND * q; el.style.willChange = "transform"; wake(self); };
    self.reset = function () { B.x = B.v = S.x = S.v = 0; paint(); el.style.willChange = ""; active["delete"](self); };
    self.exportState = function () { return { bx: B.x, bv: B.v, sx: S.x, sv: S.v }; };
    self.restoreState = function (st) {
      if (!st || reduce.matches) return;
      B.x = +st.bx || 0; B.v = +st.bv || 0; S.x = +st.sx || 0; S.v = +st.sv || 0;
      if (!still(B, 0, 0.002) || !still(S, 0, 0.002)) { el.style.willChange = "transform"; paint(); wake(self); }
    };
    return self;
  }

  /* ---- 1. liquid groups -------------------------------------------------------------- */
  function Group(box) {
    var attr = box.getAttribute("data-liquid-group") || "aria-pressed";
    /* aria-current: the same tab bar on report pages, where the tabs are links and Reports is the current one */
    var isNav = attr === "aria-current";
    var isTabs = attr === "aria-selected" || isNav;
    var itemSel = isNav ? "a.tab" : isTabs ? '[role="tab"]' : "button";
    var pill = (isTabs && box.querySelector(":scope > .tab-pill")) || box.querySelector(":scope > .lq-pill") || document.createElement("span");
    if (!pill.parentNode) {
      pill.className = isTabs ? "tab-pill lq-pill" : "lq-pill";
      pill.setAttribute("aria-hidden", "true");
      box.insertBefore(pill, box.firstChild);
    }
    box.classList.add("has-pill");
    var bar = isTabs && box.closest(".topbar-inner") ? Bounce(box.closest(".topbar-inner")) : null;

    var st = { box: box, attr: attr, isTabs: isTabs, moves: 0, frames: 0, snaps: 0, peakStretch: 1, peakSquash: 0, target: "", bar: bar };
    var L = { x: 0, v: 0 }, R = { x: 0, v: 0 }, Y = { x: 0, v: 0 }, Q = { x: 0, v: 0 }, P = { x: 0, v: 0 };
    var pressTarget = 0, goal = { l: 0, r: 0, w: 0, h: 0, top: 0 }, baseW = 0, baseH = 0;
    var dir = 1, placed = false, arrived = true, landT = 0, homeT = 0, selected = null, boxW = 0, slackL = 4, slackR = 4;

    /* will-change only while it moves: a promoted layer for a pill at rest is memory for nothing */
    function lift() { pill.style.willChange = "transform"; }
    function items() { return Array.prototype.filter.call(box.querySelectorAll(itemSel), function (b) { return b.parentNode === box; }); }
    function current() { return items().filter(function (b) { var v = b.getAttribute(attr); return v === "true" || (isNav && v === "page"); })[0] || null; }
    function measure(btn) {
      boxW = box.clientWidth;
      if (isTabs) {
        /* v34: the pill may overshoot into the bar's padding on both sides (it used to stop 4px left and
           padding - 2 right, which cut the bounce short when landing on Reports or Liked) */
        var pcs = getComputedStyle(box.parentNode);
        slackL = Math.max(0, parseFloat(pcs.paddingLeft) || 0);
        slackR = Math.max(0, parseFloat(pcs.paddingRight) || 0);
      }
      /* v34: sub-pixel geometry. offsetLeft/offsetWidth are rounded to whole pixels, so on desktop the tab
         pill was up to ~0.7px narrower than its tab and sat up to ~0.3px off; the hover outline (anchor
         positioning) follows the tab exactly. Measure the tab's painted box instead, in layout pixels. */
      var br = btn.getBoundingClientRect(), xr = box.getBoundingClientRect();
      var sc = box.offsetWidth && xr.width ? xr.width / box.offsetWidth : 1;   /* undo the bar's bounce scale */
      /* v50: the card-back status group is built while its face is turned away (rotateY 180deg), so its
         painted boxes are mirrored and the pill landed on the opposite option. Use layout offsets there. */
      var inFlip = !!(box.closest && box.closest(".sw-flip"));
      if (!inFlip && br.width > 0 && sc > 0) {
        goal.l = (br.left - xr.left) / sc - box.clientLeft; goal.w = br.width / sc;
        goal.top = (br.top - xr.top) / sc - box.clientTop; goal.h = br.height / sc;
      } else {
        goal.l = btn.offsetLeft; goal.w = btn.offsetWidth;
        goal.top = btn.offsetTop; goal.h = btn.offsetHeight;
      }
      goal.r = goal.l + goal.w;
    }
    function sizePill() {
      pill.style.width = goal.w + "px"; pill.style.height = goal.h + "px";
      baseW = goal.w; baseH = goal.h;
    }
    function paint() {
      /* options can differ in width: stretch is measured against the wider of the two ends */
      var w = Math.max(1, R.x - L.x), stretch = w / Math.max(baseW, goal.w, 1);
      var sx = w / baseW, sy = 1 - STRETCH_THIN * Math.max(0, stretch - 1);
      var q = Math.max(-1.2, Math.min(1.2, Q.x));
      sx *= 1 + 0.05 * q; sy *= 1 - 0.10 * q;
      var p = Math.max(-0.2, Math.min(1.2, P.x));
      sx *= 1 - PRESS_X * p; sy *= 1 - PRESS_Y * p;
      var cx = L.x + (w - w * (1 - PRESS_X * p)) / 2;
      /* the squash widens it too: keep the right edge inside the rim as well */
      var maxR = boxW + slackR;
      if (cx + baseW * sx > maxR && maxR > cx) sx = (maxR - cx) / baseW;
      /* v33: a filter pill's size is its layout box, not a scale. Scaling a capsule sideways turns its
         circular ends into ellipses, and because the box kept the previous option's width until the
         spring came to rest, the ends snapped back to circles on the final frame (All 41px -> Insight
         66px settled at scale 1.61, then jumped to 1). Laying the box out at the painted size keeps the
         ends circular and the rim an even 1px on every frame, and the last frame changes nothing.
         Same geometry as before: left edge at cx, width baseW * sx, height scaled about the middle.
         The tab pill keeps the transform scale: its options are equal in width, so it rests at scale 1
         with no snap, and it is lensed (glass.js rebuilds the lens map whenever its layout size changes). */
      {
        /* v34: the tab pill is laid out at its painted size too (v33 did this for filter pills), so a sideways
           scale never turns its circular ends into ellipses while it stretches or lands on a rounded width. */
        var pw = Math.max(1, baseW * sx), ph = Math.max(1, baseH * sy);
        var py = Y.x + (baseH - ph) / 2;
        var ws = pw.toFixed(2) + "px", hs = ph.toFixed(2) + "px";
        if (pill.style.width !== ws) pill.style.width = ws;
        if (pill.style.height !== hs) pill.style.height = hs;
        pill.style.transform = "translate3d(" + cx.toFixed(2) + "px," + py.toFixed(2) + "px,0)";
      }
      if (stretch > st.peakStretch) st.peakStretch = stretch;
      if (q > st.peakSquash) st.peakSquash = q;
    }
    function snap() {
      active["delete"](st);
      L.x = goal.l; R.x = goal.r; Y.x = goal.top; L.v = R.v = Y.v = Q.x = Q.v = P.x = P.v = 0; pressTarget = 0;
      sizePill(); paint();
      pill.style.willChange = "";             /* a snap mid-flight (resize, rotation) must not leave the layer promoted */
      if (bar) bar.reset();
      if (goal.w > 0) { pill.classList.add("is-placed"); placed = true; } else { pill.classList.remove("is-placed"); placed = false; }
      arrived = true; st.snaps++;
    }
    st.step = function (dt, steps, h) {
      st.frames++;
      var lead = dir > 0 ? R : L, trail = dir > 0 ? L : R;
      var lg = dir > 0 ? goal.r : goal.l, tg = dir > 0 ? goal.l : goal.r;
      var prevSide = Math.sign(lead.x - lg);
      /* The ending. While travelling: the two-edge spring. Once the leading edge has landed the trailing edge
         closes in stiffly and critically damped; once the overshoot has turned round the leading edge is
         critically damped too, so the last pixels are one monotonic glide instead of a 600ms sub-pixel crawl. */
      /* the changes are eased in over BLEND seconds, so the hand-over is not a kink in the velocity */
      var homing = arrived && (lead.x - lg) * lead.v <= 0;
      landT = arrived ? Math.min(BLEND, landT + dt) : 0;
      homeT = homing ? Math.min(BLEND, homeT + dt) : 0;
      var kl = landT / BLEND, kh = homeT / BLEND;
      var zl = LEAD_ZETA + (1 - LEAD_ZETA) * kh, wlead = cfg.wl * (1 + (HOME_BOOST - 1) * kh);
      var wtr = cfg.wt + (cfg.wl * LAND_TRAIL - cfg.wt) * kl, ztr = TRAIL_ZETA + (1 - TRAIL_ZETA) * kl;
      for (var i = 0; i < steps; i++) {
        spring(lead, lg, wlead, zl, h);
        spring(trail, tg, wtr, ztr, h);
        spring(Y, goal.top, cfg.wl, 0.8, h);
        spring(Q, 0, cfg.wq, cfg.zq, h);
        spring(P, pressTarget, cfg.wp, cfg.zp, h);
      }
      var vLead = Math.abs(lead.v);
      if (L.x < -slackL) { L.x = -slackL; if (L.v < 0) L.v = 0; }
      if (R.x > boxW + slackR) { R.x = boxW + slackR; if (R.v > 0) R.v = 0; }
      var maxW = Math.max(baseW, goal.w) * MAX_STRETCH, w = R.x - L.x;
      if (w > maxW) { var ex = w - maxW; if (dir > 0) L.x += ex; else R.x -= ex; }
      var side = Math.sign(lead.x - lg);
      if (!arrived && prevSide !== 0 && side !== prevSide) {
        arrived = true;
        var q = Math.min(60, vLead / Math.max(1, baseW) * SQUASH_Q);
        Q.v += q;
        if (bar) bar.land(q / 10);
      }
      paint();
      var rest = Math.abs(L.x - goal.l) < REST_PX && Math.abs(R.x - goal.r) < REST_PX && Math.abs(L.v) < REST_V && Math.abs(R.v) < REST_V &&
        Math.abs(Y.x - goal.top) < REST_PX && Math.abs(Y.v) < REST_V &&
        still(Q, 0, 0.004) && still(P, pressTarget, 0.004);
      if (rest) {
        L.x = goal.l; R.x = goal.r; Y.x = goal.top; Q.x = 0; P.x = pressTarget;
        if (Math.abs(goal.w - baseW) > 0.5 || Math.abs(goal.h - baseH) > 0.5) sizePill();
        paint();
        pill.style.willChange = "";
      }
      return rest;
    };
    function moveTo(btn) {
      if (!btn) { selected = null; pill.classList.remove("is-placed"); placed = false; return; }
      var wasSelected = selected, wasGoal = { l: goal.l, r: goal.r, top: goal.top };
      selected = btn; st.target = btn.getAttribute("data-tab") || btn.textContent.trim();
      measure(btn);
      /* v55: the click that follows a press must not restart a glide that already began on pointerdown. */
      if (btn === wasSelected && placed && !arrived && !reduce.matches &&
          Math.abs(wasGoal.l - goal.l) < 0.5 && Math.abs(wasGoal.r - goal.r) < 0.5 && Math.abs(wasGoal.top - goal.top) < 0.5) return;
      if (goal.w === 0) { pill.classList.remove("is-placed"); placed = false; return; }
      if (!placed || reduce.matches || document.visibilityState === "hidden") { snap(); return; }
      var toC = (goal.l + goal.r) / 2, fromC = (L.x + R.x) / 2;
      if (Math.abs(toC - fromC) < 0.5 && Math.abs(goal.w - (R.x - L.x)) < 0.5 && Math.abs(goal.top - Y.x) < 0.5) return;
      dir = toC >= fromC ? 1 : -1;
      arrived = false; landT = 0; homeT = 0; st.moves++;
      var kick = Math.abs(toC - fromC) / Math.max(1, boxW * 0.5);
      /* v35: no hold. Same-page tab switches no longer run a view transition, so the spring starts on the
         next frame and the whole bounce is live. */
      if (bar) bar.kick(kick);
      lift(); wake(st);
    }
    st.moveTo = moveTo;
    st.sync = function () {
      var b = current();
      if (isTabs && press && !press.dragged && press.btn && b !== press.btn) return;
      if (b !== selected) moveTo(b);
    };
    st.remeasure = function () {
      var b = current();
      /* v53: fonts, the owner check and late layout used to snap the tab pill. When that landed
         just as the pill started gliding into or out of Review, the glide jumped to its end. */
      if (isTabs && press && !press.dragged && press.btn) b = press.btn;
      if (isTabs && b && placed && !arrived && !reduce.matches) { selected = b; moveTo(b); return; }
      selected = b; if (!b) { moveTo(null); return; } measure(b); snap();
    };

    new MutationObserver(function () { st.sync(); })
      .observe(box, { attributes: true, attributeFilter: [attr], subtree: true });

    /* tabs: start on the click itself, ahead of the view transition's callback */
    if (isTabs && !isNav) box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(itemSel);
      if (b && b.parentNode === box) moveTo(b);
    }, true);

    /* v55: the pill used to wait for click, so on touch it sat still through the press and the
       panel (and the tap highlight) changed first. Start the glide on pointerdown for every tab,
       including the report-page links. A press that turns into a drag or scroll puts the pill back
       and swallows the click so the tab does not switch. */
    if (isTabs) {
      var press = null;
      var suppressClick = false;
      function tabFrom(e) {
        var b = e.target && e.target.closest && e.target.closest(itemSel);
        return b && b.parentNode === box ? b : null;
      }
      function revertPress() {
        if (!press) return;
        press = null;
        suppressClick = true;
        var b = current();
        if (b) moveTo(b);
      }
      box.addEventListener("pointerdown", function (e) {
        if (e.button != null && e.button !== 0) return;
        if (e.isPrimary === false) return;
        var b = tabFrom(e);
        suppressClick = false;
        if (!b) { press = null; return; }
        press = { id: e.pointerId, x: e.clientX, y: e.clientY, btn: b, dragged: false };
        if (b !== current()) moveTo(b);
      });
      window.addEventListener("pointermove", function (e) {
        if (!press || e.pointerId !== press.id || press.dragged) return;
        var dx = e.clientX - press.x, dy = e.clientY - press.y;
        if (dx * dx + dy * dy > 100) { press.dragged = true; revertPress(); }
      }, { passive: true });
      window.addEventListener("pointerup", function (e) {
        if (!press || e.pointerId !== press.id) return;
        var dragged = press.dragged;
        var btn = press.btn;
        press = null;
        if (dragged) { suppressClick = true; return; }
        var up = document.elementFromPoint(e.clientX, e.clientY);
        var on = up && up.closest && up.closest(itemSel);
        if (on !== btn) {
          suppressClick = true;
          var b = current();
          if (b) moveTo(b);
        }
      }, { passive: true });
      window.addEventListener("pointercancel", function (e) {
        if (!press || (e.pointerId != null && e.pointerId !== press.id)) return;
        revertPress();
      }, { passive: true });
      box.addEventListener("keydown", function () { suppressClick = false; });
      box.addEventListener("click", function (e) {
        if (suppressClick) {
          suppressClick = false;
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        /* v61: carry the live pill spring and bar bounce across report -> home navigation
           so the pill finishes one continuous glide instead of jumping back and replaying. */
        if (isNav && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          var targetLink = tabFrom(e);
          if (targetLink) {
            var toTab = targetLink.getAttribute("data-tab") || "";
            var curLink = current();
            var fromTab = curLink ? (curLink.getAttribute("data-tab") || "") : "";
            var saveHandoff = function () {
              try {
                sessionStorage.setItem("dd-pill-handoff", JSON.stringify({
                  from: fromTab, to: toTab,
                  L: { x: L.x, v: L.v }, R: { x: R.x, v: R.v },
                  Y: { x: Y.x, v: Y.v }, Q: { x: Q.x, v: Q.v }, P: { x: P.x, v: P.v },
                  dir: dir, arrived: arrived, landT: landT, homeT: homeT,
                  boxW: boxW || box.clientWidth,
                  bar: bar ? bar.exportState() : null,
                  ts: Date.now()
                }));
              } catch (err) {}
            };
            saveHandoff();
            window.addEventListener("pageswap", saveHandoff, { once: true });
            window.addEventListener("pagehide", saveHandoff, { once: true });
          }
        }
      }, true);
    }

    function release() { if (pressTarget) { pressTarget = 0; if (!reduce.matches && placed) lift(); wake(st); } }
    box.addEventListener("pointerdown", function (e) {
      var b = e.target.closest && e.target.closest(itemSel);
      if (reduce.matches || !placed || !b || b.parentNode !== box) return;
      pressTarget = 1; lift(); wake(st);
    });
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("pointercancel", release, { passive: true });
    box.addEventListener("dragstart", release);

    /* tabs keyboard: roving focus with arrows, Home and End (activation follows focus) */
    if (isTabs && !isNav) box.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k !== "ArrowRight" && k !== "ArrowLeft" && k !== "Home" && k !== "End") return;
      var list = items().filter(function (b) { return b.offsetParent !== null; }), i = list.indexOf(document.activeElement);
      if (i < 0) return;
      var n = k === "Home" ? 0 : k === "End" ? list.length - 1 : (i + (k === "ArrowRight" ? 1 : -1) + list.length) % list.length;
      e.preventDefault(); list[n].focus(); list[n].click();
    });

    /* resize, fonts, zoom, a hidden panel becoming visible: re-measure and jump */
    if (window.ResizeObserver) new ResizeObserver(function () { st.remeasure(); }).observe(box);
    /* v50: the box can keep its width while the selected option changes size. The Review tab is
       hidden until /api/me says owner, so on first load the equal-width tabs (and the Reports pill)
       are measured across three tabs, then shrink when Review appears. The container does not
       resize, so watch each option, and the Reports "New" badge, and snap the pill to the new box. */
    if (window.ResizeObserver) {
      var itemRO = new ResizeObserver(function () { if (selected) st.remeasure(); });
      var watchItems = function () {
        items().forEach(function (b) {
          if (b.__ddItemRO) return;
          b.__ddItemRO = true;
          itemRO.observe(b);
        });
        box.querySelectorAll(".tab-badge").forEach(function (b) {
          if (b.__ddItemRO) return;
          b.__ddItemRO = true;
          itemRO.observe(b);
        });
      };
      watchItems();
      new MutationObserver(watchItems).observe(box, { childList: true, subtree: true });
    }
    /* v61: restore an in-flight pill spring from a report page, or glide once from Reports. */
    st.initHandoff = function () {
      if (!isTabs || isNav || document.prerendering) return false;
      var h = null;
      try {
        var raw = sessionStorage.getItem("dd-pill-handoff");
        if (raw) { sessionStorage.removeItem("dd-pill-handoff"); h = JSON.parse(raw); }
      } catch (err) {}
      var viaFrom = window.__ddViaReportFrom || "";
      window.__ddViaReportFrom = "";
      var b = current();
      if (!b || reduce.matches) return false;
      var toTab = b.getAttribute("data-tab") || "";
      if (h && h.to === toTab && Date.now() - (h.ts || 0) < 2000) {
        selected = b; st.target = toTab;
        measure(b);
        if (goal.w <= 0) return false;
        sizePill();
        var scaleX = (h.boxW && boxW && Math.abs(boxW - h.boxW) > 1) ? (boxW / h.boxW) : 1;
        L.x = (h.L ? +h.L.x : goal.l) * scaleX; L.v = (h.L ? +h.L.v : 0) * scaleX;
        R.x = (h.R ? +h.R.x : goal.r) * scaleX; R.v = (h.R ? +h.R.v : 0) * scaleX;
        Y.x = h.Y ? +h.Y.x : goal.top; Y.v = h.Y ? +h.Y.v : 0;
        Q.x = h.Q ? +h.Q.x : 0; Q.v = h.Q ? +h.Q.v : 0;
        P.x = h.P ? +h.P.x : 0; P.v = h.P ? +h.P.v : 0;
        dir = h.dir || (goal.l >= L.x ? 1 : -1);
        arrived = !!h.arrived; landT = +h.landT || 0; homeT = +h.homeT || 0;
        pill.classList.add("is-placed"); placed = true;
        if (bar && h.bar) bar.restoreState(h.bar);
        var atGoal = Math.abs(L.x - goal.l) < REST_PX && Math.abs(R.x - goal.r) < REST_PX &&
                     Math.abs(L.v) < REST_V && Math.abs(R.v) < REST_V &&
                     still(Q, 0, 0.004) && still(P, 0, 0.004);
        if (atGoal) { snap(); return true; }
        /* Advance forward slightly for elapsed navigation time so motion feels continuous */
        var dt = Math.max(0, Math.min(0.12, (Date.now() - (h.ts || 0)) / 1000));
        if (dt > 0.004) {
          var steps = Math.max(1, Math.ceil(dt / (1 / 120)));
          st.step(dt, steps, dt / steps);
        } else {
          paint();
        }
        lift(); wake(st);
        return true;
      }
      if (viaFrom && viaFrom !== toTab) {
        var fromBtn = box.querySelector('[data-tab="' + viaFrom + '"]');
        if (fromBtn && fromBtn !== b) {
          selected = fromBtn;
          measure(fromBtn);
          if (goal.w > 0) {
            snap();
            moveTo(b);
            return true;
          }
        }
      }
      return false;
    };
    return st;
  }

  /* ---- 2. press and hover on standalone controls & cards (v57) ------------------------ */
  var PRESS_SEL = ".heart, .pill-link, .load-more, .dd-auth a.btn-primary, .sw-pill:not(.sw-flipback-bar), .sw-act, .rv-pill, .rv-filters-toggle, .rv-edition-pill, .rv-toast-undo, .rv-sum-icon, .fb-btn, .fb-save, .fb-toggle";
  var CARD_SEL = "a.report-card, .liked-card, .lib-card";
  var INNER_INTERACTIVE = "button, input, textarea, select, summary, video, iframe";
  var CARD_PRESS_X = 0.012, CARD_PRESS_Y = 0.020, CARD_RELEASE_ZETA = 0.56;
  var presses = new WeakMap();
  function Press(el, isCard) {
    var isHeart = !isCard && el.classList.contains("heart");
    var P = { x: 0, v: 0 }, H = { x: 0, v: 0 }, pt = 0, ht = 0;
    var self = { el: el, isCard: !!isCard };
    el.classList.add(isCard ? "lq-card-press" : "lq-press");
    function paint() {
      var p = Math.max(-0.5, Math.min(1.2, P.x)), h = Math.max(-0.5, Math.min(1.5, H.x));
      if (Math.abs(p) < 0.0005 && Math.abs(h) < 0.0005) { el.style.transform = ""; return; }
      if (isCard) {
        var liftY = (el.matches && el.matches("a.report-card") ? -3 : -2) * h * (1 - Math.max(0, p));
        var csx = (1 + 0.003 * h) * (1 - CARD_PRESS_X * p);
        var csy = (1 + 0.003 * h) * (1 - CARD_PRESS_Y * p);
        el.style.transform = "translate3d(0," + liftY.toFixed(2) + "px,0) scale(" + csx.toFixed(4) + "," + csy.toFixed(4) + ")";
        return;
      }
      var s = 1 + (isHeart ? 0.015 : BTN_HOVER) * h;
      var px = isHeart ? 0.025 : BTN_PRESS_X;
      var py = isHeart ? 0.06 : BTN_PRESS_Y;
      el.style.transform = "scale(" + (s * (1 - px * p)).toFixed(4) + "," + (s * (1 - py * p)).toFixed(4) + ")";
    }
    self.step = function (dt, steps, h) {
      var relW = isCard ? 24 : 28;
      var relZ = isCard ? CARD_RELEASE_ZETA : (isHeart ? 0.88 : BTN_RELEASE_ZETA);
      for (var i = 0; i < steps; i++) {
        spring(P, pt, pt ? cfg.wp : relW, pt ? cfg.zp : relZ, h);
        spring(H, ht, isCard ? 18 : 16, isCard ? 0.60 : (isHeart ? 0.7 : 0.42), h);
      }
      var rest = still(P, pt, 0.002) && still(H, ht, 0.002);
      if (rest) { P.x = pt; P.v = 0; H.x = ht; H.v = 0; el.style.willChange = ""; }
      paint();
      return rest;
    };
    self.press = function (on) {
      if (pt === on) return;
      pt = on;
      if (on) { if (isCard) api.cardPresses++; else api.presses++; }
      el.style.willChange = "transform";
      wake(self);
    };
    self.hover = function (on) { if (ht === on) return; ht = on; el.style.willChange = "transform"; wake(self); };
    self.pop = function () { P.v -= HEART_POP; el.style.willChange = "transform"; wake(self); };
    return self;
  }
  function pressFor(target) {
    if (reduce.matches || !target || !target.closest) return null;
    var el = target.closest(PRESS_SEL);
    if (el && !el.disabled && !el.closest("[data-liquid-group]")) {
      var p = presses.get(el);
      if (!p) { p = Press(el, false); presses.set(el, p); }
      return p;
    }
    return null;
  }
  function cardFor(target) {
    if (reduce.matches || !target || !target.closest) return null;
    if (target.closest(PRESS_SEL) || target.closest(INNER_INTERACTIVE)) return null;
    var card = target.closest(CARD_SEL);
    if (!card || card.closest(".sw-card")) return null;
    var anchor = target.closest("a");
    if (anchor && anchor !== card) return null;
    var p = presses.get(card);
    if (!p) { p = Press(card, true); presses.set(card, p); }
    return p;
  }
  var down = null;
  function up() { if (down) { down.press(0); down = null; } }
  document.addEventListener("pointerdown", function (e) {
    if (e.button > 0) return;
    var p = pressFor(e.target) || cardFor(e.target);
    if (p) { down = p; p.press(1); }
  }, { passive: true });
  window.addEventListener("pointerup", up, { passive: true });
  window.addEventListener("pointercancel", up, { passive: true });
  document.addEventListener("dragstart", up);
  /* keyboard gets the same squish: Space and Enter on buttons, Enter on links */
  document.addEventListener("keydown", function (e) {
    if (e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
    var p = pressFor(e.target) || cardFor(e.target);
    if (!p || p.el !== e.target || (e.key === " " && p.el.tagName === "A")) return;
    down = p; p.press(1);
    if (p.el.tagName === "A" || e.key === "Enter") setTimeout(up, 90);
  });
  document.addEventListener("keyup", function (e) { if (e.key === " ") up(); });
  document.addEventListener("pointerover", function (e) {
    if (e.pointerType !== "mouse" || !fine.matches) return;
    var p = pressFor(e.target) || cardFor(e.target);
    if (p && !(e.relatedTarget && p.el.contains(e.relatedTarget))) p.hover(1);
  }, { passive: true });
  document.addEventListener("pointerout", function (e) {
    if (!e.target.closest) return;
    var el = e.target.closest(PRESS_SEL) || e.target.closest(CARD_SEL), p = el && presses.get(el);
    if (p && !(e.relatedTarget && el.contains(e.relatedTarget))) p.hover(0);
  }, { passive: true });
  /* Heart glyph spring + halo now runs on the icon itself via window.ddHeart (v36). */

  /* ---- start --------------------------------------------------------------------------- */
  var initStarted = false;
  function init() {
    if (initStarted) {
      scanGroups();
      var t = api.groups.filter(function (g) { return g.isTabs; })[0];
      if (t && !window.__ddTabs) {
        window.__ddTabs = t;
        t.advance = api.advance;
        Object.defineProperty(t, "hold", { get: function () { return api.hold; }, set: function (v) { api.hold = v; } });
        Object.defineProperty(t, "running", { get: function () { return active.has(t); } });
      }
      return;
    }
    initStarted = true;
    scanGroups();
    /* v50: /review builds card backs after load, and shows controls that start hidden. */
    if (window.MutationObserver) {
      new MutationObserver(function () { scanGroups(); }).observe(document.documentElement, { childList: true, subtree: true });
    }
    window.addEventListener("dd:owner", function () { remeasureSoon(); });
    var tabs = api.groups.filter(function (g) { return g.isTabs; })[0];
    if (tabs) {
      /* the v15 test hooks */
      window.__ddTabs = tabs;
      tabs.advance = api.advance;
      Object.defineProperty(tabs, "hold", { get: function () { return api.hold; }, set: function (v) { api.hold = v; } });
      Object.defineProperty(tabs, "running", { get: function () { return active.has(tabs); } });
    }
  }
  function pruneGroups() {
    for (var i = api.groups.length - 1; i >= 0; i--) {
      if (!api.groups[i].box || !api.groups[i].box.isConnected) {
        active["delete"](api.groups[i]);
        api.groups.splice(i, 1);
      }
    }
  }
  function scanGroups() {
    pruneGroups();
    document.querySelectorAll("[data-liquid-group]").forEach(function (box) {
      if (box.__ddLiquid) return;
      box.__ddLiquid = true;
      var g = Group(box);
      api.groups.push(g);
      if (!g.initHandoff || !g.initHandoff()) g.remeasure();
    });
  }
  api.scan = scanGroups;
  function remeasureAll() { pruneGroups(); api.groups.forEach(function (g) { g.remeasure(); }); }
  /* one re-measure per frame on resize and rotation (each re-measure reads layout for every group) */
  var remeasureQueued = false;
  function remeasureSoon() {
    if (remeasureQueued) return;
    remeasureQueued = true;
    requestAnimationFrame(function () { remeasureQueued = false; remeasureAll(); });
  }
  window.addEventListener("resize", remeasureSoon, { passive: true });
  window.addEventListener("orientationchange", remeasureSoon, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasureAll, function () {});
  if (reduce.addEventListener) reduce.addEventListener("change", function () {
    if (!reduce.matches) return;
    remeasureAll();
    active.forEach(function (a) { if (a.el) { a.el.style.transform = ""; a.el.style.transformOrigin = ""; } });
    active.clear();
  });
  api.remeasure = remeasureAll;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
    /* Start the cross-document handoff as soon as the top bar is parsed, before the rest of
       the home document loads or paints. */
    if (!document.prerendering && document.querySelector(".topbar .tab-pill")) {
      window.__ddLiquid.initEarly = true;
      init();
    }
  } else init();
/* ---- v31: hover glide (magnetic-bento-hover) --------------------------------------------
   One soft pill per tab bar (.tabs) and filter row (.filter-group). CSS anchor positioning
   ties it to whichever option is hovered or keyboard-focused (anchor-name in theme.css) and
   transitions its box, so it glides from option to option. This script only adds the pill and
   fades it in on enter and out on leave; a pill that was hidden lands in place (is-jump)
   instead of flying in from wherever it was last. Without anchor positioning nothing is added. */
(function () {
  if (!(window.CSS && CSS.supports && CSS.supports("anchor-name: --dd-a"))) return;
  var hoverable = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine)") : { matches: true };
  var touchHover = false;
  var OPTION = ".tab, .filter";
  function optionOf(node, box) {
    var el = node && node.closest ? node.closest(OPTION) : null;
    return el && el.parentElement === box ? el : null;
  }
  function setup(box) {
    if (box.__ddGlide) return;
    box.__ddGlide = true;
    var pill = document.createElement("span");
    pill.className = "dd-glide";
    pill.setAttribute("aria-hidden", "true");
    box.appendChild(pill);
    box.classList.add("has-glide");
    var hideTimer = 0;
    function current() {
      var hovered = null;
      if (!touchHover) {
        try { hovered = box.querySelector(":scope > :hover"); } catch (e) {}
        if (hovered && !hovered.matches(OPTION)) hovered = null;
      }
      if (hovered && isActiveTab(hovered)) hovered = null;
      if (hovered) return hovered;
      var focused = null;
      try { focused = box.querySelector(":scope > :focus-visible"); } catch (e) {}
      if (focused && isActiveTab(focused)) focused = null;
      return focused;
    }
    /* v35: on the tab bar the hover outline is not drawn on the tab that already holds the active pill
       (hovering it, or clicking a hovered tab, which becomes active), so the two never show as a double
       outline. Filter rows keep their own behaviour. */
    var glideTabs = box.classList.contains("tabs");
    var pressHidden = null;
    function isActiveTab(el) {
      if (!glideTabs || !el) return false;
      var v = el.getAttribute("aria-selected");
      if (v === "true") return true;
      return el.getAttribute("aria-current") === "page";
    }
    /* v34: a tab switch runs a view transition, and while it shows snapshots the real tabs are not
       hit-tested, so :hover drops and the hover outline collapsed to a point, faded out and then faded
       back in after the transition, out of step with the active pill. For the tab bar, remember the last
       hovered tab and, while a transition runs, keep the outline on that tab (its box pinned inline,
       since its anchor is gone). It fades only when the pointer really leaves. */
    var isTabBar = box.classList.contains("tabs");
    var lastHover = null, frozen = false, watch = 0;
    function pin() {
      if (frozen || !lastHover || lastHover.parentNode !== box) return;
      frozen = true;
      var lr = lastHover.getBoundingClientRect(), br = box.getBoundingClientRect();
      pill.style.left = (lr.left - br.left + box.scrollLeft - box.clientLeft) + "px";
      pill.style.top = (lr.top - br.top + box.scrollTop - box.clientTop) + "px";
      pill.style.width = lr.width + "px";
      pill.style.height = lr.height + "px";
      pill.classList.add("is-frozen", "is-on");
    }
    function unpin() {
      if (!frozen) return;
      frozen = false;
      pill.classList.add("is-jump");
      pill.classList.remove("is-frozen");
      pill.style.left = pill.style.top = pill.style.width = pill.style.height = "";
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (!frozen) pill.classList.remove("is-jump"); }); });
    }
    var px = -1, py = -1, ptype = "";
    document.addEventListener("pointermove", function (e) { px = e.clientX; py = e.clientY; ptype = e.pointerType; }, { passive: true, capture: true });
    document.addEventListener("pointerdown", function (e) { px = e.clientX; py = e.clientY; ptype = e.pointerType; }, { passive: true, capture: true });
    function pointerStillOn() {
      if (!lastHover || !lastHover.matches) return false;
      if (isActiveTab(lastHover)) return false;
      try { if (lastHover.matches(":hover")) return true; } catch (e) {}
      try { if (lastHover.matches(":focus-visible")) return true; } catch (e) {}
      /* after a view transition Chrome may not restore :hover until the pointer moves again, so fall
         back to the last known mouse position */
      if (ptype === "mouse" && px >= 0) {
        var r = lastHover.getBoundingClientRect();
        return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
      }
      return false;
    }
    function watchVT() {
      window.cancelAnimationFrame(watch);
      var tick = function () {
        if (document.activeViewTransition) { watch = window.requestAnimationFrame(tick); return; }
        if (pointerStillOn() || current()) { unpin(); sync(); }
        else { unpin(); pill.classList.remove("is-on"); lastHover = null; }
      };
      watch = window.requestAnimationFrame(tick);
    }
    function sync() {
      window.clearTimeout(hideTimer);
      if (isTabBar && document.activeViewTransition) {
        if (lastHover && pill.classList.contains("is-on")) { pin(); watchVT(); }
        return;
      }
      if (isTabBar && frozen) unpin();
      var cur = current();
      if (isTabBar && !cur && lastHover && pointerStillOn()) cur = lastHover;
      if (pressHidden) {
        if (cur === pressHidden && !isActiveTab(pressHidden)) cur = null;
        else pressHidden = null;
      }
      if (cur) lastHover = cur;
      if (cur) {
        if (!pill.classList.contains("is-on")) {
          pill.classList.add("is-jump");
          pill.classList.add("is-on");
          requestAnimationFrame(function () { requestAnimationFrame(function () { pill.classList.remove("is-jump"); }); });
        }
      } else {
        /* a short grace period so moving between neighbouring options never blinks */
        hideTimer = window.setTimeout(function () {
          if (isTabBar && document.activeViewTransition) { if (lastHover) { pin(); watchVT(); } return; }
          if (!current() && !(isTabBar && pointerStillOn())) { pill.classList.remove("is-on"); if (isTabBar) lastHover = null; }
        }, 40);
      }
    }
    /* A tap leaves :hover stuck on touch screens; ignore hover there until a real pointer moves. */
    box.addEventListener("pointerdown", function (ev) { touchHover = ev.pointerType === "touch"; });
    box.addEventListener("pointermove", function (ev) { if (ev.pointerType !== "touch" && touchHover) { touchHover = false; sync(); } });
    /* v35: pressing a tab that is not the active one: fade its hover outline out straight away, so the
       active pill slides into a clear slot instead of landing under a second outline. A press does not
       always end in a click (drag off), so restore it on release/cancel if the tab is still hovered. */
    box.addEventListener("pointerdown", function (ev) {
      if (!glideTabs || ev.button !== 0) return;
      var t = ev.target.closest && ev.target.closest(OPTION);
      if (!t || t.parentNode !== box || isActiveTab(t)) return;
      window.clearTimeout(hideTimer);
      pill.classList.remove("is-on");
      pressHidden = t;
    });
    var releasePress = function () { if (pressHidden) { pressHidden = null; window.setTimeout(sync, 0); } };
    window.addEventListener("pointerup", releasePress, { passive: true });
    window.addEventListener("pointercancel", releasePress, { passive: true });
    box.addEventListener("pointerover", sync);
    box.addEventListener("pointerout", sync);
    box.addEventListener("pointerleave", sync);
    box.addEventListener("focusin", sync);
    box.addEventListener("focusout", function () { window.setTimeout(sync, 0); });
    /* v35: a click (or keyboard) makes the hovered tab the active one without a pointer event, so
       re-check when the selection attributes change and fade the outline if it sits on the active tab. */
    if (glideTabs && window.MutationObserver) {
      new MutationObserver(sync).observe(box, { attributes: true, subtree: true, attributeFilter: ["aria-selected", "aria-current"] });
    }
  }
  function scan() { document.querySelectorAll(".tabs, .filter-group").forEach(setup); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scan); else scan();
})();

/* ---- v31: toast (toast-pause-on-hover, exit-faster-than-enter) --------------------------
   window.ddToast(text, isError) shows a small frosted confirmation. The progress bar's CSS
   animation is the timer: animationend dismisses the toast, and :hover / :focus-within pause
   the animation, so reading it never cuts it short. One toast is reused; a new message
   restarts the countdown. */
(function () {
  var toast = null, timer = null, textEl = null;
  var DURATION = 3200;
  function ensure() {
    if (toast) return;
    toast = document.createElement("div");
    toast.className = "dd-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.setAttribute("tabindex", "-1");
    var dot = document.createElement("span");
    dot.className = "dd-toast-dot";
    dot.setAttribute("aria-hidden", "true");
    textEl = document.createElement("span");
    textEl.className = "dd-toast-text";
    timer = document.createElement("span");
    timer.className = "dd-toast-timer";
    timer.setAttribute("aria-hidden", "true");
    toast.appendChild(dot);
    toast.appendChild(textEl);
    toast.appendChild(timer);
    timer.addEventListener("animationend", function (ev) {
      if (ev.target === timer) hide();
    });
    document.body.appendChild(toast);
  }
  function hide() {
    if (!toast) return;
    toast.classList.remove("is-visible");
    if (toast.contains(document.activeElement)) { try { document.activeElement.blur(); } catch (e) {} }
  }
  window.ddToast = function (text, isError) {
    if (!document.body) return;
    ensure();
    textEl.textContent = text;
    toast.classList.toggle("is-error", !!isError);
    toast.style.setProperty("--dd-toast-duration", (isError ? DURATION + 1600 : DURATION) + "ms");
    toast.classList.add("is-visible");
    timer.style.animation = "none";
    void timer.offsetWidth;
    timer.style.animation = "";
  };
  window.ddToastHide = hide;
})();

/* ---- v36: Heart glyph spring + halo + hold-to-mark ("For site") --------------------------
   Tap toggles Heart (glyph spring + center-out rose fill + faster-exit rose halo, quiet release
   on un-heart). Hold (~600ms, after 120ms threshold so quick taps never flash) fills the capsule
   left-to-right and toggles the owner's "For site" mark. Shift+Click / Shift+Enter / Shift+Space
   provides a keyboard equivalent. */
(function () {
  var HEART_D = "M12 21s-6.7-4.35-9.33-8.22C1.04 10.4 1.2 7.1 3.4 5.4 5.3 3.9 8 4.15 9.7 6.1L12 8.6l2.3-2.5C16 4.15 18.7 3.9 20.6 5.4c2.2 1.7 2.36 5 0.73 7.38C18.7 16.65 12 21 12 21z";
  var HOLD_DELAY = 120;
  var HOLD_FILL = 480;
  var MOVE_SLOP = 8;
  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

  function vibrate(pattern) {
    try {
      if (navigator && typeof navigator.vibrate === "function") navigator.vibrate(pattern);
    } catch (e) {}
  }

  function enhance(btn) {
    if (!btn || btn.__ddHeartEnhanced) return btn;
    btn.__ddHeartEnhanced = true;
    if (!btn.querySelector(".heart-fill")) {
      var fill = document.createElement("span");
      fill.className = "heart-fill";
      fill.setAttribute("aria-hidden", "true");
      btn.insertBefore(fill, btn.firstChild);
    }
    var icon = btn.querySelector("svg.heart-icon");
    if (icon) {
      var parent = icon.parentNode;
      if (!parent || !parent.classList || !parent.classList.contains("heart-glyph")) {
        var wrap = document.createElement("span");
        wrap.className = "heart-glyph";
        wrap.setAttribute("aria-hidden", "true");
        icon.parentNode.insertBefore(wrap, icon);
        wrap.appendChild(icon);
        var halo = document.createElement("span");
        halo.className = "heart-halo";
        halo.setAttribute("aria-hidden", "true");
        wrap.appendChild(halo);
      }
      var strokePath = icon.querySelector("path");
      if (strokePath && !strokePath.classList.contains("heart-stroke")) {
        strokePath.classList.add("heart-stroke");
        strokePath.setAttribute("fill", "none");
      }
      if (!icon.querySelector(".heart-fill-path")) {
        var fp = document.createElementNS("http://www.w3.org/2000/svg", "path");
        fp.setAttribute("class", "heart-fill-path");
        fp.setAttribute("d", (strokePath && strokePath.getAttribute("d")) || HEART_D);
        icon.insertBefore(fp, icon.firstChild);
      }
    }
    return btn;
  }

  /* 3-state stable-label-swap: Heart / Hearted / For site in one grid cell -> 0px shift. */
  function setLabel(label, liked, adopted) {
    if (!label) return;
    var stack = label.querySelector(".label-stack");
    if (!stack || stack.children.length < 3) {
      label.textContent = "";
      stack = document.createElement("span");
      stack.className = "label-stack";
      stack.setAttribute("aria-hidden", "true");
      ["Heart", "Hearted", "For site"].forEach(function (word) {
        var s = document.createElement("span");
        s.setAttribute("data-on", "false");
        s.textContent = word;
        stack.appendChild(s);
      });
      label.appendChild(stack);
    }
    var w = stack.children;
    w[0].setAttribute("data-on", !liked && !adopted ? "true" : "false");
    w[1].setAttribute("data-on", liked && !adopted ? "true" : "false");
    w[2].setAttribute("data-on", adopted ? "true" : "false");
  }

  function syncButton(btn, isLiked, isAdopted) {
    if (!btn) return;
    enhance(btn);
    var code = btn.dataset.code || "";
    btn.classList.toggle("is-liked", !!isLiked);
    btn.classList.toggle("is-adopted", !!isAdopted);
    btn.setAttribute("aria-pressed", isLiked ? "true" : "false");
    var stateLabel = isAdopted ? "Marked for site " : (isLiked ? "Hearted " : "Heart ");
    btn.setAttribute("aria-label", stateLabel + code);
    btn.setAttribute("aria-description", isAdopted
      ? "Hold or Shift-click to remove from site list"
      : "Hold or Shift-click to mark for our site");
    btn.title = isAdopted
      ? "Tap to heart · Hold to remove from site list"
      : "Tap to heart · Hold to mark for site";
    setLabel(btn.querySelector(".heart-label"), !!isLiked, !!isAdopted);
  }

  function animateLike(btn, nextLiked) {
    if (!btn) return;
    enhance(btn);
    if (nextLiked) vibrate(12);
    if (reduce.matches || document.hidden) return;
    btn.classList.remove("is-popping", "is-unliking");
    void btn.offsetWidth;
    clearTimeout(btn.__ddHeartAnimTimer);
    if (nextLiked) {
      btn.classList.add("is-popping");
      btn.__ddHeartAnimTimer = setTimeout(function () { btn.classList.remove("is-popping"); }, 460);
    } else {
      btn.classList.add("is-unliking");
      btn.__ddHeartAnimTimer = setTimeout(function () { btn.classList.remove("is-unliking"); }, 180);
    }
  }

  function animateAdopt(btn, nextAdopted) {
    if (!btn) return;
    enhance(btn);
    vibrate(nextAdopted ? [12, 36, 18] : 10);
    if (reduce.matches || document.hidden) return;
    btn.classList.remove("is-adopt-pop");
    void btn.offsetWidth;
    clearTimeout(btn.__ddAdoptAnimTimer);
    btn.classList.add("is-adopt-pop");
    btn.__ddAdoptAnimTimer = setTimeout(function () { btn.classList.remove("is-adopt-pop"); }, 360);
  }

  function isOwnerAllowed() {
    return !(window.DDOwner && typeof window.DDOwner.isOwner === "function") || window.DDOwner.isOwner();
  }

  function bindHold(rootEl, handlers) {
    if (!rootEl || rootEl.__ddHeartBound) return;
    rootEl.__ddHeartBound = true;
    var hold = null;

    function setFill(btn, ratio, drain) {
      var fill = btn && btn.querySelector(".heart-fill");
      if (!fill) return;
      btn.classList.toggle("is-draining", !!drain);
      fill.style.transform = "scaleX(" + Math.max(0, Math.min(1, ratio)).toFixed(4) + ")";
    }

    function stopHold(suppressIfActive) {
      if (!hold) return;
      var h = hold;
      hold = null;
      if (h.raf) cancelAnimationFrame(h.raf);
      if (h.active || h.completed) {
        if (suppressIfActive) h.btn.__ddSuppressNextClick = true;
        h.btn.classList.remove("is-holding", "is-unadopting");
        setFill(h.btn, 0, true);
      } else {
        setFill(h.btn, 0, false);
      }
    }

    function tick(now) {
      if (!hold) return;
      var elapsed = now - hold.startTime;
      if (!hold.active) {
        if (elapsed >= HOLD_DELAY) {
          hold.active = true;
          hold.btn.classList.add("is-holding");
          hold.btn.classList.toggle("is-unadopting", hold.btn.classList.contains("is-adopted"));
        } else {
          hold.raf = requestAnimationFrame(tick);
          return;
        }
      }
      var progress = Math.min(1, (elapsed - HOLD_DELAY) / HOLD_FILL);
      setFill(hold.btn, progress, false);
      if (progress >= 1) {
        var btn = hold.btn;
        hold.completed = true;
        btn.__ddSuppressNextClick = true;
        stopHold(true);
        if (handlers && typeof handlers.onAdopt === "function") handlers.onAdopt(btn);
        return;
      }
      hold.raf = requestAnimationFrame(tick);
    }

    rootEl.addEventListener("pointerdown", function (ev) {
      if (ev.button > 0 || ev.shiftKey || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var btn = ev.target && ev.target.closest && ev.target.closest("button.heart[data-code]");
      if (!btn || !rootEl.contains(btn) || !isOwnerAllowed()) return;
      enhance(btn);
      btn.__ddSuppressNextClick = false;
      stopHold(false);
      hold = {
        btn: btn,
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        startTime: performance.now(),
        active: false,
        completed: false,
        raf: 0
      };
      hold.raf = requestAnimationFrame(tick);
    });

    rootEl.addEventListener("pointermove", function (ev) {
      if (!hold || ev.pointerId !== hold.pointerId) return;
      var dx = ev.clientX - hold.startX;
      var dy = ev.clientY - hold.startY;
      if (dx * dx + dy * dy > MOVE_SLOP * MOVE_SLOP) stopHold(true);
    }, { passive: true });

    rootEl.addEventListener("pointerleave", function (ev) {
      if (!hold || ev.pointerId !== hold.pointerId) return;
      if (ev.target === hold.btn || !hold.btn.contains(ev.relatedTarget)) stopHold(true);
    }, true);

    window.addEventListener("pointerup", function (ev) {
      if (!hold || ev.pointerId !== hold.pointerId) return;
      stopHold(true);
    }, { passive: true });

    window.addEventListener("pointercancel", function (ev) {
      if (!hold || ev.pointerId !== hold.pointerId) return;
      stopHold(true);
    }, { passive: true });

    rootEl.addEventListener("contextmenu", function (ev) {
      var btn = ev.target && ev.target.closest && ev.target.closest("button.heart[data-code]");
      if (btn && rootEl.contains(btn)) ev.preventDefault();
    });

    rootEl.addEventListener("click", function (ev) {
      var btn = ev.target && ev.target.closest && ev.target.closest("button.heart[data-code]");
      if (!btn || !rootEl.contains(btn)) return;
      if (btn.__ddSuppressNextClick) {
        btn.__ddSuppressNextClick = false;
        ev.preventDefault();
        return;
      }
      if (ev.shiftKey && isOwnerAllowed()) {
        ev.preventDefault();
        if (handlers && typeof handlers.onAdopt === "function") handlers.onAdopt(btn);
        return;
      }
      if (handlers && typeof handlers.onLike === "function") handlers.onLike(btn);
    });

    rootEl.addEventListener("keydown", function (ev) {
      if (!ev.shiftKey || (ev.key !== "Enter" && ev.key !== " ")) return;
      var btn = ev.target && ev.target.closest && ev.target.closest("button.heart[data-code]");
      if (!btn || !rootEl.contains(btn) || !isOwnerAllowed()) return;
      ev.preventDefault();
      if (handlers && typeof handlers.onAdopt === "function") handlers.onAdopt(btn);
    });
  }

  window.ddHeart = {
    enhance: enhance,
    setLabel: setLabel,
    syncButton: syncButton,
    animateLike: animateLike,
    animateAdopt: animateAdopt,
    bindHold: bindHold,
    HOLD_DELAY: HOLD_DELAY,
    HOLD_FILL: HOLD_FILL
  };
})();

})();
