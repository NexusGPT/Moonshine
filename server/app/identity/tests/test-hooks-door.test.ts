/* The door (gate.ts) and the addresses of the server's test opening (/api/test-hooks and below,
   server/app/routes/test-hooks/hooks.ts). The real start with the shipped settings, no database, a free port of its own (another test file starts the server on 4052 at the same time), in three
   states:
   - opening on (MOONSHINE_TEST_HOOKS=1, not production): a request from this machine with no session reaches
     GET /api/test-hooks (200); the same with a forwarding header is refused by the route itself (403); any other closed
     route still answers 401;
   - opening off: /api/test-hooks is an address no route declares (404 not-found);
   - production with the switch set: the same as off. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer, stopServer } from "./start-server.ts";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.ts");
/** A free port, and another one when another process took it first (start-server.ts; round 3 of the hardening). */
let BASE: string | null = null;

async function withServer(extra, fn) {
  const env = { ...process.env };
  for (const k of ["DATABASE_URL", "APP_TWIN", "MOONSHINE_LISTEN", "MOONSHINE_SETTINGS", "PORT"]) delete env[k];
  Object.assign(env, extra);
  for (const [k, v] of Object.entries(extra)) if (v === undefined) delete env[k];
  const srv = await startServer({ serverFile: SERVER, root: ROOT, env, waitMs: 30_000 });
  BASE = srv.base;
  try {
    await fn(srv.output());
  } finally {
    await stopServer(srv.child);
  }
}
const get = async (p, headers = {}) => {
  const r = await fetch(BASE + p, { headers });
  return { status: r.status, body: await r.json() };
};

test("opening on: GET /api/test-hooks from this machine with no session answers 200; forwarded 403; other routes still 401", {
  timeout: 60_000
}, async () => {
  await withServer({ MOONSHINE_TEST_HOOKS: "1", NODE_ENV: undefined }, async () => {
    const r = await get("/api/test-hooks");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.clock, true);
    const fwd = await get("/api/test-hooks", { "x-forwarded-for": "203.0.113.9" });
    assert.equal(fwd.status, 403, JSON.stringify(fwd.body));
    assert.equal((await get("/api/test-hooks/journal")).status, 200);
    assert.equal((await get("/api/screens/settings")).status, 401);
  });
});

test("opening off: /api/test-hooks is an address no route declares (404)", { timeout: 60_000 }, async () => {
  // Opening off: a start needs a database (the test's own, its steps applied by the start).
  await withServer(
    { MOONSHINE_TEST_HOOKS: undefined, NODE_ENV: undefined, DATABASE_URL: process.env.DATABASE_URL },
    async () => {
      const r = await get("/api/test-hooks");
      assert.equal(r.status, 404, JSON.stringify(r.body));
      assert.deepEqual(r.body.error.code, "not-found");
    }
  );
});

test("production with the switch set: the same as off (404)", { timeout: 60_000 }, async () => {
  await withServer(
    { MOONSHINE_TEST_HOOKS: "1", NODE_ENV: "production", DATABASE_URL: process.env.DATABASE_URL },
    async () => {
      const r = await get("/api/test-hooks");
      assert.equal(r.status, 404, JSON.stringify(r.body));
    }
  );
});
