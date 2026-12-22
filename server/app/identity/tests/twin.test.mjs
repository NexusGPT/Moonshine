/* The test twin (APP_TWIN=1): the three twin routes, the twin session, the outsider, and the
   safety rule (the twin switch on a request that came through the edge).
   Real router, real HTTP, real query against copies of member / membership / team in a scratch
   schema of the test database; the seed's loader is injected. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { scratchDatabase, serve, call, edge, ROUTES_IDENTITY, FIXTURES } from "./_harness.mjs";
import { calls as seedCalls } from "./fixtures/twin-fake-seed/_fake-seed.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const PROBE = "/api/screens/zz-identity-probe";
const PARTNER_ACTION = "/api/actions/zz-partner-probe";
const STREAM_PERSON = "/api/zz-identity/stream-person";
const T = { identities: "/api/test/identities", signIn: "/api/test/sign-in", reset: "/api/test/reset" };

let s;
let app; // twin, fake seed
let noSeed; // twin, seed module absent
let fixture;

const cookieOf = r => {
  const set = r.headers.get("set-cookie");
  assert.ok(set, "sign-in sets a cookie");
  return set.split(";")[0];
};

before(async () => {
  fixture = JSON.parse(await readFile(path.join(REPO, "journeys/fixtures/app/identities.json"), "utf8"));
  s = await scratchDatabase("twin");
  // Rows as the seed loads them: identity = the fixture id.
  await s.team("team-zz-harbour", "Team Harbour", "member-row-helene");
  await s.member("member-row-lena", "member-lena", "Lena Marivaux");
  await s.membership("mem-zz-lena", "member-row-lena", "team-zz-harbour", "member", "2026-01-05");
  await s.member("member-row-helene", "partner-helene", "Hélène Ter Borcht");
  await s.membership("mem-zz-helene", "member-row-helene", "team-zz-harbour", "partner", "2026-01-05");
  await s.member("member-row-kasper", "outsider-kasper", "Kasper Nimmo"); // a row exists, the fixture still says outside the group
  app = await serve({
    db: s.db,
    twin: true,
    roots: [path.join(FIXTURES, "twin-fake-seed"), path.join(FIXTURES, "probe")]
  });
  noSeed = await serve({ db: s.db, twin: true, roots: [path.join(FIXTURES, "twin-no-seed")] });
});

after(async () => {
  await app?.close();
  await noSeed?.close();
  await s?.drop();
});

test("GET identities lists the people of identities.json", async () => {
  const r = await call(app.base, "GET", T.identities);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, fixture);
  assert.equal(r.body.people.length, 6);
});

test("sign-in sets the session; the next screen read answers as that person", async () => {
  const r = await call(app.base, "POST", T.signIn, { body: { identity: "member-lena" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, { identity: "member-lena", access: "member", memberId: "member-row-lena" });
  const set = r.headers.get("set-cookie");
  assert.ok(set);
  assert.match(set, /HttpOnly/);
  assert.doesNotMatch(set, /vibe_session/);
  const read = await call(app.base, "GET", PROBE, { headers: { cookie: cookieOf(r) } });
  assert.equal(read.status, 200, JSON.stringify(read.body));
  assert.equal(read.body.member.id, "member-row-lena");
  assert.equal(read.body.member.name, "Lena Marivaux");
  assert.equal(read.body.team.name, "Team Harbour");
  assert.equal(read.body.role, "member");
  assert.equal(read.body.access, "member");
  assert.equal(read.headers.get("x-app-sql"), "1");
});

test("switching person: a new sign-in answers as the new person", async () => {
  const r = await call(app.base, "POST", T.signIn, { body: { identity: "partner-helene" } });
  const read = await call(app.base, "GET", PROBE, { headers: { cookie: cookieOf(r) } });
  assert.equal(read.body.member.id, "member-row-helene");
  assert.equal(read.body.role, "partner");
  const act = await call(app.base, "POST", PARTNER_ACTION, { headers: { cookie: cookieOf(r) } });
  assert.equal(act.status, 200);
});

test("the outsider Kasper Nimmo gets the 'no access' state", async () => {
  const r = await call(app.base, "POST", T.signIn, { body: { identity: "outsider-kasper" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, { identity: "outsider-kasper", access: "no access", memberId: null });
  const read = await call(app.base, "GET", PROBE, { headers: { cookie: cookieOf(r) } });
  assert.equal(read.status, 200);
  assert.deepEqual(read.body, { member: null, team: null, role: null, access: "no access" });
  const act = await call(app.base, "POST", PARTNER_ACTION, { headers: { cookie: cookieOf(r) } });
  assert.equal(act.status, 403);
  assert.equal(act.body.error.code, "forbidden");
  assert.deepEqual((await call(app.base, "GET", STREAM_PERSON, { headers: { cookie: cookieOf(r) } })).body, {
    personId: null
  });
});

test("the test header names the person for server tests of other parts", async () => {
  const read = await call(app.base, "GET", PROBE, { headers: { "x-app-test-person": "member-lena" } });
  assert.equal(read.status, 200);
  assert.equal(read.body.member.id, "member-row-lena");
  assert.deepEqual(
    (await call(app.base, "GET", STREAM_PERSON, { headers: { "x-app-test-person": "partner-helene" } })).body,
    { personId: "member-row-helene" }
  );
});

test("a forged or unsigned cookie is no identity", async () => {
  const good = cookieOf(await call(app.base, "POST", T.signIn, { body: { identity: "member-lena" } }));
  const forged = good.replace("member-lena.", "partner-helene.");
  for (const cookie of [forged, "app_twin_person=partner-helene", "app_twin_person=", `${good}x`]) {
    const r = await call(app.base, "GET", PROBE, { headers: { cookie } });
    assert.equal(r.status, 401, `${cookie}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error.code, "unauthenticated");
  }
});

test("on the twin no session is no identity", async () => {
  const r = await call(app.base, "GET", PROBE);
  assert.equal(r.status, 401);
});

test("sign-in refuses an identity outside the fixture, and one whose row is not loaded", async () => {
  const bad = await call(app.base, "POST", T.signIn, { body: { identity: "member-nobody" } });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, "invalid");
  assert.equal(bad.body.error.field, "identity");
  assert.equal(bad.headers.get("set-cookie"), null);
  const extra = await call(app.base, "POST", T.signIn, { body: { identity: "member-lena", role: "partner" } });
  assert.equal(extra.status, 400);
  const unloaded = await call(app.base, "POST", T.signIn, { body: { identity: "member-ruben" } });
  assert.equal(unloaded.status, 404, JSON.stringify(unloaded.body));
  assert.equal(unloaded.body.error.field, "identity");
  assert.equal(unloaded.headers.get("set-cookie"), null);
});

test("reset calls the seed's loader with the state", async () => {
  seedCalls.length = 0;
  const r = await call(app.base, "POST", T.reset, { body: { state: "J17" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.state, "J17");
  assert.match(r.body.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.deepEqual(seedCalls, ["J17"]);
});

test("reset refuses a state outside J1 to J27 without calling the loader", async () => {
  seedCalls.length = 0;
  for (const state of ["J28", "J0", "j5", "", 5]) {
    const r = await call(app.base, "POST", T.reset, { body: { state } });
    assert.equal(r.status, 400, `${JSON.stringify(state)}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error.field, "state");
  }
  assert.deepEqual(seedCalls, []);
});

test("reset answers 503 unavailable with the reason when the seed module is missing", async () => {
  const r = await call(noSeed.base, "POST", T.reset, { body: { state: "J1" } });
  assert.equal(r.status, 503);
  assert.equal(r.body.error.code, "unavailable");
  assert.match(r.body.error.message, /seed part cannot be loaded/);
});

test("safety: the twin switch on a request through the edge hides the twin routes and refuses identity", async () => {
  seedCalls.length = 0;
  for (const via of ["session", "app-token", "public", ""]) {
    const h = edge("member-lena", via);
    const ids = await call(app.base, "GET", T.identities, { headers: h });
    assert.equal(ids.status, 404, `identities via=${via}`);
    assert.equal(ids.body.error.code, "not-found");
    const sign = await call(app.base, "POST", T.signIn, { headers: h, body: { identity: "member-lena" } });
    assert.equal(sign.status, 404, `sign-in via=${via}`);
    assert.equal(sign.headers.get("set-cookie"), null);
    const reset = await call(app.base, "POST", T.reset, { headers: h, body: { state: "J1" } });
    assert.equal(reset.status, 404, `reset via=${via}`);
    const cookie = cookieOf(await call(app.base, "POST", T.signIn, { body: { identity: "member-lena" } }));
    for (const [method, p] of [
      ["GET", PROBE],
      ["POST", PARTNER_ACTION],
      ["GET", STREAM_PERSON]
    ]) {
      const r = await call(app.base, method, p, { headers: { ...h, cookie, "x-app-test-person": "member-lena" } });
      assert.equal(r.status, 503, `${method} ${p} via=${via}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.error.code, "unavailable");
    }
  }
  assert.deepEqual(seedCalls, []);
});
