/* Writes from another origin. A request that changes something (every method but GET, HEAD and OPTIONS) to a closed
   route is refused with 403 unless its Origin is exactly the app's own address (or, with no Origin, its Referer starts
   with it); with neither it is refused; a body must be JSON by its content type. The app's own address is the one the
   sign-in trusts (BETTER_AUTH_URL, else http://localhost:<PORT> and http://127.0.0.1:<PORT>), never the request's.
   In-process: the start's request handler (gate.ts), the router, the local sign-in connector, a scratch database
   ms_scratch_coreid_w<pid>_<hex> made from DATABASE_URL and dropped at the end. Invented names, e-mails at example.com. */

import { NOTIFY_PATH, STATUS_PATH } from "../../usecases/connections/constants.ts";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { createAppRouter, DEFAULT_ROUTE_ROOTS } from "../../router.ts";
import { createDatabase } from "../../db/index.ts";
import { useSignIn } from "../signin.ts";
import { createRequestHandler } from "../gate.ts";
import { invitationCheck } from "../invitations.ts";
import createLocal from "../../../../connectors/sign-in/local/index.ts";
import { portOf } from "../../../port-of.ts";
const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.ts");
const PASSWORD = "Invented-pass-7714!";

let adminUrl, name, url, db, raw, server, base, port, local, lead, teamId;

async function send(
  method: string,
  p: string,
  { headers = {}, body, raw: rawBody }: { headers?: { [name: string]: string }; body?: unknown; raw?: string } = {}
) {
  const r = await fetch(base + p, {
    method,
    headers,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
  });
  const text = await r.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, body: json, setCookie: r.headers.getSetCookie() };
}
const sessionPair = setCookie => setCookie.map(s => s.split(";")[0]).find(p => /session_token=/.test(p)) ?? null;
const invited = async email =>
  (await raw.query("select count(*)::int as n from member where identity = $1", [email])).rows[0].n;

before(async () => {
  adminUrl = process.env.DATABASE_URL;
  assert.ok(adminUrl, "DATABASE_URL is not set: this test needs the local Postgres");
  name = `ms_scratch_coreid_w${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  url = u.toString();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: url };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  assert.equal(spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" }).status, 0);
  db = createDatabase({ connectionString: url, applicationName: "writes-test" });
  raw = new pg.Client({ connectionString: url });
  await raw.connect();
  let handleApi: ReturnType<typeof createRequestHandler> | null = null;
  server = http.createServer((req, res) => handleApi?.(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
  port = portOf(server);
  base = `http://127.0.0.1:${port}`;
  const appEnv = { DATABASE_URL: url, PORT: String(port) };
  local = createLocal({ settings: null, env: appEnv, mayJoin: invitationCheck(db) });
  useSignIn(local, "local");
  const app = await createAppRouter({ db, twin: false });
  handleApi = createRequestHandler({ app, signIn: local, productName: "Invented Product", env: appEnv });
  const own = { origin: base, "content-type": "application/json" };
  const up = await send("POST", "/api/auth/sign-up/email", {
    headers: own,
    body: { email: "lena.writes@example.com", password: PASSWORD, name: "Lena Writes" }
  });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  lead = sessionPair(up.setCookie);
  const team = await send("POST", "/api/welcome/first-team", {
    headers: { ...own, cookie: lead },
    body: { teamName: "Invented Team" }
  });
  assert.equal(team.status, 200, JSON.stringify(team.body));
  teamId = team.body.teamId;
});

after(async () => {
  useSignIn(null);
  if (server)
    await new Promise(ok => {
      server.closeAllConnections?.();
      server.close(() => ok(undefined));
    });
  await local?.close?.();
  if (raw) await raw.end();
  if (db) await db.close();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
});

const invite = (email, headers, opts = {}) =>
  send("POST", "/api/actions/add-member", {
    headers: { cookie: lead, ...headers },
    body: { name: "Invented Person", email, teamId, industries: [] },
    ...opts
  });

test("the four ways of the reading are refused with 403 and write nothing", async () => {
  const ways = [
    [
      "another site",
      "evil.one@example.com",
      { origin: "https://evil.example.com", "content-type": "application/json" }
    ],
    [
      "another port of this machine",
      "evil.two@example.com",
      { origin: `http://localhost:${port === 5173 ? 5174 : 5173}`, "content-type": "application/json" }
    ],
    [
      "no Origin, a cross-site fetch header",
      "evil.three@example.com",
      { "sec-fetch-site": "cross-site", "content-type": "application/json" }
    ],
    ["text/plain from the app's own page", "evil.four@example.com", { origin: base, "content-type": "text/plain" }],
    [
      "a foreign Referer only",
      "evil.five@example.com",
      { referer: "https://evil.example.com/page", "content-type": "application/json" }
    ]
  ];
  const wrong: string[] = [];
  for (const [why, email, headers] of ways) {
    const r = await invite(email, headers);
    if (r.status !== 403 || (await invited(email)) !== 0)
      wrong.push(`${why}: ${r.status}, written ${await invited(email)}`);
  }
  assert.deepEqual(wrong, []);
});

test("the app's own page is accepted: its Origin, or with no Origin its Referer", async () => {
  const a = await invite("own.origin@example.com", { origin: base, "content-type": "application/json" });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const b = await invite("own.referer@example.com", {
    referer: `${base}/app/ui/index.html`,
    "content-type": "application/json; charset=utf-8"
  });
  assert.equal(b.status, 200, JSON.stringify(b.body));
  const c = await invite("own.localhost@example.com", {
    origin: `http://localhost:${port}`,
    "content-type": "application/json"
  });
  assert.equal(c.status, 200, "the app's other default name");
});

function routeFiles(dir) {
  const out: string[] = [];
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const n of names) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) out.push(...routeFiles(p));
    else if (/\.(ts|mjs)$/.test(n) && !n.startsWith("_") && !n.endsWith(".test.ts")) out.push(p);
  }
  return out;
}

test("every route that changes something refuses a foreign Origin, with the lead's session", {
  timeout: 300_000
}, async () => {
  const writes: { method: string; path: string; twin?: boolean }[] = [];
  for (const f of DEFAULT_ROUTE_ROOTS.flatMap(routeFiles)) {
    let mod;
    try {
      mod = await import(pathToFileURL(f).href);
    } catch {
      continue;
    }
    for (const r of Array.isArray(mod.routes) ? mod.routes : [])
      if (!r.twin && !["GET", "HEAD", "OPTIONS"].includes(r.method)) writes.push(r);
  }
  assert.ok(writes.length > 50, `${writes.length} routes that change something`);
  const accepted: string[] = [];
  for (const r of writes) {
    const p = r.path.replace(/:([A-Za-z0-9_]+)/g, "zz-$1");
    const res = await send(r.method, p, {
      headers: { cookie: lead, origin: "https://evil.example.com", "content-type": "application/json" },
      body: {}
    });
    /* called by Unipile's server, which has no page: their own token check is tested in routes-closed.test.ts */
    if (r.path === NOTIFY_PATH || r.path === STATUS_PATH) continue;
    if (res.status !== 403) accepted.push(`${r.method} ${r.path}: ${res.status}`);
  }
  console.log(
    `routes that change something: ${writes.length}; refusing a foreign Origin: ${writes.length - accepted.length}`
  );
  assert.deepEqual(accepted, [], `${accepted.length} of ${writes.length} accept a foreign Origin`);
});
