import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/worker.js";
import { ASSET_VERSION } from "../src/asset-version.js";

function mockEnv(ledger, assets) {
  const store = new Map([["ledger", JSON.stringify(ledger)]]);
  return {
    OWNER_KEY: "test-owner-key",
    DB: {
      prepare() {
        return {
          bind(...args) {
            return {
              async first() {
                const value = store.get(args[0]);
                return value ? { value } : null;
              },
              async run() {
                store.set(args[0], args[1]);
                return { success: true };
              },
            };
          },
        };
      },
    },
    ASSETS: {
      async fetch() {
        return assets ? assets() : new Response("missing", { status: 404 });
      },
    },
  };
}

const ledger = {
  pieces: [
    {
      code: "D1206-W1",
      creator: "soontiago",
      title: "Glass tabs (Asia/Taipei)",
      liked: false,
      liked_at: null,
      source_page: "design-web",
      section: "Web & Front-End",
      topic_tags: ["glass"],
      summary: "A tab bar",
      props: { author: "@soontiago", date: "2026-12-05T18:00:00Z" },
      links: [],
      repo: "https://github.com/example/glass-tabs",
      effect: "liquid-glass-surfaces",
    },
    {
      code: "D1206-M1",
      creator: "kav",
      title: "Hold",
      liked: true,
      liked_at: "2026-12-06T15:04:05Z",
      section: "Mobile & Native",
      topic_tags: [],
      summary: ["Hold to confirm"],
      repo: "not a url",
      effect: "Not A Slug",
    },
  ],
  creator_weights: { soontiago: 1 },
  likes_history: [{ at: "2026-12-06T15:04:05+08:00", codes: ["D1206-M1"] }],
  library: { note: "Mid-week test edition in Asia/Taipei" },
};

test("public reads hide the ledger and strip timezone text", async () => {
  const env = mockEnv(ledger);
  const likes = await worker.fetch(new Request("https://x.tasteful.work/api/likes"), env);
  assert.equal(likes.status, 200);
  assert.match(likes.headers.get("cache-control"), /no-store/);
  assert.doesNotMatch(likes.headers.get("cache-control"), /max-age|immutable/);
  assert.deepEqual(await likes.json(), { liked: ["D1206-M1"], count: 1 });

  const pieces = await worker.fetch(new Request("https://x.tasteful.work/api/pieces?section=web"), env);
  const body = await pieces.json();
  assert.equal(body.pieces.length, 1);
  assert.equal(body.pieces[0].title, "Glass tabs");
  assert.equal(body.pieces[0].props.date, "2026-12-05");
  assert.equal(body.pieces[0].repo, "https://github.com/example/glass-tabs");
  assert.equal(body.pieces[0].guide, "/effects/liquid-glass-surfaces.md");
  assert.equal(body.library.note, "Mid-week edition in");
  assert.equal(JSON.stringify(body).includes("creator_weights"), false);
  assert.equal(JSON.stringify(body).includes("likes_history"), false);
  assert.equal(JSON.stringify(body).includes("Asia/Taipei"), false);

  const paged = await worker.fetch(new Request("https://x.tasteful.work/api/pieces?offset=1&limit=1"), env);
  const page = await paged.json();
  assert.equal(page.total, 2);
  assert.equal(page.count, 1);
  assert.equal(page.pieces[0].code, "D1206-M1");
  assert.equal(page.pieces[0].liked_at, "2026-12-06");
  assert.equal(page.pieces[0].repo, null);
  assert.equal(page.pieces[0].guide, null);
});

test("me and logout are public, ledger replacement is owner-only", async () => {
  const env = mockEnv(ledger);
  const me = await worker.fetch(new Request("https://x.tasteful.work/api/me"), env);
  assert.deepEqual(await me.json(), { owner: false });
  const logout = await worker.fetch(new Request("https://x.tasteful.work/auth/logout"), env);
  assert.equal(logout.status, 302);

  const denied = await worker.fetch(new Request("https://x.tasteful.work/api/ledger", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pieces: [{ code: "X" }] }),
  }), env);
  assert.equal(denied.status, 401);
  const replaced = await worker.fetch(new Request("https://x.tasteful.work/api/ledger", {
    method: "PUT",
    headers: { "content-type": "application/json", "x-owner-key": "test-owner-key" },
    body: JSON.stringify({ pieces: [{ code: "X", title: "X", source_page: "design-web" }] }),
  }), env);
  assert.equal(replaced.status, 200);
  const likes = await worker.fetch(new Request("https://x.tasteful.work/api/likes"), env);
  assert.deepEqual(await likes.json(), { liked: [], count: 0 });
});

test("owner writes require the owner key and keep dates public", async () => {
  const env = mockEnv(ledger);
  const denied = await worker.fetch(new Request("https://x.tasteful.work/api/like", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "D1206-W1", liked: true }),
  }), env);
  assert.equal(denied.status, 401);

  const wrongVerb = await worker.fetch(new Request("https://x.tasteful.work/api/like"), env);
  assert.equal(wrongVerb.status, 405);

  const liked = await worker.fetch(new Request("https://x.tasteful.work/api/like", {
    method: "POST",
    headers: { "content-type": "application/json", "x-owner-key": "test-owner-key" },
    body: JSON.stringify({ code: "D1206-W1", liked: true }),
  }), env);
  assert.equal(liked.status, 200);
  const saved = await liked.json();
  assert.equal(saved.liked, true);
  assert.match(saved.liked_at, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(saved.liked_codes.includes("D1206-W1"));

  const ledgerRes = await worker.fetch(new Request("https://x.tasteful.work/api/ledger", {
    headers: { authorization: "Bearer test-owner-key" },
  }), env);
  assert.equal(ledgerRes.status, 200);
  const full = await ledgerRes.json();
  assert.equal(full.pieces.find((p) => p.code === "D1206-W1").liked, true);
});

test("html responses stay no-cache and carry the shared asset version", async () => {
  const env = mockEnv(ledger, () => new Response("<head></head><body></body>", {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  }));
  const res = await worker.fetch(new Request("https://x.tasteful.work/"), env);
  assert.equal(res.headers.get("cache-control"), "no-cache");
  const html = await res.text();
  assert.match(html, new RegExp(`/theme.css\\?v=${ASSET_VERSION}`));
  assert.match(html, new RegExp(`/liquid.js\\?v=${ASSET_VERSION}`));
});

test("media is immutable and the report index is not stored", async () => {
  const env = mockEnv(ledger, () => new Response("img", {
    status: 200,
    headers: { "content-type": "image/webp" },
  }));
  const media = await worker.fetch(new Request("https://x.tasteful.work/media/a.webp"), env);
  assert.equal(media.headers.get("cache-control"), "public, max-age=31536000, immutable");

  const indexEnv = mockEnv(ledger, () => new Response("[]", {
    status: 200,
    headers: { "content-type": "application/json" },
  }));
  const index = await worker.fetch(new Request("https://x.tasteful.work/reports/index.json"), indexEnv);
  assert.equal(index.headers.get("cache-control"), "no-store");
});
