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
  // Safe CSS minifier: strips comments and collapses redundant whitespace without altering selectors or functions
  let out = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const lines = out.split('\n').map(l => l.trim()).filter(Boolean);
  out = lines.join('\n');
  out = out.replace(/\s*\{\s*/g, '{');
  out = out.replace(/\s*\}\s*/g, '}\n');
  out = out.replace(/;\s*\n/g, ';');
  out = out.replace(/;\}/g, '}');
  out = out.replace(/[ \t]{2,}/g, ' ');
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
html{background:#0a0a0a;color:#fff;font-family:"Geist",-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color-scheme:dark}
body{margin:0;min-height:100vh;background:#0a0a0a;color:#fff}
[hidden]{display:none!important}
html.dd-no-owner .tab-review{display:none!important}
`.trim() + '\n';
// v67: critical.css holds the full first-paint CSS; only seed it when missing or still the minimal v64 block.
const critPath = path.join(PUB, 'critical.css');
const critExisting = fs.existsSync(critPath) ? fs.readFileSync(critPath, 'utf8') : '';
if (!critExisting.includes('.sr-only')) fs.writeFileSync(critPath, criticalRaw, 'utf8');
console.log(`critical.css: ${(criticalRaw.length/1024).toFixed(1)}KB`);
