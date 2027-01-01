#!/usr/bin/env node
/**
 * Build minified CSS/JS assets and critical.css for Design Digest (zero dependencies).
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PUB = path.join(ROOT, 'public');

function minifyCSS(src) {
  // Remove /* ... */ comments safely
  let out = src.replace(/\/\*[\s\S]*?\*\//g, '');
  // Collapse whitespace around punctuation outside strings/urls
  // Keep spaces inside calc() and media queries intact
  const lines = out.split('\n').map(l => l.trim()).filter(Boolean);
  out = lines.join(' ');
  out = out.replace(/\s*([{}:;,>~])\s*/g, '$1');
  out = out.replace(/;}/g, '}');
  // Restore space after : in @media / @supports queries and around + - in calc()
  out = out.replace(/@media\(/g, '@media (');
  out = out.replace(/and\(/g, 'and (');
  out = out.replace(/not\(/g, 'not (');
  out = out.replace(/\)and/g, ') and');
  out = out.replace(/\)or/g, ') or');
  out = out.replace(/\s{2,}/g, ' ');
  return out.trim() + '\n';
}

function minifyJS(src) {
  // Tokenizer-based safe minifier: strips comments & collapses whitespace without breaking regexes, strings, or template literals
  let out = '';
  let i = 0;
  const n = src.length;
  let lastNonWs = '';
  let pendingNewline = false;

  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];

    // String literals
    if (ch === '"' || ch === "'" || ch === '`') {
      if (pendingNewline) { out += '\n'; pendingNewline = false; }
      const quote = ch;
      out += ch;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        if (c === '\\') { i++; if (i < n) out += src[i]; }
        else if (c === quote) { i++; break; }
        i++;
      }
      lastNonWs = quote;
      continue;
    }

    // Line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i++;
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    // Regex literal heuristic: after operators/keywords/openers
    if (ch === '/' && (lastNonWs === '' || '(=,:[!&|?{};+-*%^~<>\n'.includes(lastNonWs))) {
      if (pendingNewline) { out += '\n'; pendingNewline = false; }
      out += ch;
      i++;
      let inClass = false;
      while (i < n) {
        const c = src[i];
        out += c;
        if (c === '\\') { i++; if (i < n) out += src[i]; }
        else if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { i++; break; }
        else if (c === '\n') { i++; break; }
        i++;
      }
      lastNonWs = '/';
      continue;
    }

    // Whitespace
    if (ch === '\n' || ch === '\r') {
      if (out.length && out[out.length - 1] !== '\n') pendingNewline = true;
      i++;
      // skip leading spaces on next line
      while (i < n && (src[i] === ' ' || src[i] === '\t')) i++;
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      // collapse horizontal spaces
      while (i < n && (src[i] === ' ' || src[i] === '\t')) i++;
      if (!pendingNewline && out.length && !'\n({[,;:=+-*/&|!?<>'.includes(out[out.length - 1])) {
        const peek = src[i] || '';
        if (peek && !'\n)}],;:'.includes(peek)) out += ' ';
      }
      continue;
    }

    if (pendingNewline) {
      // Preserve newline to avoid ASI hazards
      out += '\n';
      pendingNewline = false;
    }
    out += ch;
    lastNonWs = ch;
    i++;
  }
  return out.trim() + '\n';
}

// 1. Minify theme.css
const cssRaw = fs.readFileSync(path.join(PUB, 'theme.css'), 'utf8');
const cssMin = minifyCSS(cssRaw);
fs.writeFileSync(path.join(PUB, 'theme.min.css'), cssMin, 'utf8');
console.log(`theme.css: ${(cssRaw.length/1024).toFixed(1)}KB -> theme.min.css: ${(cssMin.length/1024).toFixed(1)}KB`);

// 2. Minify JS files and syntax-check each
const jsFiles = ['liquid.js', 'review.js', 'glass.js', 'report.js', 'owner-key.js', 'swipe.js', 'feedback.js'];
for (const name of jsFiles) {
  const srcPath = path.join(PUB, name);
  if (!fs.existsSync(srcPath)) continue;
  const raw = fs.readFileSync(srcPath, 'utf8');
  const min = minifyJS(raw);
  const dstPath = path.join(PUB, name.replace(/\.js$/, '.min.js'));
  fs.writeFileSync(dstPath, min, 'utf8');
  execFileSync(process.execPath, ['--check', dstPath]);
  console.log(`${name}: ${(raw.length/1024).toFixed(1)}KB -> ${path.basename(dstPath)}: ${(min.length/1024).toFixed(1)}KB (ok)`);
}

// 3. Emit critical.css (self-hosted fonts + critical above-the-fold layout/chrome)
const criticalRaw = `
@font-face{font-family:'Geist';font-style:normal;font-weight:400 600;font-display:swap;src:url(/fonts/geist-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:'Geist Mono';font-style:normal;font-weight:400 500;font-display:swap;src:url(/fonts/geist-mono-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
:root{--bg:#0a0a0a;--surface:#0e0e0e;--text:#fff;--text-muted:#a1a1aa;--text-dim:#8b8b94;--border:rgba(255,255,255,.1);--sans:"Geist",-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;--mono:"Geist Mono",ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;--measure:760px;--topbar-h:53px;--bar-reserve:61px;--radius-card:20px;--radius-pill:999px}
*,*::before,*::after{box-sizing:border-box}
html{background:var(--bg);color:var(--text);font-family:var(--sans);-webkit-font-smoothing:antialiased;color-scheme:dark}
body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);font-family:var(--sans);font-size:15px;line-height:1.58}
[hidden]{display:none!important}
html.dd-no-owner .tab-review{display:none!important}
.topbar{position:fixed;top:8px;left:50%;transform:translateX(-50%);width:min(calc(100% - 24px),var(--measure));z-index:40;border-radius:var(--radius-card);background:rgba(18,18,20,.68);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(10px) saturate(140%);-webkit-backdrop-filter:blur(10px) saturate(140%)}
.topbar-inner{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px}
.tabs{display:inline-flex;align-items:center;gap:2px;position:relative;flex:1;min-width:0}
.tab{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 12px;border:0;border-radius:var(--radius-pill);background:transparent;color:var(--text-muted);font:500 13px/1 var(--sans);text-decoration:none;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}
.tab[aria-selected="true"],.tab[aria-current="page"]{color:#fff}
.wrap{max-width:var(--measure);margin:0 auto;padding:calc(var(--bar-reserve) + 20px) 16px 64px}
.masthead{margin-bottom:24px}
.mast-top{display:flex;justify-content:space-between;gap:12px;font:400 12px/1.4 var(--mono);color:var(--text-dim);margin-bottom:8px}
h1{margin:0;font-size:28px;line-height:1.18;font-weight:600;letter-spacing:-0.025em;color:#fff;text-wrap:balance}
@media(max-width:640px){.topbar{width:calc(100% - 16px)}.tab{height:42px;padding:0 10px;font-size:12px}.wrap{padding-top:calc(var(--bar-reserve) + 14px)}}
`.trim() + '\n';
fs.writeFileSync(path.join(PUB, 'critical.css'), criticalRaw, 'utf8');
console.log(`critical.css: ${(criticalRaw.length/1024).toFixed(1)}KB`);
