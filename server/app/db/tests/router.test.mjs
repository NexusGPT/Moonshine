/* The router (server/app/router.mjs) on fixture route folders, served by a real HTTP
   server on a free port. No database needed: a fake db stands in. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAppRouter, DEFAULT_ROUTE_ROOTS } from "../../router.mjs";
import { fakeDatabase } from "../fake-database.mjs";
import { noteStatement } from "../sql-log.mjs";

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
const GOOD = [path.join(FIX, "good-routes"), path.join(FIX, "good-proofs"), path.join(FIX, "missing-folder")];
const BAD = [path.join(FIX, "bad-routes")];

const notConfigured = {
  ...fakeDatabase(() => {
    throw new Error("not configured");
  }),
  configured: false
};
const fakeDb = fakeDatabase(text => {
  noteStatement(text, 0.1);
  return [{ now: "2026-12-03T08:12:00.000Z" }];
});

async function serve(router) {
  const srv = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(r => srv.listen(0, "127.0.0.1", () => r(undefined)));
  const address = srv.address();
  const base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  return { srv, call: (p, init) => fetch(base + p, init) };
}

let good, goodTwin, bad, goodRouter, badRouter;
before(async () => {
  goodRouter = await createAppRouter({ db: fakeDb, roots: GOOD });
  good = await serve(goodRouter);
  goodTwin = await serve(await createAppRouter({ db: fakeDb, roots: GOOD, twin: true }));
  badRouter = await createAppRouter({ db: notConfigured, roots: BAD });
  bad = await serve(badRouter);
});
after(() => {
  for (const s of [good, goodTwin, bad]) s.srv.close();
});

test("the default roots are server/app/routes and server/app/proofs", () => {
  assert.deepEqual(
    DEFAULT_ROUTE_ROOTS.map(r => path.relative(path.join(FIX, "..", "..", ".."), r)),
    ["routes", "proofs"]
  );
});

test("loads every route file at any depth, skips helpers and tests, tolerates a missing folder", async () => {
  const rep = goodRouter.report();
  assert.equal(rep.files, 3, JSON.stringify(rep));
  assert.deepEqual(rep.failed, []);
  assert.deepEqual(await (await good.call("/api/deep")).json(), { deep: true });
  assert.equal((await good.call("/api/from-test-file")).status, 404);
});

test("a literal segment beats a parameter; parameters are decoded", async () => {
  assert.deepEqual(await (await good.call("/api/screens/need")).json(), { screen: "need" });
  assert.deepEqual(await (await good.call("/api/screens/pool%20merge")).json(), { id: "pool merge" });
});

test("unknown path and wrong method answer the contract 404", async () => {
  for (const [p, init] of [
    ["/api/nope", undefined],
    ["/api/screens/need", { method: "POST" }]
  ]) {
    const r = await good.call(p, init);
    assert.equal(r.status, 404);
    const body = await r.json();
    assert.equal(body.error.code, "not-found");
    assert.equal(body.error.field, null);
  }
});

test("a twin-only route answers 404 without APP_TWIN and works with it", async () => {
  const init = { method: "POST", body: JSON.stringify({ state: "J1" }) };
  const off = await good.call("/api/test/reset", init);
  assert.equal(off.status, 404);
  assert.equal((await off.json()).error.code, "not-found");
  assert.equal(goodRouter.report().twinSkipped, 1);
  const on = await goodTwin.call("/api/test/reset", init);
  assert.equal(on.status, 200);
  assert.deepEqual(await on.json(), { state: "J1" });
});

test("body: echoed when JSON, invalid when not", async () => {
  const ok = await good.call("/api/actions/echo-thing", { method: "POST", body: '{"a":1}' });
  assert.deepEqual(await ok.json(), { got: { a: 1 } });
  const badJson = await good.call("/api/actions/echo-thing", { method: "POST", body: "{a:" });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, "invalid");
});

test("errors: ctx.fail keeps code, message and field; a crash is 500 without its detail; silence is 500", async () => {
  const refused = await good.call("/api/refuse");
  assert.equal(refused.status, 422);
  assert.deepEqual(await refused.json(), { error: { code: "refused", message: "a rule says no", field: "stage" } });
  const boom = await good.call("/api/boom");
  assert.equal(boom.status, 500);
  const boomBody = await boom.json();
  assert.equal(boomBody.error.code, "internal");
  assert.ok(!boomBody.error.message.includes("private detail"), "the crash detail stays in the log");
  const silent = await good.call("/api/silent");
  assert.equal(silent.status, 500);
  assert.equal((await silent.json()).error.code, "internal");
});

test("a route may write the response itself (a stream)", async () => {
  const r = await good.call("/api/proof/stream");
  assert.equal(r.headers.get("content-type"), "text/event-stream");
  assert.equal(await r.text(), "data: one\n\n");
});

test("x-app-sql counts the statements of THIS request only", async () => {
  const [a, b] = await Promise.all([good.call("/api/count"), good.call("/api/screens/need")]);
  assert.equal(a.headers.get("x-app-sql"), "1");
  assert.equal(b.headers.get("x-app-sql"), "0");
  assert.ok(a.headers.get("x-app-request-id"));
  assert.equal(a.headers.get("cache-control"), "no-store");
});

test("health with a database: one statement, the database time", async () => {
  const r = await good.call("/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("x-app-sql"), "1");
  const body = await r.json();
  assert.equal(body.database.state, "up");
  assert.equal(body.database.now, "2026-12-03T08:12:00.000Z");
});

test("bad route files are reported, not loaded, and do not stop the good one", async () => {
  const rep = badRouter.report();
  const reasons = Object.fromEntries(rep.failed.map(f => [path.basename(f.file), f.reason]));
  assert.deepEqual(Object.keys(reasons).sort(), ["bad-path.mjs", "broken.mjs", "dup.mjs", "no-export.mjs"]);
  assert.match(reasons["broken.mjs"], /import failed: broken on import/);
  assert.match(reasons["dup.mjs"], /already declared by .*a-fine\.mjs/);
  assert.match(reasons["no-export.mjs"], /no `routes` array/);
  assert.match(reasons["bad-path.mjs"], /does not start with \/api\//);
  assert.deepEqual(await (await bad.call("/api/screens/x")).json(), { id: "x" });
});

test("health without a database: 503, 'not configured', failed files listed", async () => {
  const r = await bad.call("/api/health");
  assert.equal(r.status, 503);
  const body = await r.json();
  assert.equal(body.ok, false);
  assert.deepEqual(body.database, { state: "not configured" });
  assert.equal(body.routes.failed.length, 4);
});
