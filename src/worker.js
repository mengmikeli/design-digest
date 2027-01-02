/**
 * Design Digest API Worker.
 * Public routes: GET /api/likes, GET /api/pieces, GET /api/me.
 * Owner writes accept a Sign in with X session cookie or the OWNER_KEY secret.
 */

const WEIGHT_DELTA = 0.25;
const ASSET_VERSION = 74;

const CACHE_KEY_PIECES = "https://cache.x.tasteful.work/api/pieces/v74";
const CACHE_KEY_LIKES = "https://cache.x.tasteful.work/api/likes/v74";

async function bustPublicCache() {
  try {
    const c = caches.default;
    await Promise.all([c.delete(CACHE_KEY_PIECES), c.delete(CACHE_KEY_LIKES)]);
  } catch {}
}


const VOLUME_LABELS = {
  insight: "Insight",
  web: "Web & Front-End",
  mobile: "Mobile & Native",
  graphics: "Web Graphics",
  design: "Design beyond code",
};

const SOURCE_VOLUME = {
  "design-web": "web",
  "design-mobile": "mobile",
  "design-graphics": "graphics",
};

const AUTH_HOSTS = new Set([
  "x.tasteful.work",
  "design-digest.meng-mike-li.workers.dev",
  "localhost",
  "127.0.0.1",
]);
const SESSION_COOKIE = "dd_session";
const OAUTH_COOKIE = "dd_oauth";
const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
const OAUTH_MAX_AGE = 10 * 60;
const OAUTH_AUTHORIZE = "https://x.com/i/oauth2/authorize";
const OAUTH_TOKEN = "https://api.x.com/2/oauth2/token";
const OAUTH_ME = "https://api.x.com/2/users/me";
const OAUTH_SCOPES = "users.read tweet.read";

