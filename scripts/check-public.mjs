/**
 * Executable stand-in for the agent-facing prose that used to restate these rules.
 * Exit 1 and print one line per violation.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const ASSET_NAMES = [
  "theme.css",
  "halftone.js",
  "glass.js",
  "liquid.js",
  "owner-key.js",
  "report.js",
  "link-previews.json",
];
const PAGE_ASSETS = ["theme.css", "halftone.js", "glass.js", "liquid.js", "owner-key.js"];
const TRACKED_PUBLIC_MAX = 120 * 1024;
const MEDIA_IMAGE_MAX = 2 * 1024 * 1024;
const MEDIA_OTHER_MAX = 8 * 1024 * 1024;
const IMAGE_EXT = new Set([".webp", ".png", ".jpg", ".jpeg", ".gif", ".avif", ".svg"]);
const MEDIA_DIRS = ["public/media", "public/reports/media", "public/weekly/media"];
const TAB_LABELS = ["Reports", "Library", "Liked"];
const AUTHOR_NAME = "design-digest";
const AUTHOR_EMAIL = "noreply@users.noreply.github.com";

const FORBIDDEN_PUBLIC = [
  [/Asia\/Taipei/, "timezone name"],
  [/ledger\.json/, "ledger filename"],
  [/Local ledger/, "local-ledger wording"],
  [/hearts write to/, "ledger storage wording"],
  [/taste-profile/, "private taste profile"],
  [/\/Users\//, "local home path"],
  [/\/home\/[A-Za-z0-9._-]+/, "local home path"],
  [/design-digest-prefs/, "local prefs path"],
  [/cloudflare-account-id/, "account id filename"],
  [/owner-x-user-id/, "owner id filename"],
  [/What your hearts taught me/, "scrapped taught heading"],
  [/Mid-week test edition/, "test-edition wording"],
  [/\.dev\.vars/, "local secrets file"],
  [/BEGIN OPENSSH PRIVATE KEY/, "private key"],
  [/AKIA[0-9A-Z]{16}/, "cloud access key"],
];

const HEADER_RULES = [
  ["/media/*", { "Cache-Control": "public, max-age=31536000, immutable" }],
  ["/reports/media/*", { "Cache-Control": "public, max-age=31536000, immutable" }],
  ["/weekly/media/*", { "Cache-Control": "public, max-age=31536000, immutable" }],
  ["/", { "Cache-Control": "no-cache" }],
  ["/index.html", { "Cache-Control": "no-cache" }],
  ["/reports/index.json", { "Cache-Control": "no-store" }],
  ["/weekly/index.json", { "Cache-Control": "no-store" }],
  ["/theme.css", { "Cache-Control": "public, max-age=3600" }],
  ["/halftone.js", { "Cache-Control": "public, max-age=3600" }],
  ["/report.js", { "Cache-Control": "public, max-age=3600" }],
  ["/glass.js", { "Cache-Control": "public, max-age=3600" }],
  ["/liquid.js", { "Cache-Control": "public, max-age=3600" }],
  ["/llms.txt", { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" }],
  ["/effects/*", { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=300" }],
  ["/reports/*.md", { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=300" }],
  ["/weekly/*.md", { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=300" }],
  ["/link-previews.json", { "Cache-Control": "public, max-age=300" }],
];

export function collectErrors(repo = root) {
  const errors = [];
  const version = readAssetVersion(repo, errors);
  if (version != null) {
    checkAssetVersions(repo, version, errors);
    checkPages(repo, version, errors);
  }
  checkPublicCopy(repo, errors);
  checkStylesheet(repo, errors);
  checkGlassSelector(repo, errors);
  checkHeaders(repo, errors);
  checkGitignore(repo, errors);
  checkMediaBudget(repo, errors);
  checkTrackedSize(repo, errors);
  checkAuthors(repo, errors);
  checkSecretEcho(repo, errors);
  checkEffectGuides(repo, errors);
  checkGeneratedFresh(repo, errors);
  return errors;
}

function read(repo, rel) {
  return readFileSync(join(repo, rel), "utf8");
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function readAssetVersion(repo, errors) {
  const rel = "src/asset-version.js";
  let text;
  try {
    text = read(repo, rel);
  } catch {
    errors.push(`${rel} is missing`);
    return null;
  }
  const m = text.match(/export const ASSET_VERSION = (\d+);/);
  if (!m) {
    errors.push(`${rel} must export ASSET_VERSION as a decimal integer`);
    return null;
  }
  const scrub = read(repo, "scripts/scrub-public-copy.py");
  if (!scrub.includes("load_asset_version")) {
    errors.push("scripts/scrub-public-copy.py must read ASSET_VERSION from src/asset-version.js");
  }
  if (/^\s*ASSET_VERSION\s*=\s*\d+/m.test(scrub)) {
    errors.push("scripts/scrub-public-copy.py hardcodes ASSET_VERSION; read it from src/asset-version.js");
  }
  const worker = read(repo, "src/worker.js");
  if (!worker.includes('from "./asset-version.js"')) {
    errors.push("src/worker.js must import ASSET_VERSION from ./asset-version.js");
  }
  if (/\?v=\d+/.test(worker)) {
    errors.push("src/worker.js hardcodes ?v=N; use ASSET_VERSION");
  }
  return Number(m[1]);
}

function checkAssetVersions(repo, version, errors) {
  const files = walk(join(repo, "public")).filter((p) => /\.(html|js)$/.test(p));
  files.push(join(repo, "src/worker.js"));
  const re = new RegExp(`/(${ASSET_NAMES.map(escapeReg).join("|")})\\?v=(\\d+)`, "g");
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(re)) {
      if (Number(match[2]) !== version) {
        errors.push(`${relative(repo, file)} serves ${match[1]}?v=${match[2]}; ASSET_VERSION is ${version}`);
      }
    }
  }
}

function escapeReg(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function htmlFiles(repo) {
  return walk(join(repo, "public")).filter((p) => p.endsWith(".html"));
}

function checkPages(repo, version, errors) {
  for (const file of htmlFiles(repo)) {
    const rel = relative(repo, file);
    const html = readFileSync(file, "utf8");
    const isHome = rel === "public/index.html";
    const isReport = rel.startsWith("public/reports/") || rel.startsWith("public/weekly/");
    for (const name of PAGE_ASSETS) {
      if (!html.includes(`/${name}?v=${version}`)) {
        errors.push(`${rel} is missing /${name}?v=${version}`);
      }
    }
    if (isReport && !html.includes(`/report.js?v=${version}`)) {
      errors.push(`${rel} is missing /report.js?v=${version}`);
    }
    if (isHome && html.includes("/report.js")) {
      errors.push("public/index.html must not load report.js");
    }
    if (isReport && !html.includes('rel="alternate" type="text/markdown"')) {
      errors.push(`${rel} is missing the markdown alternate link`);
    }
    const top = html.match(/<header class="topbar">([\s\S]*?)<\/header>/);
    if (!top) {
      errors.push(`${rel} is missing the shared top bar`);
      continue;
    }
    const bar = top[1];
    const labels = [...bar.matchAll(/<span class="tab-label">([^<]*)<\/span>/g)].map((m) => m[1].trim());
    if (labels.join("|") !== TAB_LABELS.join("|")) {
      errors.push(`${rel} tab labels are ${JSON.stringify(labels)}; expected ${TAB_LABELS.join(", ")}`);
    }
    if (/class="brand"|class="back"|>\s*Back\s*</.test(bar) || /class="tab-count"/.test(html)) {
      errors.push(`${rel} reintroduces a brand lockup, Back control, or tab count`);
    }
    for (const badge of bar.matchAll(/<span class="tab-badge"[^>]*>([^<]*)<\/span>/g)) {
      if (badge[1].trim() !== "New") {
        errors.push(`${rel} tab badge must read New, not ${JSON.stringify(badge[1].trim())}`);
      }
    }
    if (isHome) {
      if (!bar.includes('data-liquid-group="aria-selected"') || !bar.includes('role="tablist"')) {
        errors.push("public/index.html top bar must be an aria-selected tablist");
      }
      if (!/<h1 class="sr-only">Design Craft Collection<\/h1>/.test(html)) {
        errors.push('public/index.html h1 must stay visually hidden as "Design Craft Collection"');
      }
      const auths = html.match(/id="dd-auth"/g) || [];
      if (auths.length !== 1 || !/class="filters liked-filters"[\s\S]*id="dd-auth"/.test(html)) {
        errors.push("Sign in must be the single #dd-auth control inside the Liked filter row");
      }
      if (!html.includes('<span class="dd-auth-label">Sign in</span>')) {
        errors.push('the static Sign in label must read "Sign in"');
      }
      if (!html.includes('placeholder="Search"')) {
        errors.push('search fields must use the placeholder "Search"');
      }
      const reportsPanel = html.slice(html.indexOf('id="panel-reports"'), html.indexOf('id="panel-library"'));
      const statusAt = reportsPanel.indexOf('<p class="show-status" id="reports-status"></p>');
      const filtersAt = reportsPanel.indexOf('class="filters"');
      const listAt = reportsPanel.indexOf('id="reports-list"');
      if (statusAt < 0 || !(filtersAt !== -1 && statusAt > filtersAt && listAt > statusAt)) {
        errors.push("#reports-status must sit after the Reports filters and before #reports-list");
      }
      if (!html.includes('el.textContent = reportsLoaded && active ? visible + " of " + reports.length : ""')) {
        errors.push('Reports filter status must be "N of M" while Type or Section is not All, and empty when both are All');
      }
      if (!/JSON\.stringify\(\{\s*badge:/.test(html)) {
        errors.push("dd-tabs in localStorage must store only the New badge");
      }
    }
    if (isReport) {
      if (!bar.includes('data-liquid-group="aria-current"')) {
        errors.push(`${rel} top bar must be aria-current links`);
      }
      for (const href of ["/#reports", "/#library", "/#liked"]) {
        if (!bar.includes(`href="${href}"`)) errors.push(`${rel} top bar is missing ${href}`);
      }
      if (!/href="\/#reports"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/#reports"/.test(bar) && !bar.includes('href="/#reports" data-tab="reports" aria-current="page"')) {
        errors.push(`${rel} Reports tab must be aria-current="page"`);
      }
      if (/id="dd-auth"/.test(html)) errors.push(`${rel} must not carry a second Sign in control`);
      for (const art of html.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/g)) {
        const code = (art[1].match(/data-code="([^"]+)"/) || [])[1];
        if (!code) continue;
        const buttons = [...art[2].matchAll(/<button type="button" class="copy-link" data-code="([^"]*)">Copy link<\/button>/g)];
        if (buttons.length !== 1 || buttons[0][1] !== code) {
          errors.push(`${rel} piece ${code} must contain one Copy link button with data-code="${code}"`);
        }
      }
    }
    if (!html.includes("<footer></footer>")) errors.push(`${rel} site footer must stay empty`);
    if (html.includes("Design craft ·")) errors.push(`${rel} uses the retired "Design craft ·" kicker`);
    if (/<hr[\s>]/i.test(html)) errors.push(`${rel} contains an <hr> divider`);
    if (/\bonunload\b|addEventListener\(\s*["']unload["']/.test(html)) {
      errors.push(`${rel} registers an unload handler (blocks back/forward cache)`);
    }
    if (!html.includes('classList.add("dd-soft")')) {
      errors.push(`${rel} is missing the same-origin dd-soft head script`);
    }
    const icons = bar.match(/<svg class="tab-icon"/g) || [];
    if (icons.length !== 3) errors.push(`${rel} must have exactly three tab icons`);
    for (const src of html.matchAll(/<(?:img|source)\b[^>]*(?:src|data-src)="([^"]+)"/g)) {
      if (/^https?:/i.test(src[1])) errors.push(`${rel} hotlinks an image: ${src[1]}`);
    }
  }
  const homeJs = read(repo, "public/index.html") + "\n" + read(repo, "public/report.js");
  if (/addEventListener\(\s*["']unload["']/.test(homeJs)) {
    errors.push("an unload listener blocks the back/forward cache");
  }
  const reportJs = read(repo, "public/report.js");
  if (/st\.count|"count"\s*:/.test(reportJs)) {
    errors.push("report.js must not revive tab counts from dd-tabs");
  }
  if (!reportJs.includes('navigator.clipboard.writeText(location.origin + location.pathname + "#" + code.toLowerCase())')) {
    errors.push("report.js must copy location.origin + location.pathname + '#' + code.toLowerCase()");
  }
  if (!reportJs.includes('msg.textContent = "Copied"')) {
    errors.push('report.js must set the piece .save-msg text to "Copied"');
  }
  const ownerKey = read(repo, "public/owner-key.js");
  if (!ownerKey.includes("html.dd-no-owner button.heart{display:none")) {
    errors.push("visitors must not see heart controls (owner-key.js hides them)");
  }
  if (!ownerKey.includes('owner ? "Sign out" : "Sign in"')) {
    errors.push('the signed-in auth pill must read "Sign out"');
  }
}

function checkPublicCopy(repo, errors) {
  const files = walk(join(repo, "public")).filter((p) =>
    [".html", ".js", ".css", ".json", ".md", ".txt"].includes(extname(p))
  );
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const [re, why] of FORBIDDEN_PUBLIC) {
      if (re.test(text)) errors.push(`${relative(repo, file)} contains forbidden public copy (${why})`);
    }
    const rel = relative(repo, file);
    if (/\.(html|js|css)$/.test(file) && text.includes("Showing ")) {
      errors.push(`${rel} uses a "Showing …" status line`);
    }
    if (rel.endsWith(".md") && (rel.startsWith("public/reports/") || rel.startsWith("public/weekly/")) && text.includes("Copy link")) {
      errors.push(`${rel} must not include the Copy link control label`);
    }
  }
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function atRuleBody(css, prelude) {
  const found = atRuleBodies(css, prelude, true);
  return found.length ? found[0] : null;
}

function atRuleBodies(css, prelude, exact = false) {
  const at = prelude.replace(/\s+/g, " ");
  const found = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    const selector = css.slice(i, open).trim().replace(/\s+/g, " ");
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth) {
      if (css[j] === "{") depth += 1;
      else if (css[j] === "}") depth -= 1;
      j += 1;
    }
    const matched = exact ? selector === at : selector === at || selector.startsWith(at + " ");
    if (matched) found.push(css.slice(open + 1, j - 1));
    i = j;
  }
  return found;
}

function walkCss(css, fn) {
  function rec(text) {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) break;
      const selector = text.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth) {
        if (text[j] === "{") depth += 1;
        else if (text[j] === "}") depth -= 1;
        j += 1;
      }
      const body = text.slice(open + 1, j - 1);
      if (selector.startsWith("@")) rec(body);
      else if (selector) fn(selector, body);
      i = j;
    }
  }
  rec(stripComments(css));
}

function checkStylesheet(repo, errors) {
  const css = read(repo, "public/theme.css");
  if (!/\.topbar\s*\{[^}]*position:\s*fixed/.test(stripComments(css))) {
    errors.push(".topbar must be position: fixed");
  }
  let libCardBlurNone = false;
  walkCss(css, (selector, body) => {
    const sel = selector.replace(/\s+/g, " ");
    if (/(^|,)\s*\.lib-card\s*(,|\{|$)/.test(sel + "{") || sel.split(",").some((s) => s.trim() === ".lib-card")) {
      if (/backdrop-filter:\s*none/.test(body)) libCardBlurNone = true;
    }
    for (const solid of [".heart", ".dd-auth", ".btn-primary", ".copy-link"]) {
      if (sel.split(",").some((s) => s.trim().startsWith(solid)) && /backdrop-filter\s*:/.test(body) && !/backdrop-filter:\s*none/.test(body)) {
        errors.push(`${solid} must stay solid (no backdrop-filter) in ${sel}`);
      }
    }
    if (/^(html|body|\.wrap|\.panel)(\s*,\s*(html|body|\.wrap|\.panel))*$/.test(sel) && /(?:^|;)\s*opacity\s*:/.test(body)) {
      errors.push(`opacity on ${sel} cuts glass off from the field`);
    }
    for (const part of body.split(";")) {
      const decl = part.trim();
      const radius = decl.match(/^border-radius:\s*(.+)$/);
      if (radius && /\d+px/.test(radius[1]) && !/^0(px)?$/.test(radius[1].trim())) {
        errors.push(`border-radius must use a token (${sel}: ${radius[1].trim()})`);
      }
      const z = decl.match(/^z-index:\s*(.+)$/);
      if (z && !/^var\(--z-[\w-]+\)$/.test(z[1].trim()) && !/^(-1|0|1)$/.test(z[1].trim())) {
        errors.push(`z-index must use a token or -1/0/1 (${sel}: ${z[1].trim()})`);
      }
    }
    if (!sel.includes(":root")) {
      for (const hex of body.matchAll(/#([0-9a-fA-F]{3,8})\b/g)) {
        const value = hex[1].toLowerCase();
        if (value !== "000" && value !== "fff" && value !== "ffffff") {
          errors.push(`raw color #${hex[1]} outside :root (${sel})`);
        }
      }
    }
    if ((sel.includes("::before") || sel.includes("::after")) && /border-radius:\s*inherit/.test(body)) {
      /* corner-shape is set on these in the @supports block; checked below */
    }
  });
  if (!libCardBlurNone) errors.push(".lib-card must set backdrop-filter: none (it is not glass)");
  const supports = atRuleBody(stripComments(css), "@supports (corner-shape: superellipse(1.8))");
  if (supports == null) {
    errors.push("missing the R2 @supports (corner-shape: superellipse(1.8)) block");
  } else if (!supports.includes(".topbar-inner::before") || !supports.includes("corner-shape: var(--corner)")) {
    errors.push("R2 corners must set corner-shape on .topbar-inner::before (it is not inherited)");
  }
  for (const body of atRuleBodies(stripComments(css), "@keyframes")) {
    if (/backdrop-filter/.test(body)) errors.push("do not animate backdrop-filter");
  }
  const plain = stripComments(css);
  for (const needle of [
    "@media (pointer: coarse), (max-width: 640px)",
    "@media (prefers-reduced-motion: reduce)",
    "@media (prefers-reduced-transparency: reduce)",
    "@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))",
  ]) {
    if (!plain.includes(needle)) errors.push(`theme.css is missing the fallback ${needle}`);
  }
}

