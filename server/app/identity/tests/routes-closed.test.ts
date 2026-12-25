/* Every route is closed: every route the server registers (the route files of server/app/routes/** and
   server/app/proofs/**, read the way the router reads them) is asked with no session through the request handler
   of the start (gate.ts createRequestHandler, the one server/server.ts uses), with the sign-in connector of a
   start handed over (the contract's fixture). Each must answer 401, except the short allow list below.
   A new open route fails this test until it is written in ALLOWED here.
   The test opening's addresses (/api/test-hooks and below): this file runs with the opening OFF, where their route file
   declares nothing and they are addresses no route declares (404); with the opening ON the door passes them to their own
   checks (tests/test-hooks-door.test.ts, the three states).
   Real Postgres: a scratch database ms_scratch_coreid_r<pid>_<hex> made from DATABASE_URL, given the app's steps,
   dropped at the end. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { createAppRouter, DEFAULT_ROUTE_ROOTS } from "../../router.ts";
import { createDatabase } from "../../db/index.ts";
import { useSignIn } from "../signin.ts";
import { createRequestHandler } from "../gate.ts";
import fixture from "../../../connectors/fixtures/sign-in/index.mjs";
import { portOf } from "../../../port-of.ts";
import { NOTIFY_PATH, NOTIFY_SECRET_VAR, STATUS_PATH } from "../../usecases/connections/constants.ts";
const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.ts");

/** The routes answered before a sign-in. Each line: why it may be open. */
const ALLOWED = new Map([
  ["GET /api/health", "the health of the server and the database, for probes; no record"],
  [
    "GET /api/v3/boot/app",
    "the product's words, brand and connector labels the Welcome and sign-in screens draw; never a document or a key"
  ],
  [
    "GET /api/welcome",
    "what the Welcome screen needs before a sign-in: the sign-in way and whether the first account is still open"
  ],
  [
    `POST ${NOTIFY_PATH}`,
    "Unipile's report of a member's sign-in: the token the app signed into the address is checked"
  ],
  [
    `POST ${STATUS_PATH}`,
    "Unipile's report of an account's state: the token the app signed into the address is checked"
  ]
]);

let adminUrl, name, db, server, base;

function routeFiles(dir) {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) out.push(...routeFiles(p));
    else if (/\.(ts|mjs)$/.test(n) && !n.startsWith("_") && !n.endsWith(".test.ts")) out.push(p);
  }
  return out;
}

async function allRoutes() {
  const list: { method: string; path: string }[] = [];
  for (const root of DEFAULT_ROUTE_ROOTS) {
    let files: string[] = [];
    try {
      files = routeFiles(root);
    } catch {
      continue;
    }
    for (const f of files) {
      let mod;
      try {
        mod = await import(pathToFileURL(f).href);
      } catch {
        continue;
      }
      for (const r of Array.isArray(mod.routes) ? mod.routes : [])
        if (!r.twin) list.push({ method: r.method, path: r.path });
    }
  }
  return list;
}

before(async () => {
  adminUrl = process.env.DATABASE_URL;
  assert.ok(adminUrl, "DATABASE_URL is not set: this test needs the local Postgres");
  name = `ms_scratch_coreid_r${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: u.toString() };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  assert.equal(spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" }).status, 0);
  db = createDatabase({ connectionString: u.toString(), applicationName: "routes-closed-test" });
  const app = await createAppRouter({ db, twin: false });
  useSignIn(fixture, "fixture");
  let handleApi: ReturnType<typeof createRequestHandler> | null = null;
  server = http.createServer((req, res) => handleApi?.(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
  // The app's own address is this server (its port): a change sent from it passes the origin rule and meets the session rule.
  handleApi = createRequestHandler({ app, signIn: fixture, env: { PORT: String(portOf(server)) } });
});

after(async () => {
  useSignIn(null);
  if (server)
    await new Promise(ok => {
      server.closeAllConnections?.();
      server.close(() => ok(undefined));
    });
  if (db) await db.close();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
});

test("every route the server registers answers 401 with no session, except the allow list", {
  timeout: 300_000
}, async () => {
  const routes = await allRoutes();
  assert.ok(routes.length > 100, `${routes.length} routes found`);
  const open: string[] = [];
  const allowedSeen = new Set();
  for (const r of routes) {
    const p = r.path.replace(/:([A-Za-z0-9_]+)/g, "zz-$1");
    const key = `${r.method} ${r.path}`;
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 5000);
    let status;
    try {
      const res = await fetch(base + p, {
        method: r.method,
        signal: ac.signal,
        headers: r.method === "GET" ? {} : { "content-type": "application/json", origin: base },
        body: r.method === "GET" ? undefined : "{}"
      });
      status = res.status;
      await res.body?.cancel();
    } catch (e) {
      status = e.name === "AbortError" ? "no answer in 5 s (an open stream)" : e.message;
    } finally {
      clearTimeout(t);
    }
    if (ALLOWED.has(key)) {
      allowedSeen.add(key);
      continue;
    }
    if (status !== 401) open.push(`${key}: ${status}`);
  }
  console.log(`routes listed ${routes.length}; allowed ${allowedSeen.size}: ${[...allowedSeen].join(", ")}`);
  assert.deepEqual(open, [], `${open.length} of ${routes.length} routes answer without a session`);
});

test("Unipile's two calls, from its server (no session, no page), meet the route's own token check", async () => {
  const kept = process.env[NOTIFY_SECRET_VAR];
  process.env[NOTIFY_SECRET_VAR] = "invented-callback-secret";
  try {
    for (const at of [`${NOTIFY_PATH}?c=conn-invented&t=forged`, `${STATUS_PATH}?t=forged`]) {
      const res = await fetch(base + at, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}"
      });
      assert.equal(res.status, 403, at);
      assert.match((await res.json()).error.message, /^This callback address was not signed by /, at);
    }
  } finally {
    if (kept === undefined) delete process.env[NOTIFY_SECRET_VAR];
    else process.env[NOTIFY_SECRET_VAR] = kept;
  }
});

test("the start's request handler holding no sign-in connector answers 401 on a closed route, whatever headers come", async () => {
  useSignIn(null); // an in-process router's caller.ts would read the headers below
  try {
    const app = await createAppRouter({ db, twin: false });
    const bare = createRequestHandler({ app, signIn: null });
    const srv = http.createServer((req, res) => bare(req, res, new URL(req.url ?? "/", "http://x")));
    await new Promise(ok => srv.listen(0, "127.0.0.1", () => ok(undefined)));
    const at = `http://127.0.0.1:${portOf(srv)}`;
    try {
      const bareHeaders: { [name: string]: string }[] = [
        {},
        { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-bare" },
        { "x-app-test-person": "member-bare-1" }
      ];
      for (const headers of bareHeaders) {
        const r = await fetch(`${at}/api/screens/settings`, { headers });
        assert.equal(r.status, 401, `${JSON.stringify(headers)}: ${r.status}`);
        await r.body?.cancel();
      }
    } finally {
      await new Promise(ok => {
        srv.closeAllConnections?.();
        srv.close(() => ok(undefined));
      });
    }
  } finally {
    useSignIn(fixture, "fixture");
  }
});

test("/api/auth/* goes to the sign-in connector, never to the router", async () => {
  const r = await fetch(`${base}/api/auth/get-session`);
  assert.notEqual(r.status, 401);
  const body = await r.text();
  assert.doesNotMatch(body, /no route for/, "the router answered an /api/auth address");
});
