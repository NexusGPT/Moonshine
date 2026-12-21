/* POST /api/actions/create-profile on the hosted path (twin switch off): a Nexus login with no Moonshine
   profile creates its own, and then reads as a member. Real router (this route folder), real HTTP, a scratch
   database (zz_identity_rule_set_<pid>_<hex>, migrated, seed state J25, dropped at the end). Invented people.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/routes/settings/tests/create-profile.test.mjs */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, call, CALLERS, SECRET } from "./_harness.mjs";

const NOW = new Date();
const CREATE = "/api/actions/create-profile";
const SIGNIN = "/api/screens/signin";
const ONBOARDING = "/api/screens/onboarding";
const MEMBER = "member-lena"; // a seeded member: Nexus identity "member-lena"
let s;
let unit; // a unit of the firm, as the onboarding read lists it
let team; // the team of that unit

before(async () => {
  process.env.APP_PROBE_SECRET = SECRET;
  s = await scratch("J25", NOW);
  assert.deepEqual(s.report().failed, [], "every settings route file loads");
  const ob = await call(s.base, "GET", ONBOARDING, { headers: CALLERS.session("nx-zz-reader") });
  assert.equal(ob.status, 200, JSON.stringify(ob.body));
  unit = ob.body.data.units[0]?.unit;
  assert.ok(unit, "the onboarding read lists at least one unit");
  team = (await s.db.query("select id from team where name = $1", [unit])).rows[0]?.id;
  assert.ok(team, `the seed has a team named ${unit}`);
});
after(async () => {
  delete process.env.APP_PROBE_SECRET;
  assert.equal(await s.drop(), 0, "the scratch database is dropped");
});

const post = (headers, body) => call(s.base, "POST", CREATE, { headers, body });
const counts = async () => {
  const r = await s.db.query(
    "select (select count(*)::int from member) as members, (select count(*)::int from membership) as mems"
  );
  return r.rows[0];
};
const rowsOf = async identity =>
  (
    await s.db.query(
      "select b.id, b.name, b.unit, b.sample, m.team_id, m.role from member b left join membership m on m.member_id = b.id where b.identity = $1",
      [identity]
    )
  ).rows;

test("C1 a first sign-in creates its profile, then signin reads it as a member", async () => {
  const me = CALLERS.session("nx-zz-new-1");
  const before = await call(s.base, "GET", SIGNIN, { headers: me });
  assert.equal(before.body.data.access, "first sign-in");
  const r = await post(me, { name: "  Mara Testwick ", unit });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.ok, true);
  assert.equal(r.body.action, "create-profile");
  assert.equal(r.body.undoId, null);
  assert.ok(r.body.screens.includes("home"));
  const rows = await rowsOf("nx-zz-new-1");
  assert.equal(rows.length, 1);
  assert.deepEqual(
    { ...rows[0], id: "x" },
    { id: "x", name: "Mara Testwick", unit, sample: false, teamId: team, role: "member" }
  );
  const after = await call(s.base, "GET", SIGNIN, { headers: me });
  assert.equal(after.status, 200);
  assert.equal(after.body.data.access, "member");
  assert.equal(after.body.data.name, "Mara Testwick");
});

test("C2 the body cannot set a role, a partner flag or an id: 400 naming the field, nothing written", async () => {
  const me = CALLERS.session("nx-zz-new-2");
  const start = await counts();
  for (const extra of [
    { role: "partner" },
    { partner: true },
    { memberId: "member-lena" },
    { nexusIdentity: "member-lena" },
    { teamId: team },
    { id: "member-zz" }
  ]) {
    const field = Object.keys(extra)[0];
    const r = await post(me, { name: "Oren Fieldmark", unit, ...extra });
    assert.equal(r.status, 400, `${field}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error.code, "invalid");
    assert.equal(r.body.error.field, field);
  }
  for (const [body, field] of [
    [{ unit }, "name"],
    [{ name: "", unit }, "name"],
    [{ name: "x".repeat(121), unit }, "name"],
    [{ name: "Oren" }, "unit"]
  ]) {
    const r = await post(me, body);
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.equal(r.body.error.field, field);
  }
  assert.deepEqual(await counts(), start);
  const ok = await post(me, { name: "x".repeat(120), unit });
  assert.equal(ok.status, 200, "120 characters is allowed");
});

test("C3 a member calling it changes nothing and is told they already have a profile", async () => {
  const start = await counts();
  const r = await post(CALLERS.session(MEMBER), { name: "Not Me", unit, role: "partner" });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.error.code, "conflict");
  assert.equal(r.body.error.message, "You already have a Moonshine profile.");
  const door = await post(CALLERS.door(MEMBER), { name: "Not Me", unit });
  assert.equal(door.status, 409, "the probe-door person has a profile too");
  assert.deepEqual(await counts(), start);
  assert.equal((await rowsOf(MEMBER))[0].name !== "Not Me", true);
});

test("C4 a caller with no session is refused, nothing written", async () => {
  const start = await counts();
  for (const [name, headers] of Object.entries({
    none: CALLERS.none(),
    public: CALLERS.publicVia(),
    appTokenNoDoor: CALLERS.appTokenNoDoor(),
    wrongSecret: CALLERS.door(MEMBER, `${SECRET}x`)
  })) {
    const r = await post(headers, { name: "Pell Nosession", unit });
    assert.equal(r.status, 401, `${name}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error.code, "unauthenticated");
  }
  assert.deepEqual(await counts(), start);
});

test("C5 an unknown unit is a 400 naming unit; a unit with no team is a 422; nothing written", async () => {
  const me = CALLERS.session("nx-zz-new-5");
  const start = await counts();
  const r = await post(me, { name: "Quin Unitless", unit: "Zz Unknown Unit" });
  assert.equal(r.status, 400, JSON.stringify(r.body));
  assert.equal(r.body.error.field, "unit");
  await s.db.query(
    "insert into client (id, name, unit, decider, own_client, earlier_placements, sample) select 'cl-zz-teamless', 'Zz Teamless Client', 'Zz Teamless', null, true, 0, true"
  );
  try {
    const t = await post(me, { name: "Quin Unitless", unit: "Zz Teamless" });
    assert.equal(t.status, 422, JSON.stringify(t.body));
    assert.equal(t.body.error.field, "unit");
  } finally {
    await s.db.query("delete from client where id = 'cl-zz-teamless'");
  }
  assert.deepEqual(await counts(), start);
});

test("C6 a double call creates one profile: the second answers 'already has a profile'", async () => {
  const me = CALLERS.session("nx-zz-new-6");
  const first = await post(me, { name: "Rhea Twiceclick", unit });
  const second = await post(me, { name: "Rhea Twiceclick", unit });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(second.status, 409, JSON.stringify(second.body));
  assert.equal(second.body.error.message, "You already have a Moonshine profile.");
  const together = await Promise.all(
    [1, 2, 3].map(() => post(CALLERS.session("nx-zz-new-7"), { name: "Sol Racecall", unit }))
  );
  assert.deepEqual(together.map(r => r.status).sort(), [200, 409, 409], JSON.stringify(together.map(r => r.body)));
  assert.equal((await rowsOf("nx-zz-new-6")).length, 1);
  assert.equal((await rowsOf("nx-zz-new-7")).length, 1);
});
