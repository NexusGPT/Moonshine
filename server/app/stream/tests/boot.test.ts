/* The real server (server/server.ts) as a child process on a free port of its own (identity/tests/start-server.ts: the
   system gives the port, and the start goes again on another one when another process took it first).
   The stream route asks the identity part who is calling, and that part reads the database.
   DATABASE_URL unset: the router loads the stream route file without failure, nobody gets 401,
   a twin person gets 503 (no database to look them up) and the server stays up.
   DATABASE_URL set: a twin person with no member row gets 401 (the lookup ran and found nobody).
   A person with a member row opening the stream is shown by the identity tests (the resolver),
   the injected stream tests (the stream) and the journey tests (both, on a seeded state).
   Stops only the child it started, by its pid. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer, stopServer } from "../../identity/tests/start-server.ts";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import YAML from "yaml";

const RENAMED = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../identity/tests/fixtures/settings-renamed.yaml"
);

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
let BASE: string | null = null;

function boot(extraEnv) {
  const env = { ...process.env, ...extraEnv };
  delete env.NODE_ENV;
  delete env.PORT;
  for (const [k, v] of Object.entries(extraEnv)) if (v === undefined) delete env[k];
  let srv: Awaited<ReturnType<typeof startServer>> | null = null;
  const ready = startServer({ serverFile: path.join(REPO, "server/server.ts"), root: REPO, env, waitMs: 20_000 }).then(
    x => {
      srv = x;
      BASE = x.base;
    }
  );
  const stop = () => (srv ? stopServer(srv.child) : Promise.resolve());
  return { ready, stop, log: () => (srv ? srv.output() : "") };
}

test("the real server loads the stream route and serves it on the twin", { timeout: 40_000 }, async () => {
  // The test person needs both switches: APP_TWIN=1 and the test opening MOONSHINE_TEST_HOOKS=1 (server/app/identity/test-opening.ts).
  const s = boot({ DATABASE_URL: undefined, APP_TWIN: "1", MOONSHINE_TEST_HOOKS: "1" });
  try {
    await s.ready;
    const health = await (await fetch(`${BASE}/api/health`)).json();
    assert.deepEqual(health.routes.failed, [], JSON.stringify(health.routes));
    assert.ok(health.routes.registered >= 1);

    const r = await fetch(`${BASE}/api/stream?sid=sid-boot-anon`);
    assert.equal(r.status, 401);
    assert.equal((await r.json()).error.code, "unauthenticated");

    const noDb = await fetch(`${BASE}/api/stream?sid=sid-boot-twin`, {
      headers: { "x-app-test-person": "person-ivo" }
    });
    assert.equal(noDb.status, 503);
    assert.equal((await noDb.json()).error.code, "unavailable");

    const after = await fetch(`${BASE}/api/health`);
    assert.ok(after.status === 200 || after.status === 503, `the server stays up after the 503, got ${after.status}`);
  } finally {
    await s.stop();
  }
});

test("with a database, a twin person with no member row gets 401 from the real lookup", {
  timeout: 40_000,
  skip: !process.env.DATABASE_URL
}, async () => {
  const s = boot({ APP_TWIN: "1", MOONSHINE_TEST_HOOKS: "1" });
  try {
    await s.ready;
    const r = await fetch(`${BASE}/api/stream?sid=sid-boot-nobody`, {
      headers: { "x-app-test-person": "person-zzstreamboot" }
    });
    assert.equal(r.status, 401);
    assert.equal((await r.json()).error.code, "unauthenticated");
  } finally {
    await s.stop();
  }
});

test("off the twin the real server answers 401 even with the test header", { timeout: 40_000 }, async () => {
  // A copy renamed by its settings: the 401 words carry the product name of the settings (invented: tests/fixtures).
  // No database: allowed only under the test switch, which leaves the twin off (APP_TWIN unset).
  const s = boot({
    DATABASE_URL: undefined,
    APP_TWIN: undefined,
    MOONSHINE_TEST_HOOKS: "1",
    MOONSHINE_SETTINGS: RENAMED
  });
  try {
    await s.ready;
    const r = await fetch(`${BASE}/api/stream?sid=sid-boot-plain`, { headers: { "x-app-test-person": "person-ivo" } });
    assert.equal(r.status, 401);
    assert.deepEqual(await r.json(), {
      error: {
        code: "unauthenticated",
        message: `sign in to use ${YAML.parse(readFileSync(RENAMED, "utf8")).product.name}`,
        field: null
      }
    });
  } finally {
    await s.stop();
  }
});
