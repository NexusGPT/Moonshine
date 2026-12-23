/* The invitation code on the real start (node server/server.ts, the shipped settings, MOONSHINE_TEST_HOOKS=1 so the test
   opening's journal records every connector call): the code add-member shows once is in no line the server writes and in
   no entry of the journal (the sign-in kind keeps the count of its arguments, never their values). A free port of its own;
   a scratch database ms_scratch_hard_s<pid>_<hex> made from DATABASE_URL (the start applies its steps), dropped at the end.
   Invented names, e-mails at example.com. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, stopServer } from "./start-server.ts";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { portOf } from "../../../port-of.ts";
const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.ts");
const PASSWORD = "Invented-pass-5520!";
type Started = Awaited<ReturnType<typeof startServer>>;
let name, child, base, srv;
const out = () => srv.output();
const cleanEnv = extra => {
  const env = { ...process.env, MOONSHINE_TEST_HOOKS: "1", ...extra };
  for (const k of [
    "APP_TWIN",
    "MOONSHINE_LISTEN",
    "MOONSHINE_SETTINGS",
    "NODE_ENV",
    "BETTER_AUTH_URL",
    "CRM_MODE",
    "PORT"
  ])
    if (!(k in extra)) delete env[k];
  return env;
};
async function call(
  method: string,
  p: string,
  { cookie, body }: { cookie?: string | null; body?: unknown; headers?: { [name: string]: string } } = {}
) {
  const h: { [name: string]: string } = { origin: base };
  if (cookie) h.cookie = cookie;
  if (body) h["content-type"] = "application/json";
  const r = await fetch(base + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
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

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  name = `ms_scratch_hard_s${process.pid}_${randomBytes(3).toString("hex")}`;
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const u = new URL(String(process.env.DATABASE_URL));
  u.pathname = `/${name}`;
  srv = await startServer({ serverFile: SERVER, root: ROOT, env: cleanEnv({ DATABASE_URL: u.toString() }) });
  child = srv.child;
  base = srv.base;
});

after(async () => {
  if (child) await stopServer(child);
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
});

test("on the real start the invitation code is in the one answer only: in no line of the server's output and no entry of the test opening's journal", async () => {
  const up = await call("POST", "/api/auth/sign-up/email", {
    body: { email: "lena.start@example.com", password: PASSWORD, name: "Lena Start" }
  });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  const lead = sessionPair(up.setCookie);
  const team = await call("POST", "/api/welcome/first-team", {
    cookie: lead,
    body: { teamName: "Invented Start Team" }
  });
  assert.equal(team.status, 200, JSON.stringify(team.body));
  const inv = await call("POST", "/api/actions/add-member", {
    cookie: lead,
    body: { name: "Jo Started", email: "jo.started@example.com", teamId: team.body.teamId, industries: [] }
  });
  assert.equal(inv.status, 200, JSON.stringify(inv.body));
  const code = inv.body.once?.code;
  assert.match(String(code), /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/, "the code shown once");
  const wrong = await call("POST", "/api/auth/sign-up/email", {
    body: { email: "jo.started@example.com", password: PASSWORD, name: "Jo Started", code: "AAAA-AAAA-AAAA" }
  });
  assert.equal(wrong.status, 403);
  const ok = await call("POST", "/api/auth/sign-up/email", {
    body: { email: "jo.started@example.com", password: PASSWORD, name: "Jo Started", code }
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const journal = await call("GET", "/api/test-hooks/journal?since=0");
  assert.equal(journal.status, 200, JSON.stringify(journal.body).slice(0, 200));
  const text = JSON.stringify(journal.body);
  const forms = [code, code.replace(/-/g, ""), code.toLowerCase()];
  const signIn = journal.body.calls.filter(c => c.kind === "sign-in");
  assert.ok(journal.body.calls.length > 0, "the journal recorded calls");
  assert.ok(
    signIn.every(c => c.args === undefined && typeof c.argCount === "number"),
    JSON.stringify(signIn).slice(0, 300)
  );
  assert.equal(
    forms.some(f => text.includes(f)),
    false,
    "the code in the journal"
  );
  await new Promise(r => setTimeout(r, 300));
  assert.equal(
    forms.some(f => out().includes(f)),
    false,
    "the code in a line the server wrote"
  );
  /* the started server's database: every row of every table, as text */
  const u = new URL(String(process.env.DATABASE_URL));
  u.pathname = `/${name}`;
  const c = new pg.Client({ connectionString: u.toString() });
  await c.connect();
  try {
    const tables = (
      await c.query(
        "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'"
      )
    ).rows.map(t => t.table_name);
    const hits: string[] = [];
    for (const t of tables) {
      const n = (
        await c.query(`select count(*)::int as n from "${t}" x where x::text ilike any ($1)`, [
          forms.map(f => `%${f}%`)
        ])
      ).rows[0].n;
      if (n) hits.push(`${t} ${n}`);
    }
    assert.ok(tables.length > 40, `${tables.length} tables`);
    assert.deepEqual(hits, [], "a stored row holding the code");
  } finally {
    await c.end();
  }
});

