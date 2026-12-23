/* Tests of who may reach the local sign-in (connectors/sign-in/local/): the base address, the name a request arrives
   under, requests from another site, the cookie's marks, the first account and the later sign-ups.
   Real Postgres: two scratch databases ms_scratch_signin_g<pid>_<hex>_e and _f, made from DATABASE_URL, given the
   app's database steps, dropped at the end. Requests go to a real Node server on 127.0.0.1 that mounts the
   connector's handler; node:http sends them, so the Host header is the one a test gives. Invented data only.
   Run: DATABASE_URL="postgres://<role>@127.0.0.1:<port>/<a database of yours>" node --test connectors/sign-in/local/guard.test.ts
   SIGN_IN_UNDER_TEST=<path of an index.mjs> runs them on another connector. */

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
const MIGRATE = path.resolve(HERE, "../../../server/app/migrations/run.ts");
const UNDER_TEST = process.env.SIGN_IN_UNDER_TEST
  ? path.resolve(process.env.SIGN_IN_UNDER_TEST)
  : path.join(HERE, "index.ts");
const PASSWORD = "Invented-pass-7310!";
/* The one sentence of every refused sign-up. Before: /ask your team lead for an invitation/
   ("the first account of this app is taken: ask your team lead for an invitation, or sign in if you have an account"). */
const INVITE = /This sign-up is not open\. Ask your team lead for an invitation code\./;

type Connector = {
  handler: http.RequestListener;
  close?: () => Promise<void>;
  signUp: (who: { email: string; password: string; name: string }) => Promise<SignUp>;
};
type Scratch = Awaited<ReturnType<typeof scratch>>;
type Reply = { status: number | undefined; body: Body; setCookie: string[] };
type SignUp = { ok: boolean; reason: string; role: string; administrator: boolean };
type Body = string | { message?: string } | null;

let create: (opts: object) => Promise<Connector>,
  adminUrl: string,
  server: http.Server,
  port: number,
  target: Connector | null = null;
const dbs: Record<string, Scratch> = {};
const made: Connector[] = [];

async function scratch(tag) {
  const name = `ms_scratch_signin_g${process.pid}_${randomBytes(3).toString("hex")}_${tag}`;
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const env: { [name: string]: string | undefined } = { ...process.env, DATABASE_URL: u.toString() };
  delete env.APP_MIGRATE_ALLOW_REMOTE;
  const m = spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" });
  assert.equal(m.status, 0, `the app's database steps: ${m.stderr}`);
  const client = new pg.Client({ connectionString: u.toString() });
  await client.connect();
  return { name, url: u.toString(), client };
}

/** A connector on a database, the server's handler pointed at it. */
async function connector(dbUrl, extraEnv = {}, opts = {}) {
  /* limits: false: these tests send many sign-ups from one address on purpose; the limits (on by default) have their own
     test (server/app/identity/tests/hardening.test.ts H4). Before the hardening there was no such option. */
  const x = await create({
    settings: null,
    env: { DATABASE_URL: dbUrl, PORT: String(port), ...extraEnv },
    limits: false,
    ...opts
  });
  made.push(x);
  target = x;
  return x;
}