export default {
  async fetch(request, env, ctx) {
    try {
      return await handle(request, env);
    } catch (err) {
      return json({ error: "server error" }, 500);
    }
  },
};

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/auth/login" && request.method === "GET") {
    return await authLogin(request, env, url);
  }
  if (path === "/auth/callback" && request.method === "GET") {
    return await authCallback(request, env, url);
  }
  if (path === "/auth/logout" && request.method === "GET") {
    return authLogout(url);
  }
  if (path === "/api/me" && request.method === "GET") {
    const owner = await ownerOk(request, env);
    return json({ owner: Boolean(owner) }, 200, { "Cache-Control": "no-store" });
  }

  if (path === "/api/likes" && request.method === "GET") {
    const fresh = url.searchParams.get("fresh") === "1";
    if (!fresh) {
      try {
        const hit = await caches.default.match(CACHE_KEY_LIKES);
        if (hit) return hit;
      } catch {}
    }
    const ledger = await loadLedger(env);
    const codes = likedCodes(ledger);
    const cc = fresh ? "no-store" : "public, max-age=15, stale-while-revalidate=120";
    const res = json({ liked: codes, count: codes.length }, 200, { "Cache-Control": cc });
    if (!fresh) {
      try { await caches.default.put(CACHE_KEY_LIKES, res.clone()); } catch {}
    }
    return res;
  }

  if (path === "/api/pieces" && request.method === "GET") {
    const hasQuery = Array.from(url.searchParams.keys()).length > 0;
    if (!hasQuery) {
      try {
        const hit = await caches.default.match(CACHE_KEY_PIECES);
        if (hit) return hit;
      } catch {}
    }
    const payload = await piecesPayload(env, url.searchParams);
    const fresh = url.searchParams.get("fresh") === "1";
    const cc = fresh ? "no-store" : "public, max-age=30, stale-while-revalidate=300";
    const res = json(payload, 200, { "Cache-Control": cc });
    if (!hasQuery) {
      try { await caches.default.put(CACHE_KEY_PIECES, res.clone()); } catch {}
    }
    return res;
  }

  if (path === "/api/ledger" && request.method === "GET") {
    if (!(await ownerOk(request, env))) return json({ error: "unauthorized" }, 401);
    const ledger = await loadLedger(env);
    return json(ledger, 200, { "Cache-Control": "no-store" });
  }

  if (path === "/api/ledger" && request.method === "PUT") {
    if (!(await ownerOk(request, env))) return json({ error: "unauthorized" }, 401);
    const ledger = await request.json();
    if (!ledger || !Array.isArray(ledger.pieces) || !ledger.pieces.length) return json({ error: "bad ledger" }, 400);
    await saveLedger(env, ledger);
    return json({ ok: true, pieces: ledger.pieces.length }, 200, { "Cache-Control": "no-store" });
  }

  if (path === "/api/like" && request.method === "GET") {
    return json({ error: "POST only" }, 405);
  }

  if (path === "/api/like" && request.method === "POST") {
    if (!(await ownerOk(request, env))) return json({ error: "unauthorized" }, 401);
    return await postLike(request, env);
  }

  if (path === "/api/feedback" && request.method === "GET") {
    return await getFeedback(request, env, url);
  }

  if (path === "/api/feedback" && request.method === "POST") {
    if (!(await ownerOk(request, env))) return json({ error: "unauthorized" }, 401);
    return await postFeedback(request, env);
  }

  if (path === "/api/adoptions" && request.method === "GET") {
    return await getAdoptions(request, env);
  }

  if (path === "/api/adopt" && request.method === "GET") {
    return json({ error: "POST only" }, 405);
  }

  if (path === "/api/adopt" && request.method === "POST") {
    if (!(await ownerOk(request, env))) return json({ error: "unauthorized" }, 401);
    return await postAdopt(request, env);
  }

  if (path === "/api/review" && request.method === "GET") {
    return await getReview(request, env);
  }

  if (path === "/api/skip" && request.method === "GET") {
    return json({ error: "POST only" }, 405);
  }

  if (path === "/api/skip" && request.method === "POST") {
    if (!(await ownerOk(request, env))) return json({ error: "unauthorized" }, 401);
    return await postSkip(request, env);
  }

  if (path.startsWith("/api/")) {
    return json({ error: "not found" }, 404);
  }

  // Compat: /weekly/media/* → /reports/media/*
  if (path.startsWith("/weekly/media/")) {
    const name = path.slice("/weekly/media/".length).split("/").pop();
    const rewritten = new URL(request.url);
    rewritten.pathname = "/reports/media/" + name;
    const res = await env.ASSETS.fetch(new Request(rewritten, request));
    if (res.status !== 404) return withMediaCache(res);
  }

  let assetReq = request;
  const SPA_PATHS = new Set(["/review", "/review/", "/light-table", "/light-table/", "/wall", "/wall/", "/sheets", "/sheets/", "/archive", "/archive/"]);
  if (SPA_PATHS.has(path)) {
    const rewritten = new URL(request.url);
    rewritten.pathname = "/";
    assetReq = new Request(rewritten, request);
  }
  const assetRes = await env.ASSETS.fetch(assetReq);
  const ctype = (assetRes.headers.get("content-type") || "").toLowerCase();
  if (assetRes.ok && ctype.includes("text/html")) {
    return injectOwnerScript(assetRes);
  }
  if (path.startsWith("/media/") || path.startsWith("/reports/media/") || path.startsWith("/weekly/media/")) {
    return withMediaCache(assetRes);
  }
  if (path === "/reports/index.json" || path === "/weekly/index.json") {
    const headers = new Headers(assetRes.headers);
    headers.set("Cache-Control", "public, max-age=60, stale-while-revalidate=600");
    return new Response(assetRes.body, { status: assetRes.status, headers });
  }
  if (path === "/" || path === "/index.html" || SPA_PATHS.has(path)) {
    const headers = new Headers(assetRes.headers);
    headers.set("Cache-Control", "no-cache");
    return new Response(assetRes.body, { status: assetRes.status, headers });
  }
  if (assetRes.status === 404 && (request.headers.get("accept") || "").includes("text/html")) {
    const html404 = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Not found · Design Craft</title><link rel="stylesheet" href="/theme.min.css?v=${ASSET_VERSION}"><script>try{var k=localStorage.getItem("design-digest-owner-key")||"",c=sessionStorage.getItem("dd-owner-known")==="1";document.documentElement.classList.toggle("dd-no-owner",!(k||c))}catch(e){document.documentElement.classList.add("dd-no-owner")}</script><script src="/owner-key.min.js?v=${ASSET_VERSION}" defer></script><script src="/glass.min.js?v=${ASSET_VERSION}" defer></script><style>.nf-wrap{min-height:calc(100vh - 96px);display:grid;place-items:center;padding:24px}.nf-card{max-width:420px;width:100%;padding:28px 24px;border-radius:20px;background:rgba(14,14,14,.88);border:1px solid rgba(255,255,255,.10)}.nf-code{font:500 12px/1 "Geist Mono",ui-monospace,monospace;color:#8b8b94;letter-spacing:.08em;margin-bottom:10px}.nf-card h1{margin:0 0 8px;font-size:22px;font-weight:600;letter-spacing:-.02em}.nf-card p{margin:0 0 20px;font-size:14px;line-height:1.55;color:#a1a1aa}.nf-btn{display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:999px;background:#fff;color:#0a0a0a;font:500 13px/1 inherit;text-decoration:none}</style></head><body><header class="topbar"><div class="topbar-inner"><nav class="tabs" aria-label="Sections" data-liquid-group="aria-current"><a class="tab" href="/" data-tab="wall"><svg class="tab-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/><rect x="5" y="5" width="6" height="6" rx="1"/></svg><span class="tab-label">Wall</span></a><a class="tab" href="/sheets" data-tab="reports"><svg class="tab-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2.5" width="5" height="4.5" rx="1"/><rect x="9" y="2.5" width="5" height="4.5" rx="1"/><rect x="2" y="9" width="5" height="4.5" rx="1"/><rect x="9" y="9" width="5" height="4.5" rx="1"/></svg><span class="tab-label">Sheets</span></a><a class="tab" href="/archive" data-tab="library"><svg class="tab-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.2" y="3" width="11.6" height="3" rx="0.8"/><path d="M3.2 6v6.5a1 1 0 0 0 1 1h7.6a1 1 0 0 0 1-1V6"/><path d="M6.4 9.2h3.2"/></svg><span class="tab-label">Archive</span></a><a class="tab tab-review" href="/review" data-tab="review"><svg class="tab-icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7.2" cy="7.2" r="4.6"/><circle cx="7.2" cy="7.2" r="1.8"/><path d="M10.8 10.8l2.8 2.8"/></svg><span class="tab-label">Light table</span></a></nav></div></header><main class="nf-wrap"><div class="nf-card"><div class="nf-code">FRAME 404 · UNEXPOSED</div><h1>Page not found</h1><p>This negative does not exist or has moved.</p><a class="nf-btn" href="/">Back to Wall</a></div></main></body></html>`;
    return new Response(html404, {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
    });
  }
  return assetRes;
}

