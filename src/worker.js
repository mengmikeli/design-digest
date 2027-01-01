/**
 * Design Digest API Worker.
 * Public routes: GET /api/likes, GET /api/pieces, GET /api/me.
 * Owner writes accept a Sign in with X session cookie or the OWNER_KEY secret.
 */

const WEIGHT_DELTA = 0.25;
const ASSET_VERSION = 62;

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
    const ledger = await loadLedger(env);
    const codes = likedCodes(ledger);
    return json({ liked: codes, count: codes.length }, 200, { "Cache-Control": "no-store" });
  }

  if (path === "/api/pieces" && request.method === "GET") {
    return json(await piecesPayload(env, url.searchParams), 200, { "Cache-Control": "no-store" });
  }

  if (path === "/api/ledger" && request.method === "GET") {
    if (!(await ownerOk(request, env))) return json({ error: "unauthorized" }, 401);
    const ledger = await loadLedger(env);
    return json(ledger, 200, { "Cache-Control": "no-store" });