/** One request with the headers given (Host included), body as JSON. */
function send(method, p, headers = {}, body) {
  const data = body === undefined ? null : JSON.stringify(body);
  const h = { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}`, ...headers };
  if (data) {
    h["content-type"] = "application/json";
    h["content-length"] = Buffer.byteLength(data);
  }
  return new Promise<Reply>((ok, no) => {
    const r = http.request({ host: "127.0.0.1", port, path: p, method, headers: h }, res => {
      let text = "";
      res.on("data", c => {
        text += c;
      });
      res.on("end", () => {
        let json: Body = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = text;
        }
        const sc = res.headers["set-cookie"] ?? [];
        ok({ status: res.statusCode, body: json, setCookie: Array.isArray(sc) ? sc : [sc] });
      });
    });
    r.on("error", no);
    if (data) r.write(data);
    r.end();
  });
}
const users = async d =>
  (await d.client.query('select email, role, administrator from "user" order by "createdAt"')).rows;
const emptyUsers = async d => {
  await d.client.query('delete from "user"');
};

describe("sign-in/local: who may reach it", () => {
  before(async () => {
    const url = process.env.DATABASE_URL;
    assert.ok(url, "DATABASE_URL is not set: these tests need the local Postgres");
    adminUrl = url;
    create = (await import(pathToFileURL(UNDER_TEST).href)).default;
    server = http.createServer((req, res) => {
      if (target && (req.url ?? "").startsWith("/api/auth/")) return target.handler(req, res);
      res.statusCode = 404;
      res.end();
    });
    await new Promise(ok => server.listen(0, "127.0.0.1", () => ok(undefined)));
    port = portOf(server);
    dbs.e = await scratch("e");
    dbs.f = await scratch("f");
  });

  after(async () => {
    if (server) await new Promise(ok => server.close(ok));
    for (const x of made) await x.close?.();
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    for (const d of Object.values(dbs)) {
      await d.client.end();
      await admin.query(`drop database if exists "${d.name}" with (force)`);
    }
    await admin.end();
  });

  it("a foreign Host with a matching Origin creates no account on an empty database, base address unset", async () => {
    await emptyUsers(dbs.e);
    await connector(dbs.e.url);
    const r = await send(
      "POST",
      "/api/auth/sign-up/email",
      { host: `rebind.example.com:${port}`, origin: `http://rebind.example.com:${port}` },
      { email: "rebind.stranger@example.com", password: PASSWORD, name: "Rebind Stranger" }
    );
    assert.deepEqual(await users(dbs.e), [], "the foreign name made an account");
    assert.equal(r.status, 403, `status ${r.status}`);
    assert.match(JSON.stringify(r.body), /BETTER_AUTH_URL/, "the refusal says what to set");
  });

  it("a foreign Host with a matching Origin creates no account on an empty database, base address set", async () => {
    await emptyUsers(dbs.e);
    await connector(dbs.e.url, { BETTER_AUTH_URL: `http://localhost:${port}` });
    const r = await send(
      "POST",
      "/api/auth/sign-up/email",
      { host: `rebind.example.com:${port}`, origin: `http://rebind.example.com:${port}` },
      { email: "rebind.stranger@example.com", password: PASSWORD, name: "Rebind Stranger" }
    );
    assert.deepEqual(await users(dbs.e), [], "the foreign name made an account");
    assert.equal(r.status, 403, `status ${r.status}`);
  });

  it("a request through a proxy that says https while the base address is http is refused by its name", async () => {
    await emptyUsers(dbs.e);
    await connector(dbs.e.url);
    const r = await send(
      "POST",
      "/api/auth/sign-up/email",
      {
        host: "moonshine.example.com",
        "x-forwarded-proto": "https",
        "x-forwarded-host": "moonshine.example.com",
        origin: "https://moonshine.example.com"
      },
      { email: "proxy.stranger@example.com", password: PASSWORD, name: "Proxy Stranger" }
    );
    assert.equal(r.status, 403, `status ${r.status}`);
    assert.deepEqual(await users(dbs.e), []);
  });

  it("the base address is never taken from a request: no start warning, and the connector says which address it accepts", async () => {
    const lines: string[] = [];
    const keep = [console.warn, console.log, console.error];
    console.warn = console.log = console.error = (...a) => lines.push(a.map(String).join(" "));
    let x;
    try {
      x = await connector(dbs.e.url);
      await x.connect.test({});
    } finally {
      [console.warn, console.log, console.error] = keep;
    }
    assert.ok(!lines.some(l => /Base URL is not set/.test(l)), `the library warned: ${lines.join(" | ")}`);
    assert.equal(typeof x.accepts, "function", "the connector says which address sign-in accepts");
    const words = await x.accepts();
    assert.match(words, new RegExp(`http://localhost:${port}`));
    assert.match(words, new RegExp(`http://127\\.0\\.0\\.1:${port}`));
  });

  it("requests from another site are refused: sign-in, sign-up and sign-out", async () => {
    await emptyUsers(dbs.e);
    await connector(dbs.e.url);
    const evil = { origin: "http://evil.example.com" };
    const up = await send("POST", "/api/auth/sign-up/email", evil, {
      email: "evil.signup@example.com",
      password: PASSWORD,
      name: "Evil Signup"
    });
    const inn = await send("POST", "/api/auth/sign-in/email", evil, {
      email: "evil.signup@example.com",
      password: PASSWORD
    });
    const out = await send("POST", "/api/auth/sign-out", { ...evil, cookie: "moonshine.session_token=x.y" }, {});
    assert.deepEqual([up.status, inn.status, out.status], [403, 403, 403]);
    assert.deepEqual(await users(dbs.e), []);
  });

  it("two first sign-ups at once give one administrator and a true reason to the other", async () => {
    for (let trial = 1; trial <= 5; trial++) {
      await emptyUsers(dbs.e);
      const x = await connector(dbs.e.url);
      const [a, b] = await Promise.all([
        x.signUp({ email: `race.one.${trial}@example.com`, password: PASSWORD, name: "Race One" }),
        x.signUp({ email: `race.two.${trial}@example.com`, password: PASSWORD, name: "Race Two" })
      ]);
      const rows = await users(dbs.e);
      assert.equal(rows.filter(r => r.administrator).length, 1, `trial ${trial}: administrators`);
      assert.equal(rows.length, 1, `trial ${trial}: the other became an account: ${JSON.stringify(rows)}`);
      const loser = a.ok ? b : a;
      assert.equal(loser.ok, false);
      assert.match(loser.reason, INVITE, `trial ${trial}: ${loser.reason}`);
      assert.doesNotMatch(loser.reason, /exists/, `trial ${trial}: ${loser.reason}`);
    }
  });

  /* Round 4: a sign-up that races the first one must not become an account without an invitation. A chance event
     (an outside reading saw it in about 1 race of 4): 40 races of two and 10 of five, each way. Time budget: the
     whole test under 120 s (measured below). Every race ends with exactly 1 account, and every refused sign-up of a
     race gets the same reason, never the library's bare "Failed to create user". */
  async function race(n, how, x, tag) {
    const asks = Array.from({ length: n }, (_, i) => ({
      email: `race.${tag}.${i}@example.com`,
      password: PASSWORD,
      name: `Race ${i}`
    }));
    if (how === "function") {
      const r = await Promise.all(asks.map(b => x.signUp(b)));
      return r.filter(a => !a.ok).map(a => a.reason);
    }
    const r = await Promise.all(asks.map(b => send("POST", "/api/auth/sign-up/email", {}, b)));
    return r
      .filter(a => a.status !== 200)
      .map(
        a =>
          `${a.status && a.status >= 400 && a.status < 500 ? "refused" : a.status}: ${(typeof a.body === "object" ? a.body?.message : undefined) ?? JSON.stringify(a.body)}`
      );
  }

  for (const [n, times] of [
    [2, 40],
    [5, 10]
  ]) {
    it(`races of ${n} first sign-ups, nobody invited: exactly 1 account each time, every refused one told the same reason (${times} over the mounted address, ${times} through the function)`, {
      timeout: 120_000
    }, async () => {
      const x = await connector(dbs.e.url);
      const t0 = Date.now();
      const bad: string[] = [];
      const reasons = { http: new Set(), function: new Set() };
      for (const how of ["http", "function"]) {
        for (let t = 1; t <= times; t++) {
          await emptyUsers(dbs.e);
          const refused = await race(n, how, x, `${n}${how[0]}${t}`);
          const rows = await users(dbs.e);
          if (rows.length !== 1 || rows.filter(r => r.administrator).length !== 1)
            bad.push(`${how} race ${t}: ${rows.length} accounts ${JSON.stringify(rows.map(r => r.role))}`);
          for (const s of refused) reasons[how].add(s);
        }
      }
      const ms = Date.now() - t0;
      assert.deepEqual(bad, [], `races with more than 1 account (${2 * times} races of ${n} in ${ms} ms)`);
      for (const how of ["http", "function"]) {
        assert.equal(
          reasons[how].size,
          1,
          `${how}: refused ones were told different things: ${[...reasons[how]].join(" | ")}`
        );
        const [only] = reasons[how];
        assert.match(only, INVITE);
        assert.doesNotMatch(only, /Failed to create user/i);
      }
      assert.ok(ms < 120_000, `time budget: ${ms} ms`);
    });
  }

  it("an invitation check that does not answer within 5 seconds counts as a refusal", { timeout: 30_000 }, async () => {
    await emptyUsers(dbs.e);
    const first = await connector(dbs.e.url);
    assert.equal(
      (await first.signUp({ email: "slow.first@example.com", password: PASSWORD, name: "Slow First" })).ok,
      true
    );
    const slow = await connector(dbs.e.url, {}, { mayJoin: () => new Promise(() => {}) });
    const t0 = Date.now();
    const r = await slow.signUp({ email: "slow.second@example.com", password: PASSWORD, name: "Slow Second" });
    const ms = Date.now() - t0;
    assert.equal(r.ok, false, "the sign-up was let in");
    assert.match(r.reason, INVITE);
    assert.ok(ms >= 4_500 && ms < 12_000, `answered after ${ms} ms`);
    const h0 = Date.now();
    const h = await send(
      "POST",
      "/api/auth/sign-up/email",
      {},
      { email: "slow.third@example.com", password: PASSWORD, name: "Slow Third" }
    );
    assert.equal(h.status, 403, `status ${h.status} after ${Date.now() - h0} ms`);
    assert.equal((await users(dbs.e)).length, 1);
  });

  it("the session cookie is HttpOnly and SameSite; with an https base address it is Secure", async () => {
    await connector(dbs.f.url);
    const first = await send(
      "POST",
      "/api/auth/sign-up/email",
      {},
      { email: "cookie.first@example.com", password: PASSWORD, name: "Cookie First" }
    );
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const plain = first.setCookie.find(s => /session_token=/.test(s));
    assert.ok(plain, "a session cookie");
    assert.match(plain, /; HttpOnly/i);
    assert.match(plain, /; SameSite=Lax/i);
    await connector(dbs.f.url, { BETTER_AUTH_URL: "https://moonshine.example.com" });
    const r = await send(
      "POST",
      "/api/auth/sign-in/email",
      { host: "moonshine.example.com", origin: "https://moonshine.example.com" },
      { email: "cookie.first@example.com", password: PASSWORD }
    );
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const secure = r.setCookie.find(s => /session_token=/.test(s));
    assert.ok(secure, "a session cookie");
    assert.match(secure, /^__Secure-moonshine\.session_token=/);
    assert.match(secure, /; Secure/i);
    assert.match(secure, /; HttpOnly/i);
    assert.match(secure, /; SameSite=Lax/i);
  });

  it("a later sign-up is closed without an invitation, through signUp and the mounted address, with one reason", async () => {
    assert.equal((await users(dbs.f)).length, 1, "the first account of this database exists");
    const closed = await connector(dbs.f.url);
    const fresh = await closed.signUp({ email: "not.invited@example.com", password: PASSWORD, name: "Not Invited" });
    const known = await closed.signUp({ email: "cookie.first@example.com", password: PASSWORD, name: "Cookie First" });
    assert.equal(fresh.ok, false, "a later sign-up with no invitation was let in");
    assert.match(fresh.reason, INVITE);
    assert.deepEqual(known, fresh, "the refusal tells whether the e-mail has an account");
    const h1 = await send(
      "POST",
      "/api/auth/sign-up/email",
      {},
      { email: "not.invited@example.com", password: PASSWORD, name: "Not Invited" }
    );
    const h2 = await send(
      "POST",
      "/api/auth/sign-up/email",
      {},
      { email: "cookie.first@example.com", password: PASSWORD, name: "Cookie First" }
    );
    assert.equal(h1.status, 403, `status ${h1.status}`);
    assert.deepEqual([h2.status, h2.body], [h1.status, h1.body]);
    assert.ok(typeof h1.body === "object");
    assert.match(h1.body?.message ?? "", INVITE); // before: JSON.stringify(h1.body) matched the old words
    const no = await connector(dbs.f.url, {}, { mayJoin: async () => false });
    assert.deepEqual(
      await no.signUp({ email: "not.invited@example.com", password: PASSWORD, name: "Not Invited" }),
      fresh
    );
    const asked: string[] = [];
    const yes = await connector(
      dbs.f.url,
      {},
      {
        mayJoin: async e => {
          asked.push(e);
          return e === "invited.one@example.com";
        }
      }
    );
    const ok = await yes.signUp({ email: "Invited.One@Example.com", password: PASSWORD, name: "Invited One" });
    assert.equal(ok.ok, true, ok.reason);
    assert.equal(ok.role, "recruiter");
    assert.equal(ok.administrator, false);
    // Round 4: asked by the early check and again where the role is decided; always the lower-cased e-mail.
    assert.ok(asked.length >= 1, "mayJoin was asked");
    assert.deepEqual([...new Set(asked)], ["invited.one@example.com"], "mayJoin is given the lower-cased e-mail");
    assert.deepEqual(
      (await users(dbs.f)).map(u => u.email),
      ["cookie.first@example.com", "invited.one@example.com"]
    );
  });
});
