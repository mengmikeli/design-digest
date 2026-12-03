(function () {
  /**
   * Duration of one full travelling-wave cycle, in milliseconds.
   * 68000 is a calm but noticeable drift (about 68 seconds).
   */
  var HALFTONE_CYCLE_MS = 68000;

  var DESKTOP_IDLE_FPS = 20;
  var DESKTOP_ACTIVE_FPS = 30;
  var MOBILE_FPS = 20;
  var DESKTOP_SPACING = 14;
  var MOBILE_SPACING = 18;
  var DESKTOP_MAX_DOT = 0.58;
  var MOBILE_MAX_DOT = 0.54;
  var MIN_DOT = 0.12;
  var FREQUENCY = 0.014;
  var FLOW = 0.9;
  var BAND = 0.7;
  var MAX_DPR = 1.5;
  var CONTENT_WIDTH = 820;
  var CONTENT_FADE = 0.3;
  var DESKTOP_PEAK_ALPHA = 0.22;
  var MOBILE_PEAK_ALPHA = 0.13;
  var DESKTOP_POINTER_ALPHA = 0.4;
  var MOBILE_POINTER_ALPHA = 0.22;
  var DESKTOP_POINTER_RADIUS = 150;
  var MOBILE_POINTER_RADIUS = 110;
  var SIZE_BOOST = 0.36;
  var POINTER_FOLLOW = 0.22;
  var TRAIL_FOLLOW = 0.45;
  var STILL_MS = 120;
  var ENERGY_TAU = 0.32;
  var ENERGY_RISE = 14;
  var SPEED_REF = 820;
  var DOT_COLOR = "#8a93a3";

  function fade(t) {
    return t * t * (3 - 2 * t);
  }

  function ease(current, target, rate, dt, eps) {
    var next = current + (target - current) * (1 - Math.exp(-rate * Math.max(0, dt)));
    if (Math.abs(next - target) < (eps || 0.001)) return target;
    return next;
  }

  function followRate(follow) {
    var f = Math.min(1, Math.max(0, follow));
    return 26 * Math.pow(1 / 8, f);
  }

  function hash3(ix, iy, iz) {
    var n = (ix * 374761393 + iy * 668265263 + iz * 1274126177) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function noise3(x, y, z) {
    var ix = Math.floor(x);
    var iy = Math.floor(y);
    var iz = Math.floor(z);
    var fx = x - ix;
    var fy = y - iy;
    var fz = z - iz;
    var ux = fade(fx);
    var uy = fade(fy);
    var uz = fade(fz);
    function at(dx, dy, dz) {
      return hash3(ix + dx, iy + dy, iz + dz);
    }
    var x00 = at(0, 0, 0) + (at(1, 0, 0) - at(0, 0, 0)) * ux;
    var x10 = at(0, 1, 0) + (at(1, 1, 0) - at(0, 1, 0)) * ux;
    var x01 = at(0, 0, 1) + (at(1, 0, 1) - at(0, 0, 1)) * ux;
    var x11 = at(0, 1, 1) + (at(1, 1, 1) - at(0, 1, 1)) * ux;
    var y0 = x00 + (x10 - x00) * uy;
    var y1 = x01 + (x11 - x01) * uy;
    return y0 + (y1 - y0) * uz;
  }

  function fbm(x, y, z) {
    var sum = 0;
    var amp = 0.55;
    var norm = 0;
    var i;
    for (i = 0; i < 3; i++) {
      sum += amp * noise3(x, y, z);
      norm += amp;
      x = x * 2.07 + 11.3;
      y = y * 2.07 - 3.7;
      z = z * 1.83 + 1.9;
      amp *= 0.48;
    }
    return sum / norm;
  }

  function field(x, y, phase, span) {
    var travel = phase * Math.max(span || 1200, 900);
    var px = (x + travel) * FREQUENCY;
    var py = (y + travel * 0.35) * FREQUENCY;
    var z = phase * 1.2;
    var wx = fbm(px * 0.55, py * 0.55, z) - 0.5;
    var wy = fbm(px * 0.55 + 4.8, py * 0.55 - 2.1, z + 0.4) - 0.5;
    var n = fbm(px + wx * FLOW * 1.6, py + wy * FLOW * 1.6, z * 0.65);
    var centered = (n - 0.5) * 2;
    var ribbon = Math.exp(-(centered * centered) / (BAND * BAND));
    var swell = 0.72 + 0.28 * fbm(px * 0.3, py * 0.3, z * 0.45);
    var wave = 0.5 + 0.5 * Math.cos((x * 0.01 + y * 0.004) - phase * Math.PI * 2);
    return Math.max(0, Math.min(1, ribbon * swell * (0.5 + 0.5 * wave)));
  }

  function distToSegment(px, py, ax, ay, bx, by) {
    var abx = bx - ax;
    var aby = by - ay;
    var len2 = abx * abx + aby * aby;
    var t = 0;
    if (len2 > 1e-4) t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
    var dx = px - (ax + abx * t);
    var dy = py - (ay + aby * t);
    return Math.sqrt(dx * dx + dy * dy);
  }

  function prefersReduced() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }

  function isMobile() {
    try {
      if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
    } catch (e) {}
    return (window.innerWidth || 0) < 700;
  }

  function nowMs() {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  }

  function boot() {
    var existing = document.getElementById("dd-halftone");
    var canvas = existing || document.createElement("canvas");
    canvas.id = "dd-halftone";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block;transform:translateZ(0);-webkit-transform:translateZ(0);";
    if (!existing) {
      if (!document.body) return;
      document.body.insertBefore(canvas, document.body.firstChild);
    }

    var ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) return;

    var dpr = 1;
    var cssW = 0;
    var cssH = 0;
    var raf = 0;
    var lastTs = 0;
    var acc = 0;
    var lastDraw = 0;
    var watchdog = 0;
    var phase0 = 0.12;
    var mobile = isMobile();

    var ptr = {
      tx: 0,
      ty: 0,
      x: 0,
      y: 0,
      lx: 0,
      ly: 0,
      energy: 0,
      speed: 0,
      inside: false,
      seen: false,
      touch: false,
      active: false,
      lastMoveTs: -1e9,
      lastSampleX: 0,
      lastSampleY: 0,
      lastSampleTs: 0,
      cut: false
    };

    var hook = {
      frames: 0,
      phase: 0,
      reduced: false,
      mobile: mobile,
      fps: mobile ? MOBILE_FPS : DESKTOP_IDLE_FPS,
      pointer: {
        x: 0,
        y: 0,
        tx: 0,
        ty: 0,
        energy: 0,
        speed: 0,
        amt: 0,
        active: false
      }
    };
    window.__halftone = hook;

    function params() {
      mobile = isMobile();
      hook.mobile = mobile;
      hook.reduced = prefersReduced();
      var active = !hook.reduced && ptr.energy > 0.02;
      hook.fps = mobile ? MOBILE_FPS : active ? DESKTOP_ACTIVE_FPS : DESKTOP_IDLE_FPS;
      return {
        mobile: mobile,
        fps: hook.fps,
        spacing: mobile ? MOBILE_SPACING : DESKTOP_SPACING,
        maxDot: mobile ? MOBILE_MAX_DOT : DESKTOP_MAX_DOT,
        peak: mobile ? MOBILE_PEAK_ALPHA : DESKTOP_PEAK_ALPHA,
        pointerPeak: mobile ? MOBILE_POINTER_ALPHA : DESKTOP_POINTER_ALPHA,
        pointerRadius: mobile ? MOBILE_POINTER_RADIUS : DESKTOP_POINTER_RADIUS,
        columnFade: mobile ? 1 : CONTENT_FADE,
        reduced: hook.reduced
      };
    }

    function syncHook(p) {
      hook.reduced = p.reduced;
      hook.mobile = p.mobile;
      hook.fps = p.fps;
      hook.pointer.x = ptr.x;
      hook.pointer.y = ptr.y;
      hook.pointer.tx = ptr.tx;
      hook.pointer.ty = ptr.ty;
      hook.pointer.energy = ptr.energy;
      hook.pointer.speed = ptr.speed;
      hook.pointer.amt = ptr.energy;
      hook.pointer.active = ptr.active;
    }

    function resize(force) {
      var w = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
      var h = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
      var nextDpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      var nextW = Math.max(1, Math.floor(w * nextDpr));
      var nextH = Math.max(1, Math.floor(h * nextDpr));
      if (!force && w === cssW && h === cssH && canvas.width === nextW && canvas.height === nextH) {
        return false;
      }
      dpr = nextDpr;
      cssW = w;
      cssH = h;
      canvas.width = nextW;
      canvas.height = nextH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    }

    function contentVignette(x, y, p) {
      if (p.mobile) return 1;
      var mid = cssW / 2;
      var half = CONTENT_WIDTH / 2;
      var dx = Math.max(0, Math.abs(x - mid) - (half - 48));
      var edge = fade(Math.min(1, dx / 200));
      var inColumn = 1 - edge;
      return 1 - inColumn * (1 - p.columnFade);
    }

    function influenceAt(x, y, p) {
      if (p.reduced || ptr.energy < 0.001) return 0;
      var R = p.pointerRadius;
      var inv = 1 / (R * R);
      var dx = x - ptr.x;
      var dy = y - ptr.y;
      var best = Math.exp(-(dx * dx + dy * dy) * inv);
      var ds = distToSegment(x, y, ptr.x, ptr.y, ptr.lx, ptr.ly);
      best = Math.max(best, Math.exp(-(ds * ds) * inv) * 0.85);
      var strength = ptr.touch ? 0.55 : 1;
      return Math.min(1, best * ptr.energy * strength);
    }

    function stepPointer(dt, p) {
      if (p.reduced) {
        ptr.energy = 0;
        ptr.speed = 0;
        ptr.active = false;
        return;
      }
      var t = nowMs();
      var still = ptr.cut || !ptr.inside || t - ptr.lastMoveTs >= STILL_MS;
      if (still) {
        ptr.speed = ease(ptr.speed, 0, 18, dt, 0.5);
        ptr.energy *= Math.exp(-dt / ENERGY_TAU);
        if (ptr.energy < 0.002) ptr.energy = 0;
      } else {
        var target = Math.min(1, ptr.speed / SPEED_REF);
        target = 1 - Math.exp(-2.2 * target);
        if (ptr.energy < target) ptr.energy = ease(ptr.energy, target, ENERGY_RISE, dt, 0.002);
        else ptr.energy = ease(ptr.energy, target, 1 / ENERGY_TAU, dt, 0.002);
      }
      var rate = followRate(POINTER_FOLLOW);
      var tailRate = followRate(TRAIL_FOLLOW);
      if (ptr.seen) {
        ptr.x = ease(ptr.x, ptr.tx, rate, dt, 0.08);
        ptr.y = ease(ptr.y, ptr.ty, rate, dt, 0.08);
        ptr.lx = ease(ptr.lx, ptr.x, tailRate, dt, 0.08);
        ptr.ly = ease(ptr.ly, ptr.y, tailRate, dt, 0.08);
      }
      ptr.active = ptr.energy > 0.02;
    }

    function draw(phase, p) {
      if (!cssW || !cssH) resize(true);
      if (!p) p = params();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, cssW, cssH);
      var space = p.spacing;
      var maxR = space * p.maxDot * 0.5;
      var minR = maxR * MIN_DOT;
      var cols = Math.ceil(cssW / space) + 2;
      var rows = Math.ceil(cssH / space) + 2;
      var ox = (cssW - (cols - 1) * space) / 2;
      var oy = (cssH - (rows - 1) * space) / 2;
      var peak = p.reduced ? p.peak * 0.55 : p.peak;
      var r, c, x, y, tone, radius, a, vig, infl, bloom;
      ctx.fillStyle = DOT_COLOR;
      for (r = 0; r < rows; r++) {
        y = oy + r * space;
        for (c = 0; c < cols; c++) {
          x = ox + c * space;
          tone = field(x, y, phase, Math.max(cssW, cssH));
          vig = contentVignette(x, y, p);
          infl = influenceAt(x, y, p);
          radius = minR + (maxR - minR) * tone;
          radius *= 1 + SIZE_BOOST * infl;
          a = (0.22 * peak + 0.78 * peak * tone) * vig;
          if (infl > 0) {
            bloom = p.pointerPeak * infl * (0.45 + 0.55 * vig);
            if (bloom > a) a = a + (bloom - a) * infl;
          }
          if (a < 0.018 || radius < 0.18) continue;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      lastDraw = nowMs();
      hook.frames += 1;
      hook.phase = phase;
      syncHook(p);
    }

    function phaseAt(ts) {
      return ((ts / HALFTONE_CYCLE_MS) + phase0) % 1;
    }

    function paint(ts, dt) {
      var p = params();
      resize(false);
      stepPointer(typeof dt === "number" ? dt / 1000 : 0, p);
      var phase = p.reduced ? phase0 : phaseAt(ts);
      draw(phase, p);
    }

    function frame(ts) {
      raf = window.requestAnimationFrame(frame);
      if (document.hidden) {
        lastTs = 0;
        acc = 0;
        return;
      }
      var p = params();
      if (p.reduced) {
        ptr.energy = 0;
        ptr.speed = 0;
        ptr.active = false;
        if (hook.frames === 0 || hook.phase !== phase0) paint(ts, 0);
        else syncHook(p);
        lastTs = ts;
        acc = 0;
        return;
      }
      if (!lastTs) {
        lastTs = ts;
        paint(ts, 16);
        return;
      }
      var dt = ts - lastTs;
      lastTs = ts;
      if (dt > 1000) dt = 1000;
      stepPointer(dt / 1000, p);
      acc += dt;
      var interval = 1000 / params().fps;
      if (acc < interval) return;
      acc = acc % interval;
      draw(phaseAt(ts), params());
    }

    function startLoop() {
      if (raf) return;
      lastTs = 0;
      acc = 0;
      raf = window.requestAnimationFrame(frame);
    }

    function onResume() {
      lastTs = 0;
      acc = 0;
      var p = params();
      resize(true);
      paint(nowMs(), 0);
      if (!p.reduced) startLoop();
    }

    function onPointer(e) {
      var t = nowMs();
      var x = e.clientX;
      var y = e.clientY;
      ptr.inside = x >= 0 && y >= 0 && x <= cssW && y <= cssH;
      ptr.touch = e.pointerType === "touch";
      if (!ptr.seen) {
        ptr.x = ptr.lx = ptr.tx = x;
        ptr.y = ptr.ly = ptr.ty = y;
        ptr.lastSampleX = x;
        ptr.lastSampleY = y;
        ptr.lastSampleTs = t;
        ptr.seen = true;
        ptr.tx = x;
        ptr.ty = y;
        return;
      }
      var sdt = Math.max(0.008, (t - ptr.lastSampleTs) / 1000);
      var dist = Math.hypot(x - ptr.lastSampleX, y - ptr.lastSampleY);
      if (dist >= 0.75) {
        var inst = Math.min(4000, dist / sdt);
        var mix = Math.min(1, sdt * 18);
        ptr.speed = ptr.speed + (inst - ptr.speed) * mix;
        ptr.lastMoveTs = t;
        ptr.cut = false;
        ptr.lastSampleX = x;
        ptr.lastSampleY = y;
        ptr.lastSampleTs = t;
      }
      ptr.tx = x;
      ptr.ty = y;
    }

    function onLeave() {
      ptr.inside = false;
      ptr.cut = true;
    }

    function onTouchEnd(e) {
      if (e.pointerType && e.pointerType !== "touch") return;
      if (!e.pointerType && e.type !== "pointercancel") return;
      ptr.cut = true;
    }

    resize(true);
    onResume();

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("pointerup", onTouchEnd, { passive: true });
    window.addEventListener("pointercancel", onTouchEnd, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave, { passive: true });
    window.addEventListener("blur", onLeave, { passive: true });

    window.addEventListener("resize", onResume, { passive: true });
    window.addEventListener("orientationchange", onResume, { passive: true });
    window.addEventListener("pageshow", onResume, { passive: true });
    window.addEventListener("focus", onResume, { passive: true });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) onResume();
    });

    if (window.matchMedia) {
      try {
        var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        var onMq = function () { onResume(); };
        if (mq.addEventListener) mq.addEventListener("change", onMq);
        else if (mq.addListener) mq.addListener(onMq);
      } catch (e) {}
    }

    if (watchdog) window.clearInterval(watchdog);
    watchdog = window.setInterval(function () {
      if (document.hidden) return;
      var now = nowMs();
      var p = params();
      if (p.reduced) return;
      if (now - lastDraw > 2500) {
        if (raf) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
        onResume();
      }
    }, 2000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.HALFTONE_CYCLE_MS = HALFTONE_CYCLE_MS;
})();
