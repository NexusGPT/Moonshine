/* The real server (server/server.ts) as a child process on a free port (start-server.ts; round 3 of the hardening:
   before, the fixed port 8819 of APP_IDENTITY_TEST_PORT),
   DATABASE_URL unset. Without APP_TWIN the three twin routes answer 404; with APP_TWIN=1 the
   route file loads and lists the test people. Stops only the child it started, by its pid. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer, stopServer } from "./start-server.ts";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
let BASE: string | null = null;

function boot(extraEnv) {
  const env = { ...process.env, ...extraEnv };
  delete env.NODE_ENV;
  delete env.PORT;
  for (const [k, v] of Object.entries(extraEnv)) if (v === undefined) delete env[k];
  let srv: Awaited<ReturnType<typeof startServer>> | null = null;
  const ready = startServer({ serverFile: path.join(REPO, "server/server.ts"), root: REPO, env, waitMs: 20_000 }).then(
    s => {
      srv = s;
      BASE = s.base;
    }
  );
  const stop = () => (srv ? stopServer(srv.child) : Promise.resolve());
  return { ready, stop, log: () => (srv ? srv.output() : "") };
}

const TWIN_ROUTES = [
  ["GET", "/api/test/identities", undefined],
  ["POST", "/api/test/sign-in", { identity: "member-lena" }],
  ["POST", "/api/test/reset", { state: "J1" }]
];

async function send(method, p, body?) {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: res.status, body: await res.json(), cookie: res.headers.get("set-cookie") };
}

test("without APP_TWIN the real server answers 404 on the three twin routes", { timeout: 40_000 }, async () => {
  // No database: allowed only under the test switch; the twin stays off (APP_TWIN unset).
  const s = boot({ DATABASE_URL: undefined, APP_TWIN: undefined, MOONSHINE_TEST_HOOKS: "1" });
  try {
    await s.ready;
    assert.match(s.log(), /twin-only skipped \(APP_TWIN off\)/);
    for (const [method, p, body] of TWIN_ROUTES) {
      const r = await send(method, p, body);
      assert.equal(r.status, 404, `${method} ${p}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.error.code, "not-found");
      assert.equal(r.cookie, null);
    }
  } finally {
    await s.stop();
  }
});

test("with APP_TWIN=1 and the test opening (MOONSHINE_TEST_HOOKS=1) the real server loads the identity route file and lists the test people", {
  timeout: 40_000
}, async () => {
  const s = boot({ DATABASE_URL: undefined, APP_TWIN: "1", MOONSHINE_TEST_HOOKS: "1" });
  try {
    await s.ready;
    const health = await (await fetch(`${BASE}/api/health`)).json();
    assert.deepEqual(health.routes.failed, [], JSON.stringify(health.routes));
    const r = await send("GET", "/api/test/identities");
    assert.equal(r.status, 200);
    assert.deepEqual(
      r.body,
      JSON.parse(await readFile(path.join(REPO, "journeys/fixtures/app/identities.json"), "utf8"))
    );
  } finally {
    await s.stop();
  }
});
