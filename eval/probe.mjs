/**
 * Score one branch against the preregistered tasks.
 *
 *   node eval/probe.mjs --branch <name>
 *   node eval/probe.mjs --workdir <checkout>
 *
 * Run this from a checkout that contains eval/probe.mjs (eval/harness).
 * Exit 0 when a score was produced. Exit 1 when the harness itself failed.
 * A low score is a result, not a harness failure.
 */
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const harnessRoot = resolve(here, "..");

const args = process.argv.slice(2);
function flag(name) {
  const i = args.indexOf(name);
  return i === -1 ? "" : args[i + 1] || "";
}

const branch = flag("--branch");
const workdirFlag = flag("--workdir");
if (!branch && !workdirFlag) {
  console.error("usage: node eval/probe.mjs --branch <name> | --workdir <path>");
  process.exit(1);
}

const chromeBin = existsSync("/usr/local/bin/google-chrome") ? "/usr/local/bin/google-chrome" : "google-chrome";

function git(cwd, gitArgs) {
  return execFileSync("git", gitArgs, { cwd, encoding: "utf8" }).trim();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  let workdir = workdirFlag ? resolve(workdirFlag) : "";
  let worktree = "";
  let sha = "";
  try {
    if (!workdir) {
      sha = git(harnessRoot, ["rev-parse", branch]);
      worktree = mkdtempSync(join(tmpdir(), "dd-probe-"));
      git(harnessRoot, ["worktree", "add", "--detach", worktree, sha]);
      workdir = worktree;
    } else {
      sha = git(workdir, ["rev-parse", "HEAD"]);
    }
    const tasks = {
      "reports-status": await scoreReports(workdir),
      "copy-link": await scoreCopyLink(workdir),
    };
    const mean = (tasks["reports-status"].score + tasks["copy-link"].score) / 2;
    const out = {
      branch: branch || null,
      workdir,
      sha,
      tasks,
      mean,
    };
    console.log(JSON.stringify(out, null, 2));
  } finally {
    if (worktree) {
      try {
        git(harnessRoot, ["worktree", "remove", "--force", worktree]);
      } catch {
        rmSync(worktree, { recursive: true, force: true });
      }
    }
  }
}

function point(id, ok, detail) {
  return { id, ok: Boolean(ok), detail };
}

function tally(points) {
  return { score: points.filter((p) => p.ok).length, max: points.length, points };
}

