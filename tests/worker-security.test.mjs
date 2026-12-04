import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.mjs";

const makeEnv = (status = 200) => ({
  ASSETS: {
    fetch: async () => new Response("<main>ok</main>", {
      status,
      headers: { "content-type": "text/html" }
    })
  }
});

test("applies browser security headers to static responses", async () => {
  const response = await worker.fetch(new Request("https://example.test/"), makeEnv());
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  const csp = response.headers.get("content-security-policy") || "";
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /dyzlprijwoxyxvynlkai\.supabase\.co/);
  assert.match(csp, /script-src-attr 'none'/);
  assert.doesNotMatch(csp, /script-src 'self'[^;]*unsafe-inline/);
});

test("keeps HTML revalidation enabled for fresh deployments", async () => {
  const response = await worker.fetch(new Request("https://example.test/index.html"), makeEnv());
  assert.equal(response.headers.get("cache-control"), "no-cache, must-revalidate");
});

test("preserves the asset response status and body", async () => {
  const response = await worker.fetch(new Request("https://example.test/missing"), makeEnv(404));
  assert.equal(response.status, 404);
  assert.equal(await response.text(), "<main>ok</main>");
});

test("rejects unsupported same-origin methods without invoking assets", async () => {
  let called = false;
  const env = { ASSETS: { fetch: async () => { called = true; return new Response("unexpected"); } } };
  const response = await worker.fetch(new Request("https://example.test/", { method: "POST" }), env);
  assert.equal(response.status, 405);
  assert.equal(called, false);
});

test("revalidates the service worker script so PWA updates propagate", async () => {
  const response = await worker.fetch(new Request("https://example.test/service-worker.js"), makeEnv());
  assert.equal(response.headers.get("cache-control"), "no-cache, must-revalidate");
});