test("the password minimum is 10, enforced by the server at the first account, an invited sign-up and a password change, in one plain sentence", async () => {
  const SHORT = "Abcdef12!"; /* 9 characters */
  const TEN = "Abcdef123!"; /* 10 characters */
  const SAYS = "The password must have at least 10 characters.";
  const said = r => [r.status, r.body?.message];
  /* the first account of an empty installation (a second real start, on its own scratch database) */
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  const name2 = `${name}_p`;
  await admin.query(`create database "${name2}"`);
  await admin.end();
  const u = new URL(String(process.env.DATABASE_URL));
  u.pathname = `/${name2}`;
  let c2: Started["child"] | null = null,
    base2 = "";
  const post2 = async (p, body, cookie?) => {
    const r = await fetch(base2 + p, {
      method: "POST",
      headers: { origin: base2, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body)
    });
    const text = await r.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: r.status, body: json, setCookie: r.headers.getSetCookie() };
  };
  try {
    const s2 = await startServer({ serverFile: SERVER, root: ROOT, env: cleanEnv({ DATABASE_URL: u.toString() }) });
    c2 = s2.child;
    base2 = s2.base;
    const first9 = await post2("/api/auth/sign-up/email", {
      email: "pat.first@example.com",
      password: SHORT,
      name: "Pat First"
    });
    assert.deepEqual(said(first9), [400, SAYS], `first account, 9 characters: ${JSON.stringify(first9.body)}`);
    const first10 = await post2("/api/auth/sign-up/email", {
      email: "pat.first@example.com",
      password: TEN,
      name: "Pat First"
    });
    assert.equal(first10.status, 200, JSON.stringify(first10.body));
    const pat = sessionPair(first10.setCookie);
    /* an invited sign-up: 9 refused (the code is not used up), then 10 with the same code */
    const team = await post2("/api/welcome/first-team", { teamName: "Invented Password Team" }, pat);
    assert.equal(team.status, 200, JSON.stringify(team.body));
    const inv = await post2(
      "/api/actions/add-member",
      { name: "Ivo Ten", email: "ivo.ten@example.com", teamId: team.body.teamId, industries: [] },
      pat
    );
    assert.equal(inv.status, 200, JSON.stringify(inv.body));
    const code = inv.body.once?.code;
    const invited9 = await post2("/api/auth/sign-up/email", {
      email: "ivo.ten@example.com",
      password: SHORT,
      name: "Ivo Ten",
      code
    });
    assert.deepEqual(said(invited9), [400, SAYS], `invited, 9 characters: ${JSON.stringify(invited9.body)}`);
    const invited10 = await post2("/api/auth/sign-up/email", {
      email: "ivo.ten@example.com",
      password: TEN,
      name: "Ivo Ten",
      code
    });
    assert.equal(invited10.status, 200, JSON.stringify(invited10.body));
    /* a later password change */
    const change9 = await post2("/api/auth/change-password", { currentPassword: TEN, newPassword: SHORT }, pat);
    assert.deepEqual(said(change9), [400, SAYS], `change, 9 characters: ${JSON.stringify(change9.body)}`);
    const change10 = await post2("/api/auth/change-password", { currentPassword: TEN, newPassword: "Bcdefg234!" }, pat);
    assert.equal(change10.status, 200, JSON.stringify(change10.body));
    for (const r of [first9, invited9, change9])
      assert.equal(
        /too short|Password too/i.test(JSON.stringify(r.body)),
        false,
        "the library's own words reached the caller"
      );
  } finally {
    if (c2) await stopServer(c2);
    const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await a.connect();
    await a.query(`drop database if exists "${name2}" with (force)`);
    await a.end();
  }
});