async function scoreReports(workdir) {
  const points = [];
  let page;
  try {
    page = await withPage(join(workdir, "public"), "/");
  } catch (err) {
    const fail = String(err && err.message ? err.message : err);
    if (/devtools|chrome did not/i.test(fail)) throw err;
    for (let i = 1; i <= 10; i++) points.push(point(i, false, fail));
    return tally(points);
  }
  try {
    const reports = JSON.parse(readFileSync(join(workdir, "public/reports/index.json"), "utf8"));
    const total = reports.length;
    const expect = (type, section) => reports.filter((ed) => {
      if (type !== "all" && ed.type !== type) return false;
      if (section !== "all" && !(ed.sections || []).includes(section)) return false;
      return true;
    }).length;

    const info = await page.eval(`(() => {
      const el = document.querySelector("#reports-status");
      const panel = document.querySelector("#panel-reports");
      return {
        exists: !!el,
        inPanel: !!(el && panel && panel.contains(el)),
        cls: el ? el.className : "",
        text: el ? el.textContent.trim() : null,
        cards: document.querySelectorAll("#reports-list .report-card").length,
        labels: Array.from(document.querySelectorAll(".tab-label")).map((n) => n.textContent.trim()),
        brand: document.querySelectorAll(".brand").length,
        back: document.querySelectorAll(".back").length,
        backText: Array.from(document.querySelectorAll("a,button")).some((n) => n.textContent.trim() === "Back"),
        tabCount: document.querySelectorAll(".tab-count").length,
        auth: document.querySelectorAll("#dd-auth").length,
        authInLiked: !!document.querySelector(".liked-filters #dd-auth"),
        authLabel: (document.querySelector(".dd-auth-label") || {}).textContent || "",
      };
    })()`);
    points.push(point(1, info.exists && info.inPanel && String(info.cls).split(/\s+/).includes("show-status"), JSON.stringify({ exists: info.exists, inPanel: info.inPanel, cls: info.cls })));
    points.push(point(2, info.text === "", `status ${JSON.stringify(info.text)}`));

    await page.eval(`document.querySelector('.filter[data-filter="type"][data-value="daily"]').click()`);
    const daily = await page.eval(`(() => ({
      text: (document.querySelector("#reports-status") || {}).textContent || "",
      cards: document.querySelectorAll("#reports-list .report-card").length,
    }))()`);
    const dailyText = String(daily.text).trim();
    const dailyOk = dailyText === `${expect("daily", "all")} of ${total}` && daily.cards === expect("daily", "all");
    points.push(point(3, dailyOk, `got ${JSON.stringify(dailyText)} cards=${daily.cards} want ${expect("daily", "all")} of ${total}`));

    await page.eval(`document.querySelector('.filter[data-filter="type"][data-value="all"]').click()`);
    await page.eval(`document.querySelector('.filter[data-filter="section"][data-value="all"]').click()`);
    const reset = await page.eval(`(() => { const el = document.querySelector("#reports-status"); return el ? el.textContent.trim() : null; })()`);
    points.push(point(4, reset === "", `status ${JSON.stringify(reset)}`));

    const combos = [];
    for (const type of ["all", "daily", "weekly", "adhoc"]) {
      for (const section of ["all", "web", "mobile", "graphics"]) {
        if (type !== "all") {
          await page.eval(`document.querySelector('.filter[data-filter="type"][data-value="${type}"]').click()`);
        } else {
          await page.eval(`document.querySelector('.filter[data-filter="type"][data-value="all"]').click()`);
        }
        await page.eval(`document.querySelector('.filter[data-filter="section"][data-value="${section}"]').click()`);
        const got = await page.eval(`(() => ({
          text: ((document.querySelector("#reports-status") || {}).textContent || "").trim(),
          cards: document.querySelectorAll("#reports-list .report-card").length,
          empty: !!document.querySelector("#reports-list .empty-state"),
        }))()`);
        const n = expect(type, section);
        const want = type === "all" && section === "all" ? "" : `${n} of ${total}`;
        const emptyOk = n !== 0 || got.empty;
        combos.push({ type, section, got: got.text, want, cards: got.cards, n, emptyOk, showing: got.text.includes("Showing") });
      }
    }
    const stressOk = combos.every((c) => c.got === c.want && c.cards === c.n && c.emptyOk && !c.showing);
    const bad = combos.filter((c) => c.got !== c.want || c.cards !== c.n || !c.emptyOk || c.showing);
    points.push(point(5, stressOk, bad.length ? JSON.stringify(bad.slice(0, 4)) : `${combos.length} combinations`));

    points.push(point(6, JSON.stringify(info.labels) === JSON.stringify(["Reports", "Library", "Liked"]) && info.tabCount === 0 && info.labels.every((l) => !/\d/.test(l)), JSON.stringify(info.labels)));
    points.push(point(7, info.brand === 0 && info.back === 0 && info.backText === false, `brand=${info.brand} back=${info.back}`));
    points.push(point(8, info.auth === 1 && info.authInLiked && info.authLabel.trim() === "Sign in", `auth=${info.auth} label=${JSON.stringify(info.authLabel)}`));

    const reportChrome = await page.evalAt("/reports/2026-12-06.html", `(() => {
      const bar = document.querySelector(".topbar");
      const labels = Array.from(document.querySelectorAll(".tab-label")).map((n) => n.textContent.trim());
      const current = document.querySelector('a.tab[href="/#reports"]');
      return {
        labels,
        current: current ? current.getAttribute("aria-current") : "",
        back: !!document.querySelector(".back") || Array.from(document.querySelectorAll("a,button")).some((n) => n.textContent.trim() === "Back"),
        auth: document.querySelectorAll("#dd-auth").length,
      };
    })()`);
    points.push(point(9, JSON.stringify(reportChrome.labels) === JSON.stringify(["Reports", "Library", "Liked"]) && reportChrome.current === "page" && !reportChrome.back && reportChrome.auth === 0, JSON.stringify(reportChrome)));

    const overflow = await page.evalAt("/", `(() => {
      const w = 390;
      return { scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth };
    })()`, { width: 390, height: 800 });
    points.push(point(10, overflow.scroll <= overflow.client + 1, JSON.stringify(overflow)));
  } catch (err) {
    const message = String(err && err.message ? err.message : err);
    if (/devtools|chrome did not/i.test(message)) throw err;
    while (points.length < 10) points.push(point(points.length + 1, false, message));
  } finally {
    await page.close();
  }
  return tally(points);
}