async function postLike(request, env) {
  const length = Number(request.headers.get("content-length") || "0");
  if (length < 0 || length > 8192) return json({ error: "invalid body" }, 400);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const liked = body.liked;
  if (!code) return json({ error: "code is required" }, 400);
  if (typeof liked !== "boolean") return json({ error: "liked must be a boolean" }, 400);

  const ledger = await loadLedger(env);
  let piece;
  try {
    piece = applyLike(ledger, code, liked);
  } catch (err) {
    if (err && err.name === "KeyError") return json({ error: "unknown code" }, 400);
    throw err;
  }
  await saveLedger(env, ledger);
  if (liked) await clearSkip(env, code);
  const codes = likedCodes(ledger);
  return json({
    ok: true,
    code,
    liked: Boolean(piece.liked),
    liked_at: publicDate(piece.liked_at),
    liked_codes: codes,
    count: codes.length,
  });
}

/* -- Owner feedback (weekly "Tune" panel) ---------------------------------------------------
   Table feedback(week, kind, key, value, meta, updated_at), primary key (week, kind, key).
   kind: "topic" (more | less | fine), "creator" (more | less), "note" (key "note", free text <= 500).
   Writes need the owner (same check as likes). A visitor's GET returns { owner: false } and nothing else:
   no selections and never the note. ?all=1 (owner) returns every row for the private pipeline. */
const FEEDBACK_VALUES = { topic: ["more", "less", "fine"], creator: ["more", "less"] };
const NOTE_MAX = 500;

async function ensureFeedbackTable(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS feedback (week TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, meta TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (week, kind, key))"
  ).run();
}

async function getFeedback(request, env, url) {
  const owner = await ownerOk(request, env);
  if (url.searchParams.get("all") === "1") {
    if (!owner) return json({ error: "unauthorized" }, 401);
    await ensureFeedbackTable(env);
    const rows = await env.DB.prepare("SELECT week, kind, key, value, meta, updated_at FROM feedback ORDER BY week, kind, key").all();
    return json({ rows: rows.results || [] }, 200, { "Cache-Control": "no-store" });
  }
  if (!owner) return json({ owner: false }, 200, { "Cache-Control": "no-store" });
  const week = String(url.searchParams.get("week") || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return json({ error: "week is required" }, 400);
  await ensureFeedbackTable(env);
  const rows = await env.DB.prepare("SELECT kind, key, value, updated_at FROM feedback WHERE week = ?").bind(week).all();
  const out = { owner: true, week, topics: {}, creators: {}, note: "", note_saved_at: null };
  for (const r of rows.results || []) {
    if (r.kind === "topic") out.topics[r.key] = r.value;
    else if (r.kind === "creator") out.creators[r.key] = r.value;
    else if (r.kind === "note") { out.note = r.value; out.note_saved_at = publicDate(r.updated_at); }
  }
  return json(out, 200, { "Cache-Control": "no-store" });
}

async function postFeedback(request, env) {
  const length = Number(request.headers.get("content-length") || "0");
  if (length < 0 || length > 4096) return json({ error: "invalid body" }, 400);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  const week = typeof body.week === "string" ? body.week : "";
  const kind = typeof body.kind === "string" ? body.kind : "";
  let key = typeof body.key === "string" ? body.key.trim() : "";
  let value = typeof body.value === "string" ? body.value : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return json({ error: "bad week" }, 400);
  if (kind === "note") {
    key = "note";
    value = value.replace(/\r\n?/g, "\n").trim();
    if (value.length > NOTE_MAX) return json({ error: "note too long" }, 400);
  } else if (FEEDBACK_VALUES[kind]) {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(key)) return json({ error: "bad key" }, 400);
    if (value && !FEEDBACK_VALUES[kind].includes(value)) return json({ error: "bad value" }, 400);
  } else {
    return json({ error: "bad kind" }, 400);
  }
  let meta = null;
  if (body.meta && typeof body.meta === "object") {
    const tags = Array.isArray(body.meta.tags) ? body.meta.tags.filter((t) => typeof t === "string" && /^[a-z0-9:._-]{1,40}$/.test(t)).slice(0, 10) : [];
    const label = typeof body.meta.label === "string" ? body.meta.label.slice(0, 160) : "";
    const section = typeof body.meta.section === "string" && /^[a-z]{1,20}$/.test(body.meta.section) ? body.meta.section : "";
    meta = JSON.stringify({ tags, label, section });
  }
  await ensureFeedbackTable(env);
  if (!value) {
    await env.DB.prepare("DELETE FROM feedback WHERE week = ? AND kind = ? AND key = ?").bind(week, kind, key).run();
  } else {
    await env.DB.prepare(
      "INSERT INTO feedback (week, kind, key, value, meta, updated_at) VALUES (?, ?, ?, ?, ?, ?) " +
        "ON CONFLICT(week, kind, key) DO UPDATE SET value = excluded.value, meta = COALESCE(excluded.meta, feedback.meta), updated_at = excluded.updated_at"
    ).bind(week, kind, key, value, meta, nowIso()).run();
  }
  return json({ ok: true, week, kind, key, value }, 200, { "Cache-Control": "no-store" });
}

/* -- Owner site-adoption marks ("For site" via hold-to-mark on heart) ------------------------
   Table adoptions(code PRIMARY KEY, adopted_at). Owner-only writes (401 for visitors);
   GET returns { owner: false } for visitors and never leaks private site-planning marks. */
