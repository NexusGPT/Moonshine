/* Tests of the local sign-in (connectors/sign-in/local/), on a real Postgres scratch database that this file makes
   from DATABASE_URL (only the server is used: a database ms_scratch_signin_t<pid>_<hex> is made, given the app's
   database steps, and dropped at the end). Every name, e-mail and password here is invented (example.com).
   Run: DATABASE_URL="postgres://<role>@127.0.0.1:<port>/<a database of yours>" node --test connectors/sign-in/local/local.test.ts
   SIGN_IN_UNDER_TEST=<path of an index.mjs> runs the same tests on another connector (a planted one, to see each
   test fail on the breach its name states). With no DATABASE_URL the tests fail on purpose. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { portOf } from "../../../server/port-of.ts";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const MIGRATE = path.join(ROOT, "server/app/migrations/run.ts");
const UNDER_TEST = process.env.SIGN_IN_UNDER_TEST
  ? path.resolve(process.env.SIGN_IN_UNDER_TEST)
  : path.join(HERE, "index.ts");
const SECRET_KEY = "@server/sign-in-secret";
const PASSWORD = "Invented-pass-4821!";

let create, adminUrl, scratchName, scratchUrl, db, c, server, base, port;
type Body = string | { user?: { email?: string } } | null;
const userOf = (r: { body: Body }) => (typeof r.body === "object" ? r.body?.user : undefined);
const answers: unknown[] = [];
const keep = x => {
  answers.push(x);
  return x;
};

async function http1(method: string, p: string, { body, cookie }: { body?: unknown; cookie?: string } = {}) {
  const headers: { [name: string]: string } = { origin: base };
  if (body) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const r = await fetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json: Body = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, body: json, setCookie: r.headers.getSetCookie() };
}
/** The "name=value" pair of the session cookie the handler set, as a browser would send it back. */
const cookiePair = (setCookie, name) => setCookie.map(s => s.split(";")[0]).find(p => p.startsWith(name + "=")) ?? null;