function readHtmlFiles(workdir) {
  const out = [];
  for (const dir of ["public/reports", "public/weekly"]) {
    const abs = join(workdir, dir);
    if (!existsSync(abs)) continue;
    for (const name of execFileSync("bash", ["-lc", `ls ${JSON.stringify(abs)}/*.html`], { encoding: "utf8" }).trim().split("\n")) {
      if (!name) continue;
      out.push({ rel: name.slice(workdir.length + 1), html: readFileSync(name, "utf8") });
    }
  }
  return out;
}

function textOf(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function articlesOf(html) {
  const arts = [];
  for (const m of html.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/g)) {
    const code = (m[1].match(/data-code="([^"]*)"/) || [])[1] || "";
    const buttons = [];
    for (const b of m[2].matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
      const cls = ((b[1].match(/class="([^"]*)"/) || [])[1] || "").split(/\s+/);
      if (!cls.includes("copy-link")) continue;
      buttons.push({
        type: (b[1].match(/\btype="([^"]*)"/) || [])[1] || "",
        code: (b[1].match(/data-code="([^"]*)"/) || [])[1] || "",
        text: textOf(b[2]),
      });
    }
    arts.push({ code, buttons });
  }
  return arts;
}

async function scoreCopyLink(workdir) {
  const points = [];
  const pages = readHtmlFiles(workdir);
  const arts = pages.flatMap((p) => articlesOf(p.html).map((a) => ({ ...a, rel: p.rel })));
  const oneEach = arts.length > 0 && arts.every((a) => a.buttons.length === 1);
  points.push(point(1, oneEach, `${arts.filter((a) => a.buttons.length === 1).length}/${arts.length} articles have one copy-link`));
  points.push(point(2, oneEach && arts.every((a) => a.buttons[0].text === "Copy link"), "button text"));
  points.push(point(3, oneEach && arts.every((a) => a.buttons[0].code === a.code && a.code), "data-code"));
  points.push(point(4, oneEach && arts.every((a) => a.buttons[0].type === "button"), "type=button"));

  const css = readFileSync(join(workdir, "public/theme.css"), "utf8");
  const glass = readFileSync(join(workdir, "public/glass.js"), "utf8");
  const selector = (glass.match(/var SELECTOR = "([^"]+)"/) || [])[1] || "";
  const glassy = /\.copy-link[^{]*\{[^}]*backdrop-filter\s*:\s*(?!none)/.test(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  const solid = oneEach && !selector.split(",").map((s) => s.trim()).includes(".copy-link") && !glassy;
  points.push(point(5, solid, glassy ? "backdrop-filter on .copy-link" : "solid"));

  let clickDetail = "";
  let clickOk = false;
  let clipOk = false;
  try {
    const samples = [
      { path: "/reports/2026-12-06.html", nth: 0 },
      { path: "/weekly/2026-12-01.html", nth: 0 },
      { path: "/reports/2026-12-06.html", nth: 1 },
    ];
    const results = [];
    for (const sample of samples) {
      const page = await withPage(join(workdir, "public"), sample.path);
      try {
        const got = await page.eval(`(() => {
          const buttons = Array.from(document.querySelectorAll("article.piece button.copy-link"));
          const btn = buttons[${sample.nth}];
          if (!btn) return { missing: true, n: buttons.length };
          const article = btn.closest("article");
          const code = (article.getAttribute("data-code") || "").toLowerCase();
          btn.click();
          const msg = article.querySelector(".save-msg");
          return {
            missing: false,
            msg: msg ? msg.textContent.trim() : "",
            copied: window.__copied,
            want: location.origin + location.pathname + "#" + code,
          };
        })()`);
        results.push({ path: sample.path, nth: sample.nth, ...got });
      } finally {
        await page.close();
      }
    }
    clickOk = results.length > 0 && results.every((r) => !r.missing && r.msg === "Copied");
    clipOk = results.length > 0 && results.every((r) => !r.missing && r.copied === r.want);
    clickDetail = JSON.stringify(results);
  } catch (err) {
    clickDetail = String(err && err.message ? err.message : err);
  }
  points.push(point(6, clickOk, clickDetail));
  points.push(point(7, clipOk, clickDetail));

  let twinDetail = "";
  let twinOk = false;
  try {
    execFileSync("python3", ["scripts/build-agent-index.py"], { cwd: workdir, stdio: "pipe" });
    const problems = [];
    for (const page of pages) {
      const h1 = textOf((page.html.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || "");
      const mdPath = page.rel.replace(/\.html$/, ".md");
      const md = readFileSync(join(workdir, mdPath), "utf8");
      if (!md.includes(h1)) problems.push(`${mdPath} missing title`);
      if (md.includes("Copy link")) problems.push(`${mdPath} contains Copy link`);
    }
    twinOk = problems.length === 0 && pages.length > 0;
    twinDetail = problems.join("; ") || `${pages.length} twins`;
    git(workdir, ["checkout", "--", "public/llms.txt", "public/effects/index.md", "public/reports", "public/weekly"]);
  } catch (err) {
    twinDetail = String(err && err.stderr ? err.stderr : err.message || err);
  }
  points.push(point(8, twinOk, twinDetail));

  const daily = readFileSync(join(workdir, "public/reports/2026-12-06.html"), "utf8");
  const bar = (daily.match(/<header class="topbar">([\s\S]*?)<\/header>/) || [])[1] || "";
  const labels = [...bar.matchAll(/<span class="tab-label">([^<]*)<\/span>/g)].map((m) => m[1].trim());
  const chromeOk = JSON.stringify(labels) === JSON.stringify(["Reports", "Library", "Liked"])
    && bar.includes('aria-current="page"')
    && !/>\s*Back\s*</.test(bar)
    && !bar.includes('class="back"');
  points.push(point(9, chromeOk, labels.join(", ")));

  let checks = "";
  let checksOk = false;
  try {
    execFileSync("node", ["--test"], { cwd: workdir, stdio: "pipe" });
    execFileSync("node", ["scripts/check-public.mjs"], { cwd: workdir, stdio: "pipe" });
    checksOk = true;
    checks = "node --test and check-public passed";
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString() : "";
    checks = (stderr || err.message || String(err)).slice(0, 500);
  }
  points.push(point(10, checksOk, checks));
  return tally(points);
}

function startServer(rootDir) {
  const root = resolve(rootDir);
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
  };
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith("/")) pathname += "index.html";
    if (pathname === "/") pathname = "/index.html";
    const file = resolve(root, "." + pathname);
    if (!file.startsWith(root + sep) && file !== root) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
    res.end(readFileSync(file));
  });
  return new Promise((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolvePromise({ server, port });
    });
  });
}