test("H1 on the real start: the first start of an EMPTY database with MOONSHINE_LISTEN=all prints the setup code, and the first account is made with it", async () => {
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  const name3 = `${name}_w`;
  await admin.query(`create database "${name3}"`);
  await admin.end();
  const u = new URL(String(process.env.DATABASE_URL));
  u.pathname = `/${name3}`;
  let s3: Started | null = null;
  try {
    const CODE_LINE = /\[sign-in\] SETUP CODE of the first account[^:]*: ([A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4})/;
    s3 = await startServer({
      serverFile: SERVER,
      root: ROOT,
      env: cleanEnv({ DATABASE_URL: u.toString(), MOONSHINE_LISTEN: "all" })
    });
    for (let i = 0; i < 50 && !CODE_LINE.test(s3.output()); i++) await new Promise(r => setTimeout(r, 100));
    const text = s3.output();
    assert.match(text, CODE_LINE, `no setup code on the first start: ${text.slice(-1500)}`);
    assert.match(text, /database steps: 8 of 8 applied \(8 new\)/, "an empty database: the start applied every step");
    assert.equal(/setup code was not made/.test(text), false, text.slice(-1500));
    const found = text.match(CODE_LINE);
    assert.ok(found);
    const code = found[1];
    assert.equal((text.match(/SETUP CODE/g) ?? []).length, 1, "printed once");
    const { base: base3 } = s3;
    const post = async body => {
      const r = await fetch(`${base3}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { origin: base3, "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      return { status: r.status, body: await r.json().catch(() => null) };
    };
    const none = await post({ email: "wren.first@example.com", password: PASSWORD, name: "Wren First" });
    assert.equal(none.status, 403, JSON.stringify(none.body));
    const first = await post({ email: "wren.first@example.com", password: PASSWORD, name: "Wren First", code });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.user.administrator, true);
  } finally {
    if (s3) await stopServer(s3.child);
    const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await a.connect();
    await a.query(`drop database if exists "${name3}" with (force)`);
    await a.end();
  }
});

test("round 3: a port another process holds does not fail a start of these tests: the start goes again on a new free port", async () => {
  const net = await import("node:net");
  const held = net.createServer();
  await new Promise(ok => held.listen(0, "127.0.0.1", () => ok(undefined)));
  const taken = portOf(held);
  const { freePort } = await import("./start-server.ts");
  const u = new URL(String(process.env.DATABASE_URL));
  u.pathname = `/${name}`;
  let s: Started | null = null;
  try {
    s = await startServer({
      serverFile: SERVER,
      root: ROOT,
      env: cleanEnv({ DATABASE_URL: u.toString() }),
      pickPort: i => (i === 0 ? taken : freePort())
    });
    assert.equal(s.tries, 2, "the first port was held by another process; the second start listened");
    assert.notEqual(s.port, taken);
    assert.equal((await fetch(`${s.base}/api/health`)).status, 200);
  } finally {
    if (s) await stopServer(s.child);
    await new Promise(ok => held.close(() => ok(undefined)));
  }
});

test("round 3: the root address opens the app: GET / sends to the app's first page, and that page is the app's own (no placeholder)", async () => {
  const root = await fetch(`${base}/`, { redirect: "manual" });
  const html = await root.text();
  assert.equal(root.status, 200, html.slice(0, 300));
  assert.equal(/UI bundle not built/.test(html), false, "the placeholder page at the root");
  assert.match(html, /location\.replace\("\/app\/ui\/index\.html"\)/, html.slice(0, 300));
  const first = await fetch(`${base}/app/ui/index.html`);
  const page = await first.text();
  assert.equal(first.status, 200);
  assert.match(String(first.headers.get("content-type")), /text\/html/);
  assert.equal(/UI bundle not built/.test(page), false, "the placeholder page instead of the app");
  /* the app's first page loads its modules through main.js, versioned, after the import map that versions each module */
  assert.match(
    page,
    /<script type="module" src="main\.js(\?v=[0-9a-f]+)?"><\/script>/,
    "the app's own first page (public/app/ui/index.html)"
  );
  // the addresses are versioned only when the server serves a built dist/; the import map comes with them
  if (/main\.js\?v=/.test(page))
    assert.match(
      page,
      /<script type="importmap">\{"imports":\{"\/app\/[^"]+\.js":"\/app\/[^"]+\.js\?v=[0-9a-f]{10}"/,
      "the page's import map versions its modules"
    );
});
