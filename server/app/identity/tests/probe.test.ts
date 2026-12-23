/* The hosted probe door (APP_TWIN off): x-vibe-auth-via app-token + x-app-probe-secret equal to
   APP_PROBE_SECRET + x-app-probe-person naming a SAMPLE member row not bound to a real Nexus person.
   Real router, real HTTP, real query on copies of member / membership / team in a scratch schema.
   The secret below is an invented test value; the setting is set and removed per test. */

import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { scratchDatabase, serve, call, edge, ROUTES_IDENTITY, FIXTURES } from "./_harness.ts";

const PROBE = "/api/screens/zz-identity-probe";
const MEMBER_ACTION = "/api/actions/zz-member-probe";
const STREAM_PERSON = "/api/zz-identity/stream-person";
const SECRET = "zz-invented-probe-secret-7Qx";
const SETTING = "APP_PROBE_SECRET";

let s;
let app;

const door = (person, secret = SECRET) => ({
  ...edge("", "app-token"),
  "x-app-probe-secret": secret,
  "x-app-probe-person": person
});

before(async () => {
  s = await scratchDatabase("probe");
  await s.team("team-zz-harbour", "Team Zz Harbour");
  await s.member("member-zz-sample", "sample-seat-1", "Mira Sampleton");
  await s.membership("mem-zz-sample", "member-zz-sample", "team-zz-harbour", "member", "2026-01-05");
  await s.member("member-zz-real", "nx-user-real", "Ivo Realhaven");
  await s.db.query("update member set sample = false where id = 'member-zz-real'");
  await s.member("member-zz-bound", "user_2abcInvented", "Bo Boundley"); // sample row bound to a Nexus person
  await s.member("member-zz-session", "nx-user-session", "Sela Sessionby");
  app = await serve({ db: s.db, twin: false, roots: [ROUTES_IDENTITY, path.join(FIXTURES, "probe")] });
});

afterEach(() => {
  delete process.env[SETTING];
});

after(async () => {
  await app?.close();
  await s?.drop();
});

test("T1 all three headers right: the read answers as the sample person (screen, action, stream)", async () => {
  process.env[SETTING] = SECRET;
  const r = await call(app.base, "GET", PROBE, { headers: door("member-zz-sample") });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.member.id, "member-zz-sample");
  assert.equal(r.body.team.id, "team-zz-harbour");
  assert.equal(r.body.access, "member");
  assert.equal(r.headers.get("x-app-sql"), "1");
  assert.equal((await call(app.base, "POST", MEMBER_ACTION, { headers: door("member-zz-sample") })).status, 200);
  assert.deepEqual((await call(app.base, "GET", STREAM_PERSON, { headers: door("member-zz-sample") })).body, {
    personId: "member-zz-sample"
  });
});

const assert401 = (r, name) => {
  assert.equal(r.status, 401, `${name}: ${JSON.stringify(r.body)}`);
  assert.equal(r.body.error.code, "unauthenticated", name);
};

test("T2 setting unset or blank: 401 as today", async () => {
  assert401(await call(app.base, "GET", PROBE, { headers: door("member-zz-sample") }), "unset");
  process.env[SETTING] = "   ";
  assert401(await call(app.base, "GET", PROBE, { headers: door("member-zz-sample", "   ") }), "blank");
  process.env[SETTING] = "";
  assert401(await call(app.base, "GET", PROBE, { headers: door("member-zz-sample", "") }), "empty");
});

test("T3 wrong or missing secret: 401", async () => {
  process.env[SETTING] = SECRET;
  assert401(await call(app.base, "GET", PROBE, { headers: door("member-zz-sample", `${SECRET}x`) }), "wrong");
  const { "x-app-probe-secret": _drop, ...noSecret } = door("member-zz-sample");
  assert401(await call(app.base, "GET", PROBE, { headers: noSecret }), "missing");
  assert.equal(
    (await call(app.base, "GET", STREAM_PERSON, { headers: door("member-zz-sample", "nope") })).body.personId,
    null
  );
});

test("T4 a member row with sample = false: 401", async () => {
  process.env[SETTING] = SECRET;
  assert401(await call(app.base, "GET", PROBE, { headers: door("member-zz-real") }), "not sample");
  assert401(await call(app.base, "GET", PROBE, { headers: door("member-zz-nobody") }), "no row");
});

test("T5 a sample row whose identity starts with user_: 401", async () => {
  process.env[SETTING] = SECRET;
  assert401(await call(app.base, "GET", PROBE, { headers: door("member-zz-bound") }), "bound to a person");
  assert.equal((await call(app.base, "GET", STREAM_PERSON, { headers: door("member-zz-bound") })).body.personId, null);
});

test("T6 via session with the probe headers: the session's own person, probe headers ignored", async () => {
  process.env[SETTING] = SECRET;
  const h = {
    ...edge("nx-user-session", "session"),
    "x-app-probe-secret": SECRET,
    "x-app-probe-person": "member-zz-sample"
  };
  const r = await call(app.base, "GET", PROBE, { headers: h });
  assert.equal(r.status, 200);
  assert.equal(r.body.member.id, "member-zz-session");
  const pub = { ...edge("", "public"), "x-app-probe-secret": SECRET, "x-app-probe-person": "member-zz-sample" };
  assert401(await call(app.base, "GET", PROBE, { headers: pub }), "public");
});

test("T7 no secret value and no person header value appears in the log", async () => {
  process.env[SETTING] = SECRET;
  const lines: string[] = [];
  const orig = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(orig))
    console[k] = (...a) => {
      lines.push(a.map(String).join(" "));
    };
  try {
    await call(app.base, "GET", PROBE, { headers: door("member-zz-sample") });
    await call(app.base, "GET", PROBE, { headers: door("member-zz-sample", "zz-wrong-guess-9") });
    await call(app.base, "GET", PROBE, { headers: door("member-zz-real") });
    await call(app.base, "GET", PROBE, { headers: door("member-zz-bound") });
    await call(app.base, "GET", PROBE, { headers: door("member-zz-nobody") });
    await call(app.base, "GET", PROBE, { headers: door("bad person!") });
    delete process.env[SETTING];
    await call(app.base, "GET", PROBE, { headers: door("member-zz-sample") });
  } finally {
    Object.assign(console, orig);
  }
  const log = lines.join("\n");
  assert.match(log, /probe door refused: x-app-probe-secret is missing or wrong/, "the failed condition is named");
  assert.match(log, /probe door refused: the member row is not a sample row/);
  assert.match(log, /probe door refused: the member row is bound to a real Nexus person/);
  assert.match(log, /probe door refused: APP_PROBE_SECRET is not set/);
  for (const v of [
    SECRET,
    "zz-wrong-guess-9",
    "member-zz-sample",
    "member-zz-real",
    "member-zz-bound",
    "member-zz-nobody",
    "bad person!",
    "user_2abcInvented"
  ]) {
    assert.ok(!log.includes(v), `the log carries the value ${JSON.stringify(v)}:\n${log}`);
  }
});