describe("sign-in/local on a real Postgres scratch database", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl, "DATABASE_URL is not set: these tests need the local Postgres");
    scratchName = `ms_scratch_signin_t${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(adminUrl);
    u.pathname = `/${scratchName}`;
    scratchUrl = u.toString();
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratchName}"`);
    await admin.end();
    const env: { [name: string]: string | undefined } = { ...process.env, DATABASE_URL: scratchUrl };
    delete env.APP_MIGRATE_ALLOW_REMOTE;
    const m = spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" });
    assert.equal(m.status, 0, `the app's database steps: ${m.stderr}`);
    db = new pg.Client({ connectionString: scratchUrl });
    await db.connect();
    create = (await import(pathToFileURL(UNDER_TEST).href)).default;
    server = http.createServer((req, res) => {
      if (c && (req.url ?? "").startsWith("/api/auth/")) return c.handler(req, res);
      res.statusCode = 404;
      res.end();
    });
    await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
    port = String(portOf(server));
    base = `http://127.0.0.1:${port}`;
    // Every later sign-up of these tests is invited (guard.test.ts tests the closed door).
    c = await create({ settings: null, env: { DATABASE_URL: scratchUrl, PORT: port }, mayJoin: async () => true });
  });

  after(async () => {
    if (server) await new Promise(ok => server.close(ok));
    if (c?.close) await c.close();
    if (db) await db.end();
    if (!scratchName) return;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratchName}" with (force)`);
    await admin.end();
  });

  it("the first account is the administrator and a team lead; the second is a recruiter", async () => {
    const first = keep(await c.signUp({ email: "lena.first@example.com", password: PASSWORD, name: "Lena First" }));
    assert.equal(first.ok, true, first.reason);
    assert.equal(first.role, "lead");
    assert.equal(first.administrator, true);
    const second = keep(await c.signUp({ email: "tom.second@example.com", password: PASSWORD, name: "Tom Second" }));
    assert.equal(second.ok, true, second.reason);
    assert.equal(second.role, "recruiter");
    assert.equal(second.administrator, false);
    const rows = (await db.query('select email, role, administrator from "user" order by "createdAt"')).rows;
    assert.deepEqual(rows, [
      { email: "lena.first@example.com", role: "lead", administrator: true },
      { email: "tom.second@example.com", role: "recruiter", administrator: false }
    ]);
    assert.deepEqual(keep(await c.accountOf({ session: first.session })), {
      ...first.person,
      role: "lead",
      administrator: true
    });
  });

  it("a sign-up that names a role or the administrator flag gets neither (the role is set on the server)", async () => {
    const r = keep(
      await http1("POST", "/api/auth/sign-up/email", {
        body: { email: "ana.asks@example.com", password: PASSWORD, name: "Ana Asks", role: "lead", administrator: true }
      })
    );
    assert.ok(r.status === 200 || r.status === 400, `status ${r.status}`);
    const row = (await db.query('select role, administrator from "user" where email = $1', ["ana.asks@example.com"]))
      .rows[0];
    if (r.status === 200) assert.deepEqual(row, { role: "recruiter", administrator: false });
    else assert.equal(row, undefined);
    const admins = (await db.query('select count(*)::int as n from "user" where administrator or role = $1', ["lead"]))
      .rows[0].n;
    assert.equal(admins, 1, "one administrator and team lead: the first account");
  });

  it("a stored account row holds no readable password", async () => {
    const r = keep(await c.signUp({ email: "noor.stored@example.com", password: PASSWORD, name: "Noor Stored" }));
    assert.equal(r.ok, true, r.reason);
    for (const t of ["user", "account", "session", "verification", "app_state"]) {
      const all = JSON.stringify((await db.query(`select * from "${t}"`)).rows);
      assert.ok(!all.includes(PASSWORD), `table ${t} holds the password as typed`);
    }
    const acc = (
      await db.query('select a.password from account a join "user" u on u.id = a."userId" where u.email = $1', [
        "noor.stored@example.com"
      ])
    ).rows[0];
    assert.ok(acc?.password && acc.password.length >= 40, "the account keeps a hash of the password");
  });

  it("a wrong e-mail and a wrong password get the same answer", async () => {
    const noOne = keep(await c.signIn({ email: "nobody.here@example.com", password: PASSWORD }));
    const wrongPass = keep(await c.signIn({ email: "noor.stored@example.com", password: "Invented-wrong-0000" }));
    assert.equal(noOne.ok, false);
    assert.deepEqual(noOne, wrongPass);
    const h1 = keep(
      await http1("POST", "/api/auth/sign-in/email", { body: { email: "nobody.here@example.com", password: PASSWORD } })
    );
    const h2 = keep(
      await http1("POST", "/api/auth/sign-in/email", {
        body: { email: "noor.stored@example.com", password: "Invented-wrong-0000" }
      })
    );
    assert.equal(h1.status, h2.status);
    assert.ok(h1.status >= 400, `status ${h1.status}`);
    assert.deepEqual(h1.body, h2.body);
  });

  it("a changed session cookie signs nobody in", async () => {
    const s = keep(await c.signIn({ email: "noor.stored@example.com", password: PASSWORD }));
    assert.equal(s.ok, true, s.reason);
    assert.equal((await c.personOf({ session: s.session }))?.email, "noor.stored@example.com");
    const v = s.session;
    const flip = (str, i) => str.slice(0, i) + (str[i] === "A" ? "B" : "A") + str.slice(i + 1);
    const dot = v.indexOf(".");
    const changed = [
      flip(v, v.length - 1),
      flip(v, 0),
      v + "x",
      dot > 0 ? v.slice(0, dot) : v.slice(0, -1),
      dot > 0 ? v.slice(0, dot) + "." : "x" + v
    ];
    for (const bad of changed)
      assert.equal(
        keep(await c.personOf({ session: bad })),
        null,
        `a changed cookie signed someone in: ${bad === v ? "same" : "changed"}`
      );
    const name = await c.sessionCookie();
    const good = keep(await http1("GET", "/api/auth/get-session", { cookie: `${name}=${encodeURIComponent(v)}` }));
    assert.equal(userOf(good)?.email, "noor.stored@example.com");
    const bad = keep(
      await http1("GET", "/api/auth/get-session", { cookie: `${name}=${encodeURIComponent(flip(v, v.length - 1))}` })
    );
    assert.equal(userOf(bad) ?? null, null);
  });

  it("two sign-ups with one e-mail in different letter case are one account", async () => {
    const a = keep(await c.signUp({ email: "Mara.Case@Example.com", password: PASSWORD, name: "Mara Case" }));
    assert.equal(a.ok, true, a.reason);
    const b = keep(await c.signUp({ email: "mara.case@example.com", password: PASSWORD, name: "Mara Case" }));
    assert.equal(b.ok, false);
    const n = (
      await db.query('select count(*)::int as n from "user" where lower(email) = $1', ["mara.case@example.com"])
    ).rows[0].n;
    assert.equal(n, 1);
    const s = keep(await c.signIn({ email: "MARA.CASE@EXAMPLE.COM", password: PASSWORD }));
    assert.equal(s.ok, true, s.reason);
    assert.equal(s.person.id, a.person.id);
  });

  it("a sign-out ends the session", async () => {
    const s = keep(await c.signIn({ email: "noor.stored@example.com", password: PASSWORD }));
    assert.equal(s.ok, true, s.reason);
    assert.ok(await c.personOf({ session: s.session }));
    assert.deepEqual(keep(await c.signOut({ session: s.session })), { ok: true });
    assert.equal(await c.personOf({ session: s.session }), null);
    const name = await c.sessionCookie();
    const h = keep(
      await http1("POST", "/api/auth/sign-in/email", { body: { email: "noor.stored@example.com", password: PASSWORD } })
    );
    const pair = cookiePair(h.setCookie, name);
    assert.ok(pair, `the handler set the cookie ${name}`);
    assert.equal(
      userOf(await http1("GET", "/api/auth/get-session", { cookie: pair }))?.email,
      "noor.stored@example.com"
    );
    const out = keep(await http1("POST", "/api/auth/sign-out", { cookie: pair, body: {} }));
    assert.equal(out.status, 200);
    assert.equal(userOf(await http1("GET", "/api/auth/get-session", { cookie: pair })) ?? null, null);
  });

  it("no mail check: an account signs in right after its sign-up, and no mail step waits", async () => {
    const a = keep(await c.signUp({ email: "ivo.nomail@example.com", password: PASSWORD, name: "Ivo Nomail" }));
    assert.equal(a.ok, true, a.reason);
    const s = keep(await c.signIn({ email: "ivo.nomail@example.com", password: PASSWORD }));
    assert.equal(s.ok, true, s.reason);
    assert.equal((await db.query("select count(*)::int as n from verification")).rows[0].n, 0);
  });

  it("the signing secret is made on first start, kept server-side, never answered; BETTER_AUTH_SECRET wins", async () => {
    const row = (await db.query("select value from app_state where key = $1", [SECRET_KEY])).rows[0];
    assert.ok(
      typeof row?.value?.secret === "string" && row.value.secret.length >= 32,
      "a kept secret of 32 characters or more"
    );
    assert.ok(!JSON.stringify(answers).includes(row.value.secret), "an answer holds the secret");
    const s = await c.signIn({ email: "noor.stored@example.com", password: PASSWORD });
    const again = await create({ settings: null, env: { DATABASE_URL: scratchUrl, PORT: port } });
    try {
      assert.equal(
        (await again.personOf({ session: s.session }))?.email,
        "noor.stored@example.com",
        "a restart keeps the secret"
      );
    } finally {
      await again.close?.();
    }
    const other = await create({
      settings: null,
      env: { DATABASE_URL: scratchUrl, PORT: port, BETTER_AUTH_SECRET: "invented-test-secret-" + "q".repeat(30) }
    });
    try {
      assert.equal(await other.personOf({ session: s.session }), null, "BETTER_AUTH_SECRET is not the secret in use");
    } finally {
      await other.close?.();
    }
    const short = await create({
      settings: null,
      env: { DATABASE_URL: scratchUrl, PORT: port, BETTER_AUTH_SECRET: "short-invented" }
    });
    try {
      const t = await short.connect.test({});
      assert.equal(t.state, "failed");
      assert.match(t.reason, /BETTER_AUTH_SECRET/);
      assert.ok(!t.reason.includes("short-invented"), "the reason holds the secret");
    } finally {
      await short.close?.();
    }
  });

  it("the server log does not tell an unknown e-mail from a wrong password", async () => {
    const lines: string[] = [];
    const keepWarn = console.warn,
      keepLog = console.log,
      keepError = console.error;
    const grab = (...a) => lines.push(a.map(String).join(" "));
    console.warn = grab;
    console.log = grab;
    console.error = grab;
    let unknown, wrong;
    try {
      lines.length = 0;
      await c.signIn({ email: "nobody.logged@example.com", password: PASSWORD });
      unknown = lines.splice(0);
      await c.signIn({ email: "noor.stored@example.com", password: "Invented-wrong-1111" });
      wrong = lines.splice(0);
    } finally {
      console.warn = keepWarn;
      console.log = keepLog;
      console.error = keepError;
    }
    const bare = ls => ls.map(l => l.replace(/\x1b\[[0-9;]*m/g, "").replace(/^\S*\d{4}-\d{2}-\d{2}T\S+\s*/, ""));
    assert.deepEqual(bare(unknown), bare(wrong), "the log lines differ");
    for (const l of [...unknown, ...wrong])
      assert.ok(!/user not found|invalid password|password not found/i.test(l), `the log tells them apart: ${l}`);
  });

  it("usage reporting to the library's makers is off unless BETTER_AUTH_TELEMETRY turns it on", async () => {
    // Asked of the connector under test (its library options as started), never of a file beside this test.
    for (const [value, want] of [
      [undefined, false],
      ["0", false],
      ["1", true]
    ]) {
      const x = await create({
        settings: null,
        env: { DATABASE_URL: scratchUrl, PORT: port, ...(value === undefined ? {} : { BETTER_AUTH_TELEMETRY: value }) }
      });
      try {
        assert.equal(typeof x.usageReporting, "function", "the connector says whether usage reporting is on");
        assert.equal(await x.usageReporting(), want, `BETTER_AUTH_TELEMETRY=${value}`);
      } finally {
        await x.close?.();
      }
    }
  });

  it("with no database the connector loads and answers a reason, never a throw", async () => {
    const none = await create({ settings: null, env: {} });
    try {
      const t = await none.connect.test({});
      assert.equal(t.state, "failed");
      assert.match(t.reason, /DATABASE_URL/);
      assert.deepEqual(Object.keys(await none.signIn({ email: "lena.first@example.com", password: PASSWORD })).sort(), [
        "ok",
        "reason"
      ]);
      assert.equal(await none.personOf({ session: "no-such-session-0000" }), null);
    } finally {
      await none.close?.();
    }
  });
});
