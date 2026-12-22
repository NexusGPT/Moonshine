/* The hosted path (APP_TWIN off): the caller comes from the three edge headers only.
   Real router, real HTTP, real query against copies of member / membership / team in a scratch
   schema of the test database. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { scratchDatabase, serve, call, edge, today, daysFromToday, ROUTES_IDENTITY, FIXTURES } from "./_harness.mjs";

const PROBE = "/api/screens/zz-identity-probe";
const PARTNER_ACTION = "/api/actions/zz-partner-probe";
const MEMBER_ACTION = "/api/actions/zz-member-probe";
const STREAM_PERSON = "/api/zz-identity/stream-person";

let s;
let app;

before(async () => {
  s = await scratchDatabase("edge");
  await s.team("team-zz-harbour", "Team Zz Harbour", "member-zz-pia");
  await s.member("member-zz-ada", "nx-user-ada", "Ada Quillfeather");
  await s.membership("mem-zz-ada", "member-zz-ada", "team-zz-harbour", "member", "2026-01-05");
  await s.member("member-zz-pia", "nx-user-pia", "Pia Wendhollow");
  await s.membership("mem-zz-pia", "member-zz-pia", "team-zz-harbour", "partner", "2026-01-05");
  await s.member("member-zz-noor", "nx-user-noor", "Noor Faltenbeek"); // a member row, no membership
  await s.member("member-zz-tomas", "nx-user-tomas", "Tomas Brielle"); // only a future membership
  await s.membership("mem-zz-tomas", "member-zz-tomas", "team-zz-harbour", "member", daysFromToday(10));
  app = await serve({ db: s.db, twin: false, roots: [ROUTES_IDENTITY, path.join(FIXTURES, "probe")] });
});

after(async () => {
  await app?.close();
  await s?.drop();
});

test("a known person: their member row, team and role, from one statement", async () => {
  const r = await call(app.base, "GET", PROBE, { headers: edge("nx-user-ada", "session", "ada@app-test.invalid") });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, {
    member: { id: "member-zz-ada", nexusIdentity: "nx-user-ada", name: "Ada Quillfeather", unit: null, sample: true },
    team: {
      id: "team-zz-harbour",
      name: "Team Zz Harbour",
      entityId: "entity-zz",
      partnerId: "member-zz-pia",
      sample: true
    },
    role: "member",
    access: "member"
  });
  assert.equal(r.headers.get("x-app-sql"), "1");
});

test("the identity is the user id, never the email", async () => {
  const r = await call(app.base, "GET", PROBE, { headers: edge("nx-user-unknown", "session", "ada@app-test.invalid") });
  assert.equal(r.status, 200);
  assert.equal(r.body.member, null);
});

test("a platform person with no member row gets the first sign-in state", async () => {
  const r = await call(app.base, "GET", PROBE, { headers: edge("nx-user-new") });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, { member: null, team: null, role: null, access: "first sign-in" });
});

test("a member row with no membership gets the first sign-in state, with its row", async () => {
  const r = await call(app.base, "GET", PROBE, { headers: edge("nx-user-noor") });
  assert.equal(r.status, 200);
  assert.equal(r.body.access, "first sign-in");
  assert.equal(r.body.member.id, "member-zz-noor");
  assert.equal(r.body.team, null);
  assert.equal(r.body.role, null);
});

test("a membership that starts later does not count yet", async () => {
  const r = await call(app.base, "GET", PROBE, { headers: edge("nx-user-tomas") });
  assert.equal(r.status, 200);
  assert.equal(r.body.access, "first sign-in");
});

test("a move counts from its effective date: the latest membership in force wins", async () => {
  await s.team("team-zz-delta", "Team Zz Delta");
  await s.membership("mem-zz-ada-2", "member-zz-ada", "team-zz-delta", "member", today());
  try {
    const r = await call(app.base, "GET", PROBE, { headers: edge("nx-user-ada") });
    assert.equal(r.body.team.id, "team-zz-delta");
  } finally {
    await s.db.query("delete from membership where id = 'mem-zz-ada-2'");
    await s.db.query("delete from team where id = 'team-zz-delta'");
  }
});

test("no route answers without an identity: no header, app-token, public, empty id, bad via", async () => {
  /** @type {[string, { [name: string]: string }][]} */
  const cases = [
    ["no edge headers", {}],
    ["app-token", edge("", "app-token")],
    ["public", edge("", "public")],
    ["session with an empty id", edge("", "session")],
    ["session with a blank id", edge("   ", "session")],
    ["an id under a via that is not session", edge("nx-user-ada", "app-token")],
    ["an unknown via", edge("nx-user-ada", "Session")],
    ["the twin header off the twin", { "x-app-test-person": "nx-user-ada" }]
  ];
  for (const [name, headers] of cases) {
    for (const [method, p] of [
      ["GET", PROBE],
      ["POST", MEMBER_ACTION],
      ["POST", PARTNER_ACTION]
    ]) {
      const r = await call(app.base, method, p, { headers });
      assert.equal(r.status, 401, `${name} ${method} ${p}: ${JSON.stringify(r.body)}`);
      assert.deepEqual(
        r.body,
        { error: { code: "unauthenticated", message: "sign in with Nexus to use Moonshine", field: null } },
        name
      );
      assert.equal(r.headers.get("x-app-sql"), "0", `${name}: no statement without an identity`);
    }
  }
});

test("a member calling a partner-only action gets 403 with the reason", async () => {
  const r = await call(app.base, "POST", PARTNER_ACTION, { headers: edge("nx-user-ada") });
  assert.equal(r.status, 403);
  assert.deepEqual(r.body, { error: { code: "forbidden", message: "only a partner can edit a team", field: null } });
});

test("a partner passes the partner check and every member check", async () => {
  const p = await call(app.base, "POST", PARTNER_ACTION, { headers: edge("nx-user-pia") });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.deepEqual(p.body, { ok: true, role: "partner" });
  const b = await call(app.base, "POST", MEMBER_ACTION, { headers: edge("nx-user-pia") });
  assert.equal(b.status, 200, JSON.stringify(b.body));
  const a = await call(app.base, "POST", MEMBER_ACTION, { headers: edge("nx-user-ada") });
  assert.deepEqual(a.body, { ok: true, role: "member" });
});

test("a person on first sign-in passes no role check", async () => {
  const r = await call(app.base, "POST", MEMBER_ACTION, { headers: edge("nx-user-noor") });
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, "forbidden");
  assert.equal(r.body.error.message, "finish your first sign-in: you have no team yet");
});

test("resolvePerson: the member id, or null", async () => {
  assert.deepEqual((await call(app.base, "GET", STREAM_PERSON, { headers: edge("nx-user-ada") })).body, {
    personId: "member-zz-ada"
  });
  assert.deepEqual((await call(app.base, "GET", STREAM_PERSON, { headers: edge("nx-user-new") })).body, {
    personId: null
  });
  assert.deepEqual((await call(app.base, "GET", STREAM_PERSON, { headers: edge("", "app-token") })).body, {
    personId: null
  });
});