async function ensureAdoptionsTable(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS adoptions (code TEXT PRIMARY KEY, adopted_at TEXT NOT NULL)"
  ).run();
}

async function getAdoptions(request, env) {
  const owner = await ownerOk(request, env);
  if (!owner) return json({ owner: false }, 200, { "Cache-Control": "no-store" });
  await ensureAdoptionsTable(env);
  const res = await env.DB.prepare("SELECT code, adopted_at FROM adoptions ORDER BY adopted_at DESC").all();
  const rows = res.results || [];
  return json(
    { owner: true, adopted: rows.map((r) => r.code), rows },
    200,
    { "Cache-Control": "no-store" }
  );
}

async function postAdopt(request, env) {
  const length = Number(request.headers.get("content-length") || "0");
  if (length < 0 || length > 4096) return json({ error: "invalid body" }, 400);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const adopt = body.adopt;
  if (!code || !/^[A-Za-z0-9_-]{1,32}$/.test(code)) return json({ error: "bad code" }, 400);
  if (typeof adopt !== "boolean") return json({ error: "adopt must be a boolean" }, 400);

  const ledger = await loadLedger(env);
  const piece = (ledger.pieces || []).find((p) => p && p.code === code);
  if (!piece) return json({ error: "unknown code" }, 400);

  let likedChanged = false;
  if (adopt && !piece.liked) {
    applyLike(ledger, code, true);
    await saveLedger(env, ledger);
    likedChanged = true;
  }

  await ensureAdoptionsTable(env);
  const now = nowIso();
  if (adopt) {
    await env.DB.prepare(
      "INSERT INTO adoptions (code, adopted_at) VALUES (?, ?) " +
        "ON CONFLICT(code) DO UPDATE SET adopted_at = excluded.adopted_at"
    ).bind(code, now).run();
    await clearSkip(env, code);
  } else {
    await env.DB.prepare("DELETE FROM adoptions WHERE code = ?").bind(code).run();
  }

  const res = await env.DB.prepare("SELECT code FROM adoptions ORDER BY adopted_at DESC").all();
  const adoptedCodes = (res.results || []).map((r) => r.code);
  const codes = likedCodes(ledger);
  return json(
    {
      ok: true,
      code,
      adopted: adopt,
      liked: Boolean(piece.liked),
      liked_changed: likedChanged,
      adopted_codes: adoptedCodes,
      liked_codes: codes,
      count: codes.length,
    },
    200,
    { "Cache-Control": "no-store" }
  );
}

/* -- Owner review state (skipped pieces) ---------------------------------------------------
   Table review_state(code, skipped_at), primary key code.
   Owner-only reads & writes. Visitors get { owner: false } and zero private state. */
async function ensureReviewStateTable(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS review_state (code TEXT PRIMARY KEY, skipped_at TEXT NOT NULL)"
  ).run();
}

async function clearSkip(env, code) {
  await ensureReviewStateTable(env);
  await env.DB.prepare("DELETE FROM review_state WHERE code = ?").bind(code).run();
}

async function getReview(request, env) {
  const owner = await ownerOk(request, env);
  if (!owner) return json({ owner: false }, 200, { "Cache-Control": "no-store" });
  await ensureReviewStateTable(env);
  const res = await env.DB.prepare("SELECT code, skipped_at FROM review_state ORDER BY skipped_at DESC").all();
  const rows = res.results || [];
  return json(
    { owner: true, skipped: rows.map((r) => r.code), rows },
    200,
    { "Cache-Control": "no-store" }
  );
}

async function postSkip(request, env) {
  const length = Number(request.headers.get("content-length") || "0");
  if (length < 0 || length > 16384) return json({ error: "invalid body" }, 400);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  const skipped = body.skipped;
  if (typeof skipped !== "boolean") return json({ error: "skipped must be a boolean" }, 400);

  let rawCodes = [];
  if (Array.isArray(body.codes)) {
    rawCodes = body.codes.map((c) => (typeof c === "string" ? c.trim() : "")).filter(Boolean);
  } else if (typeof body.code === "string" && body.code.trim()) {
    rawCodes = [body.code.trim()];
  }
  if (!rawCodes.length || rawCodes.length > 200) return json({ error: "code or codes is required" }, 400);
  for (const c of rawCodes) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(c)) return json({ error: "bad code" }, 400);
  }

  const ledger = await loadLedger(env);
  const known = new Set((ledger.pieces || []).map((p) => p && p.code).filter(Boolean));
  for (const c of rawCodes) {
    if (!known.has(c)) return json({ error: "unknown code: " + c }, 400);
  }

  await ensureReviewStateTable(env);
  const now = nowIso();
  if (skipped) {
    for (const c of rawCodes) {
      await env.DB.prepare(
        "INSERT INTO review_state (code, skipped_at) VALUES (?, ?) " +
          "ON CONFLICT(code) DO UPDATE SET skipped_at = excluded.skipped_at"
      ).bind(c, now).run();
    }
  } else {
    for (const c of rawCodes) {
      await env.DB.prepare("DELETE FROM review_state WHERE code = ?").bind(c).run();
    }
  }

  const res = await env.DB.prepare("SELECT code FROM review_state ORDER BY skipped_at DESC").all();
  const skippedCodes = (res.results || []).map((r) => r.code);
  return json(
    {
      ok: true,
      code: rawCodes.length === 1 ? rawCodes[0] : undefined,
      codes: rawCodes,
      skipped,
      skipped_codes: skippedCodes,
    },
    200,
    { "Cache-Control": "no-store" }
  );
}

