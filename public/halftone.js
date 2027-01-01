(function () {
  "use strict";
  /*
   * Halftone background: a WebGL2 screen of lit dots. The picture underneath is noise warped by
   * noise, shaped into soft ribbons; each dot grows and brightens as light reaches it. The pointer
   * leaves an eased liquid trail along its path. See README for third-party notices.
   */

  // Global field visibility. This is the only brightness knob: it is applied as CSS
  // opacity on the canvas, after the shader has drawn. It does not change motion,
  // grid, palette or the cursor trail. Tune these two numbers if the field feels
  // too bright or too dim. 1 is the v=7 full-strength look.
  // Desktop ~28% of the original v=7 field; mobile ~24%.
  var VISIBILITY_DESKTOP = 0.28;
  var VISIBILITY_MOBILE = 0.24;
  // Extra multiplier for the reduced-motion static frame (applied on top of the above).
  var REDUCED_VISIBILITY = 0.4;

  // After the pointer stops moving, wait this long before the highlight starts to fade.
  var REST_DELAY_MS = 300;
  // Once resting, presence and trail ease to near zero over this many seconds
  // (exponential ease-out; about 5% remains at this mark, then it tails to 0).
  var REST_FADE_SECONDS = 3;
  var REST_FADE_RATE = 3 / REST_FADE_SECONDS;

  function fieldOpacity() {
    var v = isSmall() ? VISIBILITY_MOBILE : VISIBILITY_DESKTOP;
    return prefersReduced() ? v * REDUCED_VISIBILITY : v;
  }

  // ---- Parameters (defaults of the reference component unless noted) -------------------------
  var P = {
    spacing: 7,            // dot spacing, css px
    dotSize: 0.95,         // largest dot, share of spacing
    minDot: 0.3,           // smallest dot, share of the largest
    angle: 0,              // grid angle, degrees
    frequency: 1.3,        // ribbon size (higher = busier)
    flow: 1.2,             // how much ribbons curl
    bandWidth: 1,          // ribbon thickness
    contrast: 1.1,         // tone contrast
    glow: 0.5,             // light spilling around bright dots
    softness: 0,           // dot edge blur
    speed: 1,              // animation speed (u_time scale); shader uses t = time * 0.08
    radius: 70,            // pointer trail width, css px
    trailStrength: 0.85,   // how strongly the trail lights the dots
    trailLength: 0.9,      // seconds the trail takes to fade
    follow: 0.55,          // 0 locked .. 1 lazy
    colors: ["#121214", "#3c3c42", "#8d8d94", "#d6d6da"],
    background: "#050608",
    maxDpr: 1.5,           // reference: 2 (capped lower for this site)
    maxFps: 60,
    startTime: 12,         // reference starts mid-motion
    pointerRise: 3.5,      // eased presence rate (unchanged while the pointer is moving)
    // Intentional deviations for this site:
    touchStrength: 0.5,    // gentler trail on touch
    mobileFps: 30,
    idleFps: 30,           // desktop, once the pointer trail has faded
    columnFade: 0.65,      // desktop: visibility at the centre of the content column (1 = none)
    columnWidth: 820,
    mobileFade: 0.75       // small screens: overall visibility
  };

  var TRAIL = 16;          // path points kept
  var QUALITY = [1, 0.75, 0.5];
  var SLOW_FRAME = 1 / 48;
  var HITCH = 0.05;
  var WARM_UP = 0.75;

  // ---- Shaders --------------------------------------------------------------------------------
  var VERT =
    "#version 300 es\n" +
    "void main() {\n" +
    "  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));\n" +
    "  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);\n" +
    "}\n";

  var NOISE =
    "// 3D simplex noise by Ian McEwan, Ashima Arts, and Stefan Gustavson (MIT).\n" +
    "vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }\n" +
    "vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }\n" +
    "vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }\n" +
    "vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }\n" +
    "float snoise(vec3 v) {\n" +
    "  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);\n" +
    "  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);\n" +
    "  vec3 i = floor(v + dot(v, C.yyy));\n" +
    "  vec3 x0 = v - i + dot(i, C.xxx);\n" +
    "  vec3 g = step(x0.yzx, x0.xyz);\n" +
    "  vec3 l = 1.0 - g;\n" +
    "  vec3 i1 = min(g.xyz, l.zxy);\n" +
    "  vec3 i2 = max(g.xyz, l.zxy);\n" +
    "  vec3 x1 = x0 - i1 + C.xxx;\n" +
    "  vec3 x2 = x0 - i2 + C.yyy;\n" +
    "  vec3 x3 = x0 - D.yyy;\n" +
    "  i = mod289(i);\n" +
    "  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));\n" +
    "  float n_ = 0.142857142857;\n" +
    "  vec3 ns = n_ * D.wyz - D.xzx;\n" +
    "  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);\n" +
    "  vec4 x_ = floor(j * ns.z);\n" +
    "  vec4 y_ = floor(j - 7.0 * x_);\n" +
    "  vec4 x = x_ * ns.x + ns.yyyy;\n" +
    "  vec4 y = y_ * ns.x + ns.yyyy;\n" +
    "  vec4 h = 1.0 - abs(x) - abs(y);\n" +
    "  vec4 b0 = vec4(x.xy, y.xy);\n" +
    "  vec4 b1 = vec4(x.zw, y.zw);\n" +
    "  vec4 s0 = floor(b0) * 2.0 + 1.0;\n" +
    "  vec4 s1 = floor(b1) * 2.0 + 1.0;\n" +
    "  vec4 sh = -step(h, vec4(0.0));\n" +
    "  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;\n" +
    "  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;\n" +
    "  vec3 p0 = vec3(a0.xy, h.x);\n" +
    "  vec3 p1 = vec3(a0.zw, h.y);\n" +
    "  vec3 p2 = vec3(a1.xy, h.z);\n" +
    "  vec3 p3 = vec3(a1.zw, h.w);\n" +
    "  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));\n" +
    "  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;\n" +
    "  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);\n" +
    "  m = m * m;\n" +
    "  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));\n" +
    "}\n";

  function f(n) {
    var s = String(n);
    return s.indexOf(".") < 0 && s.indexOf("e") < 0 ? s + ".0" : s;
  }

  function buildFrag() {
    return (
      "#version 300 es\n" +
      "precision highp float;\n" +
      "uniform vec2 u_res;\n" +
      "uniform float u_dpr;\n" +
      "uniform float u_time;\n" +
      "uniform vec2 u_pointer;\n" +
      "uniform float u_pointerAmt;\n" +
      "uniform vec3 u_colors[6];\n" +
      "uniform int u_count;\n" +
      "uniform vec3 u_bg;\n" +
      "uniform vec3 u_trailPts[16];\n" +
      "uniform int u_trailCount;\n" +
      "uniform float u_trailAmt;\n" +
      "uniform float u_colFade;\n" +
      "uniform float u_colHalf;\n" +
      "uniform float u_full;\n" +
      "out vec4 outColor;\n" +
      "const float u_cell = " + f(P.spacing) + ";\n" +
      "const float u_dotSize = " + f(P.dotSize) + ";\n" +
      "const float u_minDot = " + f(P.minDot) + ";\n" +
      "const float u_angle = " + f(P.angle) + ";\n" +
      "const float u_frequency = " + f(P.frequency) + ";\n" +
      "const float u_flow = " + f(P.flow) + ";\n" +
      "const float u_bandWidth = " + f(P.bandWidth) + ";\n" +
      "const float u_contrast = " + f(P.contrast) + ";\n" +
      "const float u_glow = " + f(P.glow) + ";\n" +
      "const float u_softness = " + f(P.softness) + ";\n" +
      "const float u_radius = " + f(P.radius) + ";\n" +
      NOISE +
      "vec3 oklabToLinear(vec3 c) {\n" +
      "  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;\n" +
      "  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;\n" +
      "  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;\n" +
      "  l = l * l * l; m = m * m * m; s = s * s * s;\n" +
      "  return vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,\n" +
      "    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,\n" +
      "    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);\n" +
      "}\n" +
      "vec3 linearToSrgb(vec3 c) {\n" +
      "  c = clamp(c, 0.0, 1.0);\n" +
      "  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));\n" +
      "}\n" +
      "float hash12(vec2 p) {\n" +
      "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);\n" +
      "  p3 += dot(p3, p3.yzx + 33.33);\n" +
      "  return fract((p3.x + p3.y) * p3.z);\n" +
      "}\n" +
      "vec3 mixLch(vec3 a, vec3 b, float t) {\n" +
      "  float ca = length(a.yz);\n" +
      "  float cb = length(b.yz);\n" +
      "  float ha = atan(a.z, a.y);\n" +
      "  float hb = atan(b.z, b.y);\n" +
      "  if (ca < 0.02) ha = hb;\n" +
      "  if (cb < 0.02) hb = ha;\n" +
      "  float dh = mod(hb - ha + 3.14159265, 6.2831853) - 3.14159265;\n" +
      "  float h = ha + dh * t;\n" +
      "  float c = mix(ca, cb, t);\n" +
      "  return vec3(mix(a.x, b.x, t), c * cos(h), c * sin(h));\n" +
      "}\n" +
      "vec3 paletteRampLch(float x) {\n" +
      "  float f = clamp(x, 0.0, 1.0) * float(u_count - 1);\n" +
      "  int i = min(int(floor(f)), u_count - 2);\n" +
      "  return mixLch(u_colors[i], u_colors[i + 1], smoothstep(0.0, 1.0, f - float(i)));\n" +
      "}\n" +
      "float fbm(vec3 p) {\n" +
      "  return snoise(p) * 0.78 + snoise(p * 2.03 + 7.1) * 0.22;\n" +
      "}\n" +
      "float toneAt(vec2 q, float t) {\n" +
      "  vec2 p = q * 0.55 * u_frequency;\n" +
      "  vec2 w = vec2(fbm(vec3(p * 0.5, t)), fbm(vec3(p * 0.5 + 5.2, t)));\n" +
      "  float n = fbm(vec3(p + w * u_flow * 0.7, t * 0.7));\n" +
      "  float bw = 0.2 * u_bandWidth;\n" +
      "  float v = exp(-n * n / (bw * bw));\n" +
      "  v *= 0.65 + 0.35 * (snoise(vec3(p * 0.35, t * 0.5)) * 0.5 + 0.5);\n" +
      "  return clamp((v - 0.5) * u_contrast + 0.5, 0.0, 1.0);\n" +
      "}\n" +
      "float liquidTrail(vec2 p, float R, float t) {\n" +
      "  vec2 q = p / (R * 2.4);\n" +
      "  p += vec2(snoise(vec3(q, t)), snoise(vec3(q + 7.3, t))) * R * 0.5;\n" +
      "  float best = 0.0;\n" +
      "  for (int i = 0; i < 15; i++) {\n" +
      "    if (i + 1 >= u_trailCount) break;\n" +
      "    vec3 a = u_trailPts[i];\n" +
      "    vec3 b = u_trailPts[i + 1];\n" +
      "    vec2 ab = b.xy - a.xy;\n" +
      "    float h = clamp(dot(p - a.xy, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);\n" +
      "    float s = mix(a.z, b.z, h);\n" +
      "    float r = R * mix(1.2, 0.8, s);\n" +
      "    float d = length(p - a.xy - ab * h);\n" +
      "    best = max(best, exp(-d * d / (r * r)) * s);\n" +
      "  }\n" +
      "  if (u_trailCount == 1) {\n" +
      "    float d = length(p - u_trailPts[0].xy);\n" +
      "    best = exp(-d * d / (R * R)) * u_trailPts[0].z;\n" +
      "  }\n" +
      "  return mix(best, smoothstep(0.05, 0.8, best), 0.7);\n" +
      "}\n" +
      // Site-only: mild visibility reduction behind the content column / on small screens.
      "float visibleAt(vec2 center) {\n" +
      "  float x = center.x / u_dpr;\n" +
      "  float dx = max(0.0, abs(x - 0.5 * u_res.x / u_dpr) - (u_colHalf - 48.0));\n" +
      "  float edge = smoothstep(0.0, 1.0, dx / 200.0);\n" +
      "  float inCol = mix(1.0 - edge, 1.0, u_full);\n" +
      "  return 1.0 - inCol * (1.0 - u_colFade);\n" +
      "}\n" +
      "vec3 shade(vec2 frag) {\n" +
      "  float t = u_time * 0.08;\n" +
      "  float a = radians(u_angle);\n" +
      "  mat2 rot = mat2(cos(a), sin(a), -sin(a), cos(a));\n" +
      "  float cs = u_cell * u_dpr;\n" +
      "  vec2 g = rot * frag / cs;\n" +
      "  vec2 cell = floor(g) + 0.5;\n" +
      "  vec2 center = transpose(rot) * (cell * cs);\n" +
      "  float tone = toneAt(center / u_res.y, t);\n" +
      "  float R = u_radius * u_dpr;\n" +
      "  float rest = exp(-pow(length(center - u_pointer) / R, 2.0));\n" +
      "  float trail = u_pointerAmt * max(liquidTrail(center, R, u_time * 0.5), rest * 0.6);\n" +
      "  tone = clamp(tone + trail * u_trailAmt, 0.0, 1.0);\n" +
      "  float fade = visibleAt(center);\n" +
      "  tone *= fade;\n" +
      "  float r = 0.5 * cs * u_dotSize * mix(u_minDot, 1.0, sqrt(tone)) * fade;\n" +
      "  float soft = 0.6 + u_softness * cs * 0.25;\n" +
      "  float d = length((g - cell) * cs);\n" +
      "  float m = 1.0 - smoothstep(r - soft, r + soft, d);\n" +
      "  vec3 bg = oklabToLinear(u_bg);\n" +
      "  vec3 dotColor = oklabToLinear(paletteRampLch(tone));\n" +
      "  vec3 base = bg + dotColor * u_glow * 0.12 * tone * tone;\n" +
      "  return mix(base, dotColor, m);\n" +
      "}\n" +
      "void main() {\n" +
      "  vec3 c = linearToSrgb(shade(gl_FragCoord.xy));\n" +
      "  c += (hash12(gl_FragCoord.xy + 17.0) - 0.5) * (1.5 / 255.0);\n" +
      "  outColor = vec4(c, 1.0);\n" +
      "}\n"
    );
  }

  // ---- Colour helpers (sRGB hex -> OKLab) -----------------------------------------------------
  function toLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function hexToOklab(hex) {
    var h = String(hex).trim().replace(/^#/, "");
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    var n = parseInt(h.slice(0, 6), 16);
    if (isNaN(n)) n = 0x808080;
    var r = toLinear(((n >> 16) & 255) / 255);
    var g = toLinear(((n >> 8) & 255) / 255);
    var b = toLinear((n & 255) / 255);
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    var s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    ];
  }

  function prefersReduced() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }
  function isSmall() {
    try {
      if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
    } catch (e) {}
    return (window.innerWidth || 0) < 700;
  }
  function nowMs() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }
  function ease(from, to, rate, dt, snap) {
    var v = from + (to - from) * (1 - Math.exp(-rate * dt));
    return Math.abs(to - v) < snap ? to : v;
  }

  function boot() {
    if (!document.body) return;
    var existing = document.getElementById("dd-halftone");
    var cv = existing && existing.tagName === "CANVAS" ? existing : document.createElement("canvas");
    cv.id = "dd-halftone";
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText =
      "position:fixed;inset:0 0 auto 0;width:100%;height:100%;z-index:0;pointer-events:none;display:block;";
    /* the large viewport where supported: mobile toolbars showing and hiding do not resize (and clear) the canvas */
    if (window.CSS && CSS.supports && CSS.supports("height", "100lvh")) cv.style.height = "100lvh";
    if (!existing) document.body.insertBefore(cv, document.body.firstChild);

    var hook = {
      frames: 0, phase: 0, time: P.startTime, fps: 0, reduced: false, mobile: false,
      visibility: isSmall() ? VISIBILITY_MOBILE : VISIBILITY_DESKTOP,
      quality: 1, gl: false, frameMs: 0, avgFrameMs: 0, drawIntervalMs: 0,
      pointer: { x: 0, y: 0, tx: 0, ty: 0, amt: 0, energy: 0, inside: false, trail: 0, active: false }
    };
    window.__halftone = hook;

    var gl = cv.getContext("webgl2", {
      alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power"
    });
    if (!gl) {
      // Static fallback: a faint dot lattice, no animation.
      cv.style.opacity = String(0.35 * fieldOpacity());
      cv.style.background =
        "radial-gradient(#6e6e76 1.4px, transparent 1.9px) 0 0 / 7px 7px, " + P.background;
      return;
    }
    hook.gl = true;

    var program = null;
    var locs = {};
    function loc(name) {
      if (!(name in locs)) locs[name] = gl.getUniformLocation(program, name);
      return locs[name];
    }
    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    }
    function build() {
      var vs = compile(gl.VERTEX_SHADER, VERT);
      var fs = compile(gl.FRAGMENT_SHADER, buildFrag());
      if (!vs || !fs) return false;
      var pr = gl.createProgram();
      gl.attachShader(pr, vs);
      gl.attachShader(pr, fs);
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      program = pr;
      locs = {};
      gl.useProgram(program);
      return true;
    }
    if (!build()) {
      cv.style.opacity = String(0.35 * fieldOpacity());
      cv.style.background =
        "radial-gradient(#6e6e76 1.4px, transparent 1.9px) 0 0 / 7px 7px, " + P.background;
      hook.gl = false;
      return;
    }

    // palette + background in OKLab, uploaded once per (re)build
    var palette = new Float32Array(6 * 3);
    P.colors.slice(0, 6).forEach(function (c, i) { palette.set(hexToOklab(c), i * 3); });
    var paletteCount = Math.min(6, P.colors.length);
    var bgLab = hexToOklab(P.background);

    var pointer = { x: 0, y: 0, lx: 0, ly: 0, tx: 0, ty: 0, amt: 0, inside: false, seen: false, touch: false, lastMove: -1e9, idleFrozenAt: 0 };
    var path = [];
    var pathData = new Float32Array(TRAIL * 3);

    var cssW = 1, cssH = 1, step = 0, quality = QUALITY[0];
    /* Moving between pages of the site (a tab, a report, back) continues the field where it was
       instead of restarting at the same phase: the time is kept for a few seconds in sessionStorage. */
    var resumed = P.startTime;
    try {
      var saved = JSON.parse(window.sessionStorage.getItem("dd-field") || "null");
      if (saved && typeof saved.t === "number" && Date.now() - saved.at < 8000) resumed = saved.t;
    } catch (e) {}
    var raf = 0, last = 0, due = 0, time = resumed;
    var age = 0, judged = 0, judgedFrames = 0, lost = false, avgInterval = 0, lastRenderEnd = 0;
    var reduced = prefersReduced();
    var small = isSmall();

    function resize() {
      cssW = Math.max(1, cv.clientWidth || window.innerWidth || document.documentElement.clientWidth || 1);
      cssH = Math.max(1, cv.clientHeight || window.innerHeight || document.documentElement.clientHeight || 1);
      var dpr = Math.min(window.devicePixelRatio || 1, P.maxDpr) * quality;
      var bw = Math.max(1, Math.round(cssW * dpr));
      var bh = Math.max(1, Math.round(cssH * dpr));
      if (cv.width !== bw || cv.height !== bh) {
        cv.width = bw;
        cv.height = bh;
      }
    }

    function render() {
      if (lost || !program) return;
      var t0 = nowMs();
      var scale = cv.width / cssW;
      var nowS = t0 / 1000;
      pathData.fill(0);
      // While resting, freeze each point's age so the trail dissolves with presence
      // (pointer.amt) instead of popping off at the original 0.9 s trail life.
      var ageNow = pointer.idleFrozenAt || nowS;
      for (var i = 0; i < path.length; i++) {
        var a = Math.min(1, (ageNow - path[i].t) / P.trailLength);
        pathData[i * 3] = path[i].x * scale;
        pathData[i * 3 + 1] = path[i].y * scale;
        pathData[i * 3 + 2] = 1 - a * a * (3 - 2 * a);
      }
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(loc("u_res"), cv.width, cv.height);
      gl.uniform1f(loc("u_dpr"), scale);
      gl.uniform1f(loc("u_time"), time);
      gl.uniform2f(loc("u_pointer"), pointer.x * scale, pointer.y * scale);
      gl.uniform1f(loc("u_pointerAmt"), reduced ? 0 : pointer.amt);
      gl.uniform3fv(loc("u_colors"), palette);
      gl.uniform1i(loc("u_count"), paletteCount);
      gl.uniform3f(loc("u_bg"), bgLab[0], bgLab[1], bgLab[2]);
      gl.uniform3fv(loc("u_trailPts"), pathData);
      gl.uniform1i(loc("u_trailCount"), path.length);
      gl.uniform1f(loc("u_trailAmt"), P.trailStrength * (pointer.touch ? P.touchStrength : 1));
      gl.uniform1f(loc("u_colFade"), small ? P.mobileFade : P.columnFade);
      gl.uniform1f(loc("u_colHalf"), P.columnWidth / 2);
      gl.uniform1f(loc("u_full"), small ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      var t1 = nowMs();
      hook.frameMs = t1 - t0;
      hook.avgFrameMs = hook.avgFrameMs ? hook.avgFrameMs * 0.9 + hook.frameMs * 0.1 : hook.frameMs;
      if (lastRenderEnd) {
        var gap = t1 - lastRenderEnd;
        hook.drawIntervalMs = gap;
        avgInterval = avgInterval ? avgInterval * 0.9 + gap * 0.1 : gap;
        hook.fps = avgInterval > 0 ? 1000 / avgInterval : 0;
      }
      lastRenderEnd = t1;
      hook.frames += 1;
      hook.time = time;
      hook.phase = time * 0.08;
      hook.quality = quality;
      hook.reduced = reduced;
      hook.mobile = small;
      hook.visibility = fieldOpacity();
      hook.pointer.x = pointer.x;
      hook.pointer.y = pointer.y;
      hook.pointer.tx = pointer.tx;
      hook.pointer.ty = pointer.ty;
      hook.pointer.amt = pointer.amt;
      hook.pointer.energy = pointer.amt;
      hook.pointer.inside = pointer.inside;
      hook.pointer.trail = path.length;
      hook.pointer.active = pointer.amt > 0.02;
    }

    function active() {
      return !document.hidden && !lost;
    }
    function schedule() {
      if (!raf && active() && !reduced) raf = window.requestAnimationFrame(tick);
    }

    function tick(now) {
      raf = 0;
      /* v62: pause WebGL2 renders while a pill/spring is actively gliding so 60fps UI motion never drops frames */
      if (window.__ddLiquid && window.__ddLiquid.running) {
        last = now;
        raf = window.requestAnimationFrame(tick);
        return;
      }
      /* Full rate while the pointer trail is alive; when it has faded the field only drifts (a fraction of a pixel
         per frame), so it steps at half rate: the same picture, half the GPU work, and every glass surface over the
         field re-filters half as often. The first move after a rest renders at once (onPointer clears due). */
      var cap = small ? P.mobileFps : (pointer.amt > 0.002 || (pointer.inside && nowMs() - pointer.lastMove < REST_DELAY_MS) ? P.maxFps : P.idleFps);
      var interval = 1000 / cap;
      if (last && now < due - 2) {
        raf = window.requestAnimationFrame(tick);
        return;
      }
      due = last && now - due < interval ? due + interval : now + interval;
      var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      time += dt * P.speed;
      age += dt;

      var idle = nowMs() - pointer.lastMove >= REST_DELAY_MS;
      var amtTo = pointer.inside && !idle ? 1 : 0;
      var t = now / 1000;
      if (amtTo === 0) {
        if (!pointer.idleFrozenAt) pointer.idleFrozenAt = t;
      } else if (pointer.idleFrozenAt) {
        var pause = t - pointer.idleFrozenAt;
        for (var pi = 0; pi < path.length; pi++) path[pi].t += pause;
        pointer.idleFrozenAt = 0;
      }
      pointer.amt = ease(pointer.amt, amtTo, amtTo ? P.pointerRise : REST_FADE_RATE, dt, 0.002);
      var rate = 28 * Math.pow(1 / 9, Math.min(1, Math.max(0, P.follow)));
      pointer.x = ease(pointer.x, pointer.tx, rate, dt, 0.1);
      pointer.y = ease(pointer.y, pointer.ty, rate, dt, 0.1);
      pointer.lx = ease(pointer.lx, pointer.x, rate * 0.35, dt, 0.1);
      pointer.ly = ease(pointer.ly, pointer.y, rate * 0.35, dt, 0.1);

      if (!pointer.idleFrozenAt) {
        while (path.length && t - path[path.length - 1].t > P.trailLength) path.pop();
        if (pointer.amt > 0) {
          var head = path[0];
          if (!head || Math.hypot(head.x - pointer.x, head.y - pointer.y) > 6) {
            path.unshift({ x: pointer.x, y: pointer.y, t: t });
            if (path.length > TRAIL) path.pop();
          }
        }
      } else if (pointer.amt <= 0.002) {
        path.length = 0;
      }

      render();

      // step resolution down if this device cannot keep up (steady slowness only)
      if (dt > 0 && dt < HITCH && age > WARM_UP && step < QUALITY.length - 1) {
        judged += dt;
        judgedFrames++;
        if (judged >= 1) {
          if (judged / judgedFrames > Math.max(SLOW_FRAME, 1.25 / cap)) {
            quality = QUALITY[++step];
            resize();
          }
          judged = 0;
          judgedFrames = 0;
        }
      }
      schedule();
    }

    function drawStill() {
      time = P.startTime;
      path.length = 0;
      pointer.amt = 0;
      render();
    }

    function applyMode() {
      reduced = prefersReduced();
      small = isSmall();
      hook.reduced = reduced;
      hook.mobile = small;
      hook.visibility = fieldOpacity();
      resize();
      if (reduced) {
        if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
        cv.style.opacity = String(fieldOpacity()); // faint static frame, already scaled
        drawStill();
      } else {
        cv.style.opacity = String(fieldOpacity());
        last = 0;
        render();
        schedule();
      }
    }

    function onPointer(e) {
      if (reduced) return;
      pointer.tx = e.clientX;
      pointer.ty = cssH - e.clientY;
      pointer.inside = e.clientX >= 0 && e.clientX <= cssW && e.clientY >= 0 && e.clientY <= cssH;
      pointer.touch = e.pointerType === "touch";
      if (pointer.amt <= 0.002) due = 0;
      pointer.lastMove = nowMs();
      if (!pointer.seen || pointer.amt === 0) {
        pointer.x = pointer.lx = pointer.tx;
        pointer.y = pointer.ly = pointer.ty;
        pointer.seen = true;
      }
      schedule();
    }
    function onLeave() {
      pointer.inside = false;
      schedule();
    }
    function onEnd(e) {
      if (e && e.pointerType && e.pointerType !== "touch") return;
      pointer.inside = false;
      schedule();
    }
    function onVisibility() {
      last = 0;
      schedule();
    }

    cv.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      lost = true;
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
    });
    cv.addEventListener("webglcontextrestored", function () {
      lost = false;
      if (build()) { last = 0; render(); schedule(); }
    });

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("pointerup", onEnd, { passive: true });
    window.addEventListener("pointercancel", onEnd, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave, { passive: true });
    window.addEventListener("blur", onLeave, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    /* one re-measure per frame however many resize events arrive (a window drag fires dozens) */
    var resizeQueued = false;
    function onResize() {
      if (resizeQueued) return;
      resizeQueued = true;
      window.requestAnimationFrame(function () { resizeQueued = false; applyMode(); });
    }
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    window.addEventListener("pageshow", onVisibility, { passive: true });
    window.addEventListener("pagehide", function () {
      try { window.sessionStorage.setItem("dd-field", JSON.stringify({ t: time, at: Date.now() })); } catch (e) {}
    });
    if (window.matchMedia) {
      try {
        var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        if (mq.addEventListener) mq.addEventListener("change", applyMode);
        else if (mq.addListener) mq.addListener(applyMode);
      } catch (e) {}
    }

    applyMode();
  }

  function bootDeferred() {
    if (document.prerendering) {
      document.addEventListener("prerenderingchange", bootDeferred, { once: true });
      return;
    }
    var busy = !!(window.__ddLiquid && window.__ddLiquid.running);
    if (!busy) {
      try {
        var raw = sessionStorage.getItem("dd-pill-handoff");
        if (raw) {
          var h = JSON.parse(raw);
          if (h && Date.now() - (h.ts || 0) < 1200) busy = true;
        }
      } catch (e) {}
    }
    if (!busy) { boot(); return; }
    var done = false;
    function go() {
      if (done) return;
      done = true;
      window.removeEventListener("dd:liquid-idle", go);
      boot();
    }
    window.addEventListener("dd:liquid-idle", go, { once: true });
    window.setTimeout(go, 420);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootDeferred, { once: true });
  } else {
    bootDeferred();
  }
})();
