/* The real start (node server/server.mjs) on an EMPTY scratch database, with the local sign-in:
   - it applies the database steps itself;
   - by default it listens on 127.0.0.1 and one port only (PORT); MOONSHINE_LISTEN=all is said in the first line;
   - /api/auth/* is answered by the sign-in library: sign-up, the first team (administrator and team lead), a closed
     route with the session (200), after sign-out (401); a second sign-up without an invitation is refused;
   - the hosted edge's headers give no identity on a started server.
   A free port of its own, started again on another one if another process takes it first (start-server.mjs; round 3 of
   the hardening: before, the fixed port 4051, which failed while another process held it). Scratch database ms_scratch_coreid_s<pid>_<hex>, made from DATABASE_URL, dropped at
   the end. Invented names and e-mails (example.com). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { startServer, stopServer } from "./start-server.mjs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.mjs");
const SETTINGS = path.join(HERE, "fixtures/settings-local.yaml");
let PORT, BASE, srv;
const PASSWORD = "Invented-pass-5520!";

let adminUrl, name, url, child;
const out = () => srv.output();

function cleanEnv(extra) {
  const e = { ...process.env, ...extra };
  for (const k of [
    "APP_TWIN",
    "MOONSHINE_LISTEN",
    "MOONSHINE_SETTINGS",
    "BETTER_AUTH_URL",
    "BETTER_AUTH_SECRET",
    "AUTH_SECRET",
    "MOONSHINE_TEST_HOOKS",
    "APP_MIGRATE_ALLOW_REMOTE",
    "NODE_ENV"
  ])
    if (!(k in (extra ?? {}))) delete e[k];
  return e;
}

before(async () => {
  adminUrl = process.env.DATABASE_URL;
  assert.ok(adminUrl, "DATABASE_URL is not set: this test needs the local Postgres");
  name = `ms_scratch_coreid_s${process.pid}_${randomBytes(3).toString("hex")}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  url = u.toString();
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  // The SHIPPED settings (moonshine.settings.yaml, sign-in: local), no key typed: the one-command start.
  srv = await startServer({ serverFile: SERVER, root: ROOT, env: cleanEnv({ DATABASE_URL: url }) });
  ({ child, port: PORT, base: BASE } = srv);
  assert.match(out(), new RegExp(` on [^\\n]*:${PORT}`), `the server did not start: ${out().slice(-2000)}`);
});

after(async () => {
  if (child) await stopServer(child);
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
});

/** @param {string} method @param {string} p
    @param {{ cookie?: string | null, body?: unknown, headers?: { [name: string]: string } }} [o] */
async function call(method, p, { cookie, body, headers = {} } = {}) {
  /** @type {{ [name: string]: string }} */
  const h = { origin: BASE, ...headers };
  if (cookie) h.cookie = cookie;
  if (body) h["content-type"] = "application/json";
  const r = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, body: json, setCookie: r.headers.getSetCookie() };
}
const sessionPair = setCookie => setCookie.map(s => s.split(";")[0]).find(p => /session_token=/.test(p)) ?? null;

test("the start applies the database steps on an empty database", async () => {
  assert.match(out(), /database steps: 8 of 8 applied \(8 new\)/, out().slice(0, 3000));
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  const n = (await c.query("select count(*)::int as n from app_migration")).rows[0].n;
  await c.end();
  assert.equal(n, 8);
});

test("by default the start listens on 127.0.0.1 and one port only", async () => {
  const lines = out()
    .split("\n")
    .filter(l => /\[server\] moonshine v\S+ on /.test(l));
  assert.deepEqual(
    lines.map(l => l.replace(/.* on /, "")),
    [`:${PORT} (127.0.0.1)`],
    out().slice(0, 3000)
  );
});

test("MOONSHINE_LISTEN=all is said in the first line, with the three ports of a host", async () => {
  const r = spawnSync(process.execPath, [SERVER, "--check"], {
    cwd: ROOT,
    encoding: "utf8",
    env: cleanEnv({ MOONSHINE_LISTEN: "all", PORT: "4052", MOONSHINE_SETTINGS: SETTINGS })
  });
  const first = r.stdout.split("\n")[0];
  assert.match(
    first,
    /LISTENING ON EVERY INTERFACE \(MOONSHINE_LISTEN=all\), ports 4052, 3000, 8080/,
    r.stdout + r.stderr
  );
  assert.equal(r.status, 0, r.stderr);
});