async function piecesPayload(env, params) {
  const ledger = await loadLedger(env);
  const reports = await loadReports(env);
  const pieces = (ledger.pieces || []).map((p) => publicPiece(p, reports));
  const library = ledger.library || {};
  const hasFilter = ["section", "q", "liked", "offset", "limit"].some((k) => params.has(k) && params.get(k) !== "");
  const filtered = hasFilter ? filterPublicPieces(pieces, params) : pieces;
  const total = filtered.length;
  const payload = {
    pieces: filtered,
    count: total,
    total,
    liked: pieces.filter((p) => p.liked).map((p) => p.code),
    liked_count: pieces.filter((p) => p.liked).length,
    library: publicLibrary(library),
  };
  const offsetRaw = params.get("offset");
  const limitRaw = params.get("limit");
  if (offsetRaw != null && offsetRaw !== "" || limitRaw != null && limitRaw !== "") {
    let offset = parseInt(offsetRaw || "0", 10);
    if (!Number.isFinite(offset)) offset = 0;
    offset = Math.max(0, offset);
    let limit = limitRaw === null || limitRaw === "" ? total : parseInt(limitRaw, 10);
    if (!Number.isFinite(limit)) limit = total;
    if (limit < 0) limit = 0;
    payload.offset = offset;
    payload.limit = limit;
    payload.pieces = filtered.slice(offset, offset + limit);
    payload.count = payload.pieces.length;
    payload.total = total;
  }
  return payload;
}

async function loadLedger(env) {
  const row = await env.DB.prepare("SELECT value FROM kv WHERE key = ?").bind("ledger").first();
  if (!row || !row.value) throw new Error("collection is not available");
  return JSON.parse(row.value);
}

async function saveLedger(env, ledger) {
  const value = JSON.stringify(ledger, null, 2) + "\n";
  await env.DB.prepare(
    "INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  )
    .bind("ledger", value)
    .run();
  await bustPublicCache();
}

async function loadReports(env) {
  try {
    const res = await env.ASSETS.fetch(new Request("https://assets.local/reports/index.json"));
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function likedCodes(ledger) {
  return (ledger.pieces || []).filter((p) => p.liked).map((p) => p.code);
}

function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function adjustWeight(store, key, delta) {
  const current = Number(store[key] == null ? 1.0 : store[key]);
  store[key] = Math.round((current + delta) * 100) / 100;
}

function applyLike(ledger, code, liked) {
  const piece = (ledger.pieces || []).find((p) => p.code === code);
  if (!piece) {
    const err = new Error("unknown code");
    err.name = "KeyError";
    throw err;
  }
  const already = Boolean(piece.liked);
  const changed = already !== liked;
  if (changed) {
    piece.liked = liked;
    if (liked) {
      piece.liked_at = nowIso();
      piece.liked_source = "web";
    } else {
      piece.liked_at = null;
      piece.liked_source = null;
    }
    const delta = liked ? WEIGHT_DELTA : -WEIGHT_DELTA;
    if (piece.creator) {
      ledger.creator_weights = ledger.creator_weights || {};
      adjustWeight(ledger.creator_weights, piece.creator, delta);
    }
    ledger.topic_weights = ledger.topic_weights || {};
    for (const tag of piece.topic_tags || []) {
      adjustWeight(ledger.topic_weights, tag, delta);
    }
    ledger.likes_history = ledger.likes_history || [];
    ledger.likes_history.push({
      at: nowIso(),
      source: "web",
      codes: [code],
      liked,
      prefix: piece.source_page || null,
    });
    ledger.updated_at = nowIso();
  }
  return piece;
}

function pieceVolume(piece) {
  if (VOLUME_LABELS[piece.volume]) return piece.volume;
  const source = piece.source_page || "";
  if (SOURCE_VOLUME[source]) return SOURCE_VOLUME[source];
  const code = piece.code || "";
  const match = /(?:^|-)([IWMGB])\d+$/.exec(code);
  if (match) return { I: "insight", W: "web", M: "mobile", G: "graphics", B: "design" }[match[1]];
  const section = (piece.section || "").toLowerCase();
  if (section.includes("mobile") || section.includes("native") || section.includes("swift")) return "mobile";
  if (section.includes("beyond code")) return "design";
  if (section.includes("graphic") || section.includes("three.js") || section.includes("webgpu")) return "graphics";
  return "web";
}

function pieceEditionSlug(piece) {
  const source = piece.source_page || "";
  if (SOURCE_VOLUME[source]) return null;
  if (source.startsWith("report-")) return source.slice("report-".length);
  if (source.startsWith("weekly-")) return source.slice("weekly-".length);
  if (piece.edition) return String(piece.edition).trim();
  const match = /(\d{4}-\d{2}-\d{2})/.exec(source);
  return match ? match[1] : null;
}

function pieceAppearance(piece, reports) {
  const source = piece.source_page || "";
  const code = piece.code || "";
  const volume = pieceVolume(piece);
  if (SOURCE_VOLUME[source]) {
    return {
      kind: "library",
      href: `/#library/${volume}/${code.toLowerCase()}`,
      label: "Library · " + VOLUME_LABELS[volume],
    };
  }
  const slug = pieceEditionSlug(piece) || "";
  let date = piece.edition || "";
  if (!date) {
    const match = /(\d{4}-\d{2}-\d{2})/.exec(source);
    date = match ? match[1] : "";
  }
  let report = null;
  if (slug) {
    report = reports.find((item) => item.file === `${slug}.html`) || null;
  }
  if (!report && date) {
    report = reports.find((item) => item.date === date || (item.file || "").startsWith(date)) || null;
  }
  const fileName = (report && report.file) || (slug ? `${slug}.html` : (date ? `${date}.html` : ""));
  const title = (report && report.title) || date || "Report";
  const href = fileName ? `/reports/${fileName}#${code.toLowerCase()}` : "/#reports";
  return { kind: "report", href, label: title };
}


function publicDate(value) {
  if (value == null || value === "") return null;
  const s = String(value).trim();
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (iso) return iso[1];
  const pretty = /^(\d{1,2} [A-Za-z]{3,9} \d{4})/.exec(s);
  if (pretty) return pretty[1];
  return stripLocaleText(s.replace(/,\s*\d{1,2}:\d{2}(?::\d{2})?/, ""));
}

function stripLocaleText(value) {
  if (typeof value !== "string") return value;
  return value
    .replace(/\s*\(Asia\/Taipei\)\s*/gi, " ")
    .replace(/\s*Asia\/Taipei\s*/gi, " ")
    .replace(/\s*UTC\s*[+-]\s*\d+(?::?\d{2})?\s*/gi, " ")
    .replace(/\s*GMT\s*[+-]\s*\d+(?::?\d{2})?\s*/gi, " ")
    .replace(/\s*[+-]0?8:00\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,])/g, "$1")
    .trim();
}

function publicLabel(value) {
  if (typeof value !== "string") return value;
  return stripLocaleText(value)
    .replace(/Mid-week test edition/g, "Mid-week edition")
    .replace(/Design craft mid-week test/gi, "Design craft mid-week")
    .replace(/mid-week test/gi, "mid-week");
}

function publicProps(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const key of ["author", "date", "engagement", "format"]) {
    if (src[key]) out[key] = key === "date" ? publicDate(src[key]) || src[key] : src[key];
  }
  return out;
}