function checkGlassSelector(repo, errors) {
  const js = read(repo, "public/glass.js");
  const m = js.match(/var SELECTOR = "([^"]+)"/);
  if (!m) {
    errors.push("public/glass.js is missing var SELECTOR");
    return;
  }
  for (const banned of [".lib-card", ".heart", ".btn-primary", ".dd-auth", ".copy-link", "button"]) {
    if (m[1].split(",").map((s) => s.trim()).includes(banned)) {
      errors.push(`glass.js SELECTOR must not lens ${banned}`);
    }
  }
  if (!m[1].includes(".topbar-inner") || !m[1].includes(".tab-pill")) {
    errors.push("glass.js SELECTOR must include .topbar-inner and .tab-pill");
  }
  if (!js.includes("var MAX_LENSED = 6")) errors.push("glass.js must keep the 6-lens cap");
}

function parseHeaders(text) {
  const blocks = new Map();
  let path = null;
  let headers = null;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    if (!line.startsWith(" ") && !line.startsWith("\t")) {
      path = line.trim();
      headers = {};
      blocks.set(path, headers);
    } else if (path && line.includes(":")) {
      const idx = line.indexOf(":");
      headers[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
  return blocks;
}

function checkHeaders(repo, errors) {
  let blocks;
  try {
    blocks = parseHeaders(read(repo, "public/_headers"));
  } catch {
    errors.push("public/_headers is missing");
    return;
  }
  for (const [path, want] of HEADER_RULES) {
    const got = blocks.get(path);
    if (!got) {
      errors.push(`public/_headers is missing ${path}`);
      continue;
    }
    for (const [key, value] of Object.entries(want)) {
      if (got[key] !== value) errors.push(`public/_headers ${path} ${key} is ${JSON.stringify(got[key] || "")}; expected ${JSON.stringify(value)}`);
    }
  }
}

function checkGitignore(repo, errors) {
  const text = read(repo, ".gitignore");
  for (const line of [
    "public/media/",
    "public/reports/media/",
    "public/weekly/media/",
    "ledger.json",
    ".dev.vars",
    ".env",
    "taste-profile.md",
    "owner-key.txt",
  ]) {
    if (!text.includes(line)) errors.push(`.gitignore must ignore ${line}`);
  }
}

function git(args, repo) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" });
}

function checkMediaBudget(repo, errors) {
  let tracked = "";
  try {
    tracked = git(["ls-files", "--", ...MEDIA_DIRS], repo);
  } catch {
    errors.push("git ls-files failed while checking media");
    return;
  }
  if (tracked.trim()) errors.push("media is tracked in git:\n" + tracked.trim());
  for (const rel of MEDIA_DIRS) {
    const dir = join(repo, rel);
    if (!existsSync(dir)) continue;
    for (const file of walk(dir)) {
      const size = statSync(file).size;
      const ext = extname(file).toLowerCase();
      const cap = IMAGE_EXT.has(ext) ? MEDIA_IMAGE_MAX : MEDIA_OTHER_MAX;
      if (size > cap) {
        errors.push(`${relative(repo, file)} is ${size} bytes; cap is ${cap}`);
      }
    }
  }
}

function checkTrackedSize(repo, errors) {
  let listed = "";
  try {
    listed = git(["ls-files", "--", "public"], repo);
  } catch {
    errors.push("git ls-files failed while checking public asset size");
    return;
  }
  for (const rel of listed.split("\n").filter(Boolean)) {
    const file = join(repo, rel);
    if (!existsSync(file)) continue;
    const size = statSync(file).size;
    if (size > TRACKED_PUBLIC_MAX) errors.push(`${rel} is ${size} bytes; tracked public cap is ${TRACKED_PUBLIC_MAX}`);
  }
}

function checkAuthors(repo, errors) {
  let log = "";
  try {
    log = git(["log", "--format=%an%x09%ae"], repo);
  } catch {
    errors.push("git log failed while checking commit authors");
    return;
  }
  const lines = log.split("\n").filter(Boolean);
  if (!lines.length) {
    errors.push("git history is empty");
    return;
  }
  for (const line of lines) {
    const [name, email] = line.split("\t");
    if (name !== AUTHOR_NAME || email !== AUTHOR_EMAIL) {
      errors.push(`commit author must be ${AUTHOR_NAME} <${AUTHOR_EMAIL}>; found ${line}`);
    }
  }
}

function checkSecretEcho(repo, errors) {
  for (const rel of ["scripts/deploy.sh", "scripts/env.sh", "scripts/publish.sh", "scripts/seed-d1.sh", "scripts/pull-likes.sh"]) {
    const text = read(repo, rel);
    if (/echo[^\n#]*\$(OWNER_KEY|CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID|GITHUB_TOKEN|SESSION_SECRET)\b/.test(text)) {
      errors.push(`${rel} echoes a secret`);
    }
  }
}

function checkEffectGuides(repo, errors) {
  const dir = join(repo, "public/effects");
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".md") || name === "index.md") continue;
    const text = readFileSync(join(dir, name), "utf8");
    if (!text.startsWith("---\n")) {
      errors.push(`public/effects/${name} is missing front matter`);
      continue;
    }
    const end = text.indexOf("\n---\n", 4);
    const fm = end === -1 ? "" : text.slice(4, end);
    if (!/^title:/m.test(fm) || !/^summary:/m.test(fm)) {
      errors.push(`public/effects/${name} front matter needs title and summary`);
    }
  }
}

function checkGeneratedFresh(repo, errors) {
  const paths = ["public/llms.txt", "public/effects/index.md", "public/reports", "public/weekly"];
  let before = "";
  try {
    before = git(["status", "--porcelain", "--", ...paths], repo);
  } catch {
    errors.push("git status failed before regenerating agent files");
    return;
  }
  if (before.trim()) {
    errors.push("generated agent files are dirty, so freshness was not checked");
    return;
  }
  try {
    execFileSync("python3", ["scripts/build-agent-index.py"], { cwd: repo, stdio: "pipe" });
  } catch (err) {
    errors.push("scripts/build-agent-index.py failed: " + (err.stderr?.toString() || err.message));
    return;
  }
  const diff = git(["diff", "--name-only", "--", ...paths], repo);
  if (diff.trim()) {
    git(["checkout", "--", ...paths], repo);
    errors.push("generated files drifted from scripts/build-agent-index.py: " + diff.trim().replaceAll("\n", ", "));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const errors = collectErrors(root);
  for (const error of errors) console.error(error);
  if (errors.length) {
    console.error(`${errors.length} check${errors.length === 1 ? "" : "s"} failed`);
    process.exit(1);
  }
  console.log("public checks passed");
}