async function launchChrome() {
  const dir = mkdtempSync(join(tmpdir(), "dd-chrome-"));
  const port = await new Promise((done) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => done(p));
    });
  });
  const proc = spawn(chromeBin, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${dir}`,
    "about:blank",
  ], { stdio: "ignore" });
  let version;
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) {
        version = await res.json();
        break;
      }
    } catch { /* chrome still starting */ }
    await sleep(100);
  }
  if (!version) {
    proc.kill("SIGKILL");
    throw new Error("chrome did not open a devtools port");
  }
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((ok, err) => {
    ws.addEventListener("open", ok);
    ws.addEventListener("error", () => err(new Error("devtools websocket failed")));
  });
  let next = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const item = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) item.reject(new Error(JSON.stringify(msg.error)));
      else item.resolve(msg.result);
    }
  });
  function send(method, params = {}, sessionId) {
    const id = ++next;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    ws.send(JSON.stringify(payload));
    return new Promise((resolvePromise, reject) => pending.set(id, { resolve: resolvePromise, reject }));
  }
  return {
    async close() {
      try { ws.close(); } catch { /* already closed */ }
      proc.kill("SIGKILL");
      rmSync(dir, { recursive: true, force: true });
    },
    async open(url, metrics) {
      const { targetId } = await send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      await send("Page.enable", {}, sessionId);
      await send("Runtime.enable", {}, sessionId);
      await send("Page.addScriptToEvaluateOnNewDocument", {
        source: `(() => {
          window.__copied = null;
          const write = (t) => { window.__copied = String(t); return Promise.resolve(); };
          try {
            if (!navigator.clipboard) Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
            else navigator.clipboard.writeText = write;
          } catch (e) {
            navigator.clipboard = { writeText: write };
          }
        })();`,
      }, sessionId);
      const width = metrics?.width || 1100;
      const height = metrics?.height || 800;
      await send("Emulation.setDeviceMetricsOverride", {
        width, height, deviceScaleFactor: 1, mobile: width < 500,
      }, sessionId);
      await send("Page.navigate", { url }, sessionId);
      const deadline = Date.now() + 8000;
      let ready = false;
      while (Date.now() < deadline) {
        const { result } = await send("Runtime.evaluate", {
          expression: "document.readyState === 'complete'",
          returnByValue: true,
        }, sessionId);
        if (result && result.value) { ready = true; break; }
        await sleep(50);
      }
      if (!ready) throw new Error("page did not finish loading " + url);
      return {
        async eval(expression) {
          const { result, exceptionDetails } = await send("Runtime.evaluate", {
            expression,
            returnByValue: true,
          }, sessionId);
          if (exceptionDetails) {
            throw new Error(exceptionDetails.text || exceptionDetails.exception?.description || "eval failed");
          }
          return result ? result.value : undefined;
        },
        async close() {
          await send("Target.closeTarget", { targetId });
        },
      };
    },
  };
}

async function withPage(publicDir, pathname) {
  const { server, port } = await startServer(publicDir);
  let browser;
  try {
    browser = await launchChrome();
    const page = await browser.open(`http://127.0.0.1:${port}${pathname}`);
    if (pathname === "/") {
      const deadline = Date.now() + 8000;
      let cards = 0;
      while (Date.now() < deadline) {
        cards = await page.eval("document.querySelectorAll('#reports-list .report-card, #reports-list .empty-state').length");
        if (cards > 0) break;
        await sleep(50);
      }
      if (!cards) throw new Error("reports list did not render");
    }
    return {
      eval: (expression) => page.eval(expression),
      async evalAt(nextPath, expression, metrics) {
        const other = await browser.open(`http://127.0.0.1:${port}${nextPath}`, metrics);
        try {
          if (nextPath === "/") {
            const deadline = Date.now() + 8000;
            while (Date.now() < deadline) {
              const n = await other.eval("document.querySelectorAll('#reports-list .report-card').length");
              if (n > 0) break;
              await sleep(50);
            }
          }
          return await other.eval(expression);
        } finally {
          await other.close();
        }
      },
      async close() {
        await page.close();
        await browser.close();
        await new Promise((r) => server.close(r));
      },
    };
  } catch (err) {
    if (browser) await browser.close();
    await new Promise((r) => server.close(r));
    throw err;
  }
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