function publicLibrary(library) {
  if (!library || typeof library !== "object") return {};
  try {
    const copy = JSON.parse(JSON.stringify(library));
    const walk = (node) => {
      if (typeof node === "string") return publicLabel(node);
      if (Array.isArray(node)) return node.map(walk);
      if (node && typeof node === "object") {
        const next = {};
        for (const [k, v] of Object.entries(node)) next[k] = walk(v);
        return next;
      }
      return node;
    };
    return walk(copy);
  } catch {
    return {};
  }
}

const REPO_URL = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/;
const EFFECT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function publicPiece(piece, reports) {
  const title = piece.title || piece.heading || piece.code;
  const media = piece.media && typeof piece.media === "object" ? piece.media : null;
  const thumb = piece.thumb || (media && media.src) || null;
  let summary = piece.summary;
  if (typeof summary === "string") summary = summary ? [summary] : [];
  else if (!Array.isArray(summary)) summary = [];
  const props = publicProps(piece.props);
  const links = Array.isArray(piece.links) ? piece.links : [];
  return {
    code: piece.code,
    creator: piece.creator,
    url: piece.url,
    section: piece.section,
    topic_tags: piece.topic_tags || [],
    liked: Boolean(piece.liked),
    liked_at: publicDate(piece.liked_at),
    title: publicLabel(title),
    heading: publicLabel(piece.heading || title),
    summary: summary.map((s) => stripLocaleText(s)).filter(Boolean),
    props,
    links,
    media,
    thumb,
    theme: publicLabel(piece.theme) || piece.theme,
    theme_id: piece.theme_id,
    volume: pieceVolume(piece),
    appearance: pieceAppearance(piece, reports),
    edition: piece.edition,
    edition_slug: pieceEditionSlug(piece),
    new_direction: piece.new_direction != null ? Boolean(piece.new_direction) : false,
    insight: pieceVolume(piece) === "insight" || Boolean(piece.insight),
    takeaway: typeof piece.takeaway === "string" && piece.takeaway.trim() ? stripLocaleText(piece.takeaway.trim()) : null,
    sort_order: piece.sort_order,
    repo: typeof piece.repo === "string" && REPO_URL.test(piece.repo) ? piece.repo : null,
    guide: typeof piece.effect === "string" && EFFECT_SLUG.test(piece.effect) ? `/effects/${piece.effect}.md` : null,
  };
}

function pieceSearchBlob(piece) {
  const summary = Array.isArray(piece.summary) ? piece.summary.join(" ") : String(piece.summary || "");
  const props = piece.props || {};
  const parts = [
    piece.code,
    piece.title,
    piece.heading,
    piece.creator,
    piece.section,
    piece.theme,
    summary,
    piece.takeaway || "",
    piece.insight || pieceVolume(piece) === "insight" ? "insight" : "",
    props.author || "",
    (piece.topic_tags || []).join(" "),
  ];
  return parts.filter(Boolean).join(" ").toLowerCase();
}

function filterPublicPieces(pieces, params) {
  const section = (params.get("section") || "").trim().toLowerCase();
  const q = (params.get("q") || "").trim().toLowerCase();
  const likedRaw = (params.get("liked") || "").trim().toLowerCase();
  let likedFilter = null;
  if (["1", "true", "yes"].includes(likedRaw)) likedFilter = true;
  else if (["0", "false", "no"].includes(likedRaw)) likedFilter = false;
  const out = [];
  for (const piece of pieces) {
    if (section && section !== "all" && piece.volume !== section && !(section === "insight" && piece.insight)) continue;
    if (likedFilter != null && Boolean(piece.liked) !== likedFilter) continue;
    if (q && !pieceSearchBlob(piece).includes(q)) continue;
    out.push(piece);
  }
  return out;
}