test("MOONSHINE_LISTEN=all is still the first line with the test switch on", async () => {
  const r = spawnSync(process.execPath, [SERVER, "--check"], {
    cwd: ROOT,
    encoding: "utf8",
    env: cleanEnv({ MOONSHINE_LISTEN: "all", MOONSHINE_TEST_HOOKS: "1", PORT: "4052", MOONSHINE_SETTINGS: SETTINGS })
  });
  const first = r.stdout.split("\n")[0];
  assert.match(first, /LISTENING ON EVERY INTERFACE \(MOONSHINE_LISTEN=all\)/, r.stdout.slice(0, 600) + r.stderr);
});

test("sign-up, the first team, a closed route with the session and after sign-out, over HTTP on the started server", async () => {
  assert.equal((await call("GET", "/api/screens/settings")).status, 401, "a closed route with no session");
  assert.equal((await call("GET", "/api/welcome")).body.firstAccountOpen, true);
  const up = await call("POST", "/api/auth/sign-up/email", {
    body: { email: "lena.welcome@example.com", password: PASSWORD, name: "Lena Welcome" }
  });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  const cookie = sessionPair(up.setCookie);
  assert.ok(cookie, "the library set its session cookie");
  const team = await call("POST", "/api/welcome/first-team", { cookie, body: { teamName: "Invented Team" } });
  assert.equal(team.status, 200, JSON.stringify(team.body));
  assert.equal(team.body.role, "partner", "the first account is the team lead");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  const rows = (
    await c.query(
      'select u.role, u.administrator, m.role as membership from "user" u, member b join membership m on m.member_id = b.id where b.identity = u.id'
    )
  ).rows;
  await c.end();
  assert.deepEqual(rows, [{ role: "lead", administrator: true, membership: "partner" }]);
  assert.equal((await call("GET", "/api/welcome")).body.firstAccountOpen, false);
  const again = await call("POST", "/api/welcome/first-team", { cookie, body: { teamName: "Invented Team" } });
  assert.equal(again.status, 409, "a second first team");
  assert.equal((await call("GET", "/api/screens/settings", { cookie })).status, 200, "a closed route with the session");
  assert.equal((await call("POST", "/api/auth/sign-out", { cookie, body: {} })).status, 200);
  assert.equal((await call("GET", "/api/screens/settings", { cookie })).status, 401, "after sign-out");
  const second = await call("POST", "/api/auth/sign-up/email", {
    body: { email: "tom.second@example.com", password: PASSWORD, name: "Tom Second" }
  });
  assert.equal(
    second.status,
    403,
    `a second sign-up without an invitation: ${second.status} ${JSON.stringify(second.body)}`
  );
  const signIn = await call("POST", "/api/auth/sign-in/email", {
    body: { email: "lena.welcome@example.com", password: PASSWORD }
  });
  assert.equal(signIn.status, 200);
  assert.equal(
    (await call("GET", "/api/screens/settings", { cookie: sessionPair(signIn.setCookie) })).status,
    200,
    "signed in again"
  );
});

test("on the started server an e-mail the team lead invited signs up and joins the team (the loader hands the invitation check to the connector)", async () => {
  const lead = await call("POST", "/api/auth/sign-in/email", {
    body: { email: "lena.welcome@example.com", password: PASSWORD }
  });
  assert.equal(lead.status, 200);
  const cookie = sessionPair(lead.setCookie);
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    const teamId = (await c.query("select team_id from membership where role = 'partner'")).rows[0].team_id;
    const inv = await call("POST", "/api/actions/add-member", {
      cookie,
      body: { name: "Noor Started", email: "noor.started@example.com", teamId, industries: [] }
    });
    assert.equal(inv.status, 200, JSON.stringify(inv.body));
    /* Hardening: the sign-up carries the code add-member showed once (before: no code). */
    const up = await call("POST", "/api/auth/sign-up/email", {
      body: { email: "noor.started@example.com", password: PASSWORD, name: "Noor Started", code: inv.body.once?.code }
    });
    assert.equal(up.status, 200, `the invited e-mail: ${up.status} ${JSON.stringify(up.body)}`);
    assert.equal((await call("GET", "/api/screens/settings", { cookie: sessionPair(up.setCookie) })).status, 200);
    const rows = (
      await c.query(
        "select m.team_id, m.role from member b join membership m on m.member_id = b.id where b.name = 'Noor Started'"
      )
    ).rows;
    assert.deepEqual(rows, [{ team_id: teamId, role: "member" }]);
  } finally {
    await c.end();
  }
});

test("on a started server the hosted edge's headers and the twin's header give no identity", async () => {
  /** @type {{ [name: string]: string }[]} */
  const doors = [
    { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-door" },
    { "x-app-test-person": "member-door-1" }
  ];
  for (const headers of doors)
    assert.equal((await call("GET", "/api/screens/settings", { headers })).status, 401, JSON.stringify(headers));
});