async function ownerOk(request, env) {
  if (await sessionIsOwner(request, env)) return true;
  const expected = env.OWNER_KEY || "";
  if (!expected) return false;
  const provided =
    request.headers.get("X-Owner-Key") ||
    request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ||
    "";
  return provided ? timingSafeEqualStr(provided, expected) : false;
}

function requestHostname(url) {
  return (url.hostname || "").toLowerCase();
}

function redirectUriFor(url) {
  return `${url.protocol}//${url.host}/auth/callback`;
}

function safeReturnTo(raw) {
  const value = String(raw || "").trim() || "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  if (value.includes("://") || value.includes("\\")) return "/";
  return value;
}

function cookieValue(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq) === name) return trimmed.slice(eq + 1);
  }
  return "";
}

function cookieSet(name, value, maxAge) {
  const parts = [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  return parts.join("; ");
}

function cookieClear(name) {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function bytesToBase64Url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str) {
  let s = String(str).replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function randomBase64Url(nBytes) {
  const bytes = new Uint8Array(nBytes);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function hmacSign(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return bytesToBase64Url(sig);
}

async function signPayload(secret, obj) {
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
  const sig = await hmacSign(secret, payload);
  return `${payload}.${sig}`;
}

async function readSignedPayload(secret, token) {
  if (!secret || !token || !token.includes(".")) return null;
  const dot = token.indexOf(".");
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payload || !sig) return null;
  const expected = await hmacSign(secret, payload);
  if (!timingSafeEqualStr(sig, expected)) return null;
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload)));
  } catch {
    return null;
  }
}

async function sessionIsOwner(request, env) {
  const uid = String(env.OWNER_X_USER_ID || "").trim();
  const secret = env.SESSION_SECRET || "";
  if (!uid || !secret) return false;
  const raw = cookieValue(request, SESSION_COOKIE);
  const data = await readSignedPayload(secret, raw);
  if (!data || !data.uid || !data.exp) return false;
  if (Number(data.exp) < Date.now() / 1000) return false;
  return timingSafeEqualStr(String(data.uid), uid);
}

async function pkceChallenge(verifier) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return bytesToBase64Url(hash);
}

function redirectTo(location, cookies = []) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

function plainPage(title, body, status = 200, cookies = []) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(title)}</title>
  <style>
    body { margin: 0; background: #000; color: #fff; font: 16px/1.5 ui-sans-serif, system-ui, sans-serif; }
    main { max-width: 36rem; margin: 0 auto; padding: 4rem 1.5rem; }
    a { color: #fff; }
    p { color: #d4d4d4; }
  </style>
</head>
<body>
  <main>
    <h1>${escHtml(title)}</h1>
    ${body}
  </main>
</body>
</html>
`;
  const headers = new Headers({
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(html, { status, headers });
}

function escHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function authLogin(request, env, url) {
  const returnTo = safeReturnTo(url.searchParams.get("return") || url.searchParams.get("next") || "/");
  if (await sessionIsOwner(request, env)) return redirectTo(returnTo);
  const clientId = env.X_CLIENT_ID || "";
  const secret = env.SESSION_SECRET || "";
  if (!clientId || !secret) {
    return plainPage("Sign in unavailable", "<p>This site is missing its Sign in with X configuration.</p>", 500);
  }
  if (!AUTH_HOSTS.has(requestHostname(url))) {
    return plainPage("Sign in unavailable", "<p>This host is not configured for Sign in with X.</p>", 400);
  }
  const state = randomBase64Url(24);
  const verifier = randomBase64Url(32);
  const challenge = await pkceChallenge(verifier);
  const callback = redirectUriFor(url);
  const token = await signPayload(secret, {
    state,
    verifier,
    returnTo,
    exp: Math.floor(Date.now() / 1000) + OAUTH_MAX_AGE,
  });
  const dest = new URL(OAUTH_AUTHORIZE);
  dest.searchParams.set("response_type", "code");
  dest.searchParams.set("client_id", clientId);
  dest.searchParams.set("redirect_uri", callback);
  dest.searchParams.set("scope", OAUTH_SCOPES);
  dest.searchParams.set("state", state);
  dest.searchParams.set("code_challenge", challenge);
  dest.searchParams.set("code_challenge_method", "S256");
  return redirectTo(dest.toString(), [cookieSet(OAUTH_COOKIE, token, OAUTH_MAX_AGE)]);
}

async function authCallback(request, env, url) {
  const secret = env.SESSION_SECRET || "";
  const clientId = env.X_CLIENT_ID || "";
  const clientSecret = env.X_CLIENT_SECRET || "";
  const ownerId = String(env.OWNER_X_USER_ID || "").trim();
  const clearOauth = cookieClear(OAUTH_COOKIE);
  const error = url.searchParams.get("error");
  if (error) {
    return plainPage("Sign in cancelled", '<p>Sign in was cancelled or denied. <a href="/">Back</a></p>', 400, [clearOauth]);
  }
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const oauth = await readSignedPayload(secret, cookieValue(request, OAUTH_COOKIE));
  if (!oauth || !oauth.state || !oauth.verifier || Number(oauth.exp) < Date.now() / 1000) {
    return plainPage("Sign in expired", '<p>That sign-in link expired. <a href="/auth/login">Try again</a></p>', 400, [clearOauth]);
  }
  if (!state || !timingSafeEqualStr(state, oauth.state)) {
    return plainPage("Sign in failed", '<p>The sign-in state did not match. <a href="/auth/login">Try again</a></p>', 400, [clearOauth]);
  }
  if (!code || !clientId || !clientSecret || !ownerId) {
    return plainPage("Sign in failed", '<p>Sign in could not be completed. <a href="/auth/login">Try again</a></p>', 400, [clearOauth]);
  }
  const callback = redirectUriFor(url);
  const basic = btoa(`${clientId}:${clientSecret}`);
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: callback,
    code_verifier: oauth.verifier,
    client_id: clientId,
  });
  let tokenRes;
  try {
    tokenRes = await fetch(OAUTH_TOKEN, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
  } catch {
    return plainPage("Sign in failed", '<p>Could not reach X to finish sign in. <a href="/auth/login">Try again</a></p>', 502, [clearOauth]);
  }
  if (!tokenRes.ok) {
    return plainPage("Sign in failed", '<p>X did not accept this sign-in. <a href="/auth/login">Try again</a></p>', 400, [clearOauth]);
  }
  let tokenJson;
  try {
    tokenJson = await tokenRes.json();
  } catch {
    return plainPage("Sign in failed", '<p>X returned an unexpected response. <a href="/auth/login">Try again</a></p>', 502, [clearOauth]);
  }
  const access = tokenJson && tokenJson.access_token;
  if (!access) {
    return plainPage("Sign in failed", '<p>X did not return an access token. <a href="/auth/login">Try again</a></p>', 400, [clearOauth]);
  }
  let meRes;
  try {
    meRes = await fetch(OAUTH_ME, {
      headers: { Authorization: `Bearer ${access}` },
    });
  } catch {
    return plainPage("Sign in failed", '<p>Could not read the X account. <a href="/auth/login">Try again</a></p>', 502, [clearOauth]);
  }
  if (!meRes.ok) {
    return plainPage("Sign in failed", '<p>Could not read the X account. <a href="/auth/login">Try again</a></p>', 400, [clearOauth]);
  }
  let meJson;
  try {
    meJson = await meRes.json();
  } catch {
    return plainPage("Sign in failed", '<p>Could not read the X account. <a href="/auth/login">Try again</a></p>', 502, [clearOauth]);
  }
  const userId = String((meJson.data && meJson.data.id) || meJson.id || "");
  if (!userId || !timingSafeEqualStr(userId, ownerId)) {
    return plainPage(
      "not the owner",
      '<p>This X account is not the owner. <a href="/">Back</a></p>',
      403,
      [clearOauth]
    );
  }
  const session = await signPayload(secret, {
    uid: ownerId,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE,
  });
  const returnTo = safeReturnTo(oauth.returnTo || "/");
  return redirectTo(returnTo, [
    cookieSet(SESSION_COOKIE, session, SESSION_MAX_AGE),
    clearOauth,
  ]);
}

function authLogout(url) {
  const returnTo = safeReturnTo(url.searchParams.get("return") || "/");
  return redirectTo(returnTo, [cookieClear(SESSION_COOKIE), cookieClear(OAUTH_COOKIE)]);
}


function timingSafeEqualStr(a, b) {
  const enc = new TextEncoder();
  const aa = enc.encode(String(a));
  const bb = enc.encode(String(b));
  if (aa.byteLength !== bb.byteLength) return false;
  let out = 0;
  for (let i = 0; i < aa.byteLength; i++) out |= aa[i] ^ bb[i];
  return out === 0;
}

function json(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": extraHeaders["Cache-Control"] || "no-store",
      ...extraHeaders,
    },
  });
}

function withMediaCache(res) {
  const headers = new Headers(res.headers);
  if (res.ok) headers.set("Cache-Control", "public, max-age=31536000, immutable");
  return new Response(res.body, { status: res.status, headers });
}

async function injectOwnerScript(res) {
  const html = await res.text();
  let next = html;
  const extras = [];
  if (!next.includes("theme.css") && !next.includes("theme.min.css")) extras.push(`<link rel="stylesheet" href="/theme.min.css?v=${ASSET_VERSION}">`);
  if (!next.includes("glass.js") && !next.includes("glass.min.js")) extras.push(`<script src="/glass.min.js?v=${ASSET_VERSION}" defer></script>`);
  if (!next.includes("liquid.js") && !next.includes("liquid.min.js")) extras.push(`<script src="/liquid.min.js?v=${ASSET_VERSION}" defer></script>`);
  if (!next.includes("owner-key.js") && !next.includes("owner-key.min.js")) extras.push(`<script src="/owner-key.min.js?v=${ASSET_VERSION}" defer></script>`);
  if (extras.length) {
    const block = extras.join("\n  ");
    if (next.includes("<head>")) next = next.replace("<head>", "<head>\n  " + block);
    else if (next.includes("<HEAD>")) next = next.replace("<HEAD>", "<HEAD>\n  " + block);
  }
  const headers = new Headers(res.headers);
  /* no-cache, not no-store: always revalidated, but the page can use the back/forward cache, so the
     browser's Back from a report returns to the list instantly, exactly where it was */
  headers.set("Cache-Control", "no-cache");
  headers.delete("content-length");
  return new Response(next, { status: res.status, headers });
}
