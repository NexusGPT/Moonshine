// node --test server/app/adapters/crm/v3/tests/team.test.ts : readTeam (docs/CRM-MAP.md section 10) against the
// FAKE CRM tool of fake-team.ts (no network, no database). Every value is invented.
// readTeam is imported inside each check, so each check is red on its own while the read does not exist.
import test from "node:test";
import assert from "node:assert/strict";
import { startFakeTeam, teamFixtures, teamRow } from "./fake-team.ts";

const load = async () => {
  const m = await import("../index.ts");
  assert.equal(typeof m.readTeam, "function", "index.ts exports readTeam");
  return m.readTeam;
};

/** The line of an id; the test fails when there is none. */
const at = <V>(lines: Map<string, V>, id: string) => {
  const line = lines.get(id);
  assert.ok(line, `no line of ${id}`);
  return line;
};

test("(a) three pages of members, the senior members and the directors: every person once, with the right role", async () => {
  const readTeam = await load();
  const fake = startFakeTeam();
  const r = await readTeam({ execute: fake.execute });
  const asked = fake.calls.map(c => [c.action, c.input.resourceTypes, c.input.page]);
  assert.deepEqual(asked, [
    ["searchResources", 2, 1],
    ["searchResources", 2, 2],
    ["searchResources", 2, 3],
    ["searchResources", 8, 1],
    ["searchResources", 3, 1]
  ]);
  for (const c of fake.calls)
    assert.ok(c.input.maxResults !== undefined && c.input.maxResults <= 50, "a call asks at most 50 rows");
  assert.equal(r.total, 126);
  assert.equal(r.people.length, 126);
  assert.equal(new Set(r.people.map(p => p.id)).size, 126, "no person twice");
  const byId = new Map(r.people.map(p => [p.id, p]));
  assert.equal(at(byId, "resource:B119").role, "member", "the last member of page 3 is read");
  assert.equal(at(byId, "resource:S4").role, "senior_member");
  assert.equal(at(byId, "resource:D1").role, "director");
  assert.deepEqual(
    Object.keys(at(byId, "resource:B0")),
    ["id", "firstName", "lastName", "role", "managerId", "team", "me"],
    "no key email"
  );
  assert.deepEqual(
    [at(byId, "resource:B0").firstName, at(byId, "resource:B0").lastName, at(byId, "resource:B0").me],
    ["Memberfirst0", "Memberlast0", false]
  );
  assert.ok(!JSON.stringify(r).includes("@"), "no email anywhere in the read");
  const counts = r.people.reduce((a, p) => ({ ...a, [p.role]: (a[p.role] ?? 0) + 1 }), {});
  assert.deepEqual(counts, { member: 120, senior_member: 4, director: 2 });
});

test("(a) a person CRM gives twice (on two pages or in two types) is listed once", async () => {
  const readTeam = await load();
  const f = teamFixtures();
  f[8] = [...f[8], f[3][0]];
  const r = await readTeam({ execute: startFakeTeam(f).execute });
  assert.equal(r.people.filter(p => p.id === "resource:D1").length, 1);
  assert.equal(r.total, 126);
});

test("(b) mainManager gives managerId; no manager, or no relationship at all, gives null; an empty work email matches nobody", async () => {
  const readTeam = await load();
  const f = teamFixtures();
  f[8][1] = teamRow("S2", "Joost", "Claes", 8, "D1", { email1: "  " });
  const r = await readTeam({ execute: startFakeTeam(f).execute }, { callerEmail: "  " });
  const byId = new Map(r.people.map(p => [p.id, p]));
  assert.equal(at(byId, "resource:B0").managerId, "resource:S1");
  assert.equal(at(byId, "resource:B3").managerId, "resource:D2");
  assert.equal(at(byId, "resource:S4").managerId, "resource:S1");
  assert.equal(at(byId, "resource:D1").managerId, null, "a director with no manager");
  assert.equal(at(byId, "resource:B5").managerId, null, "a relationship with data null");
  assert.equal(at(byId, "resource:B6").managerId, null, "no mainManager relationship at all");
  assert.equal(at(byId, "resource:S2").me, false, "an empty email in CRM and an empty caller email never match");
  assert.ok(r.people.every(p => p.me === false && !Object.hasOwn(p, "email")));
});

test("(c) one team per director: members are every person whose chain reaches that director, at any depth", async () => {
  const readTeam = await load();
  const r = await readTeam({ execute: startFakeTeam().execute });
  assert.equal(r.teams.length, r.people.filter(p => p.role === "director").length, "as many teams as directors");
  const teams = new Map(r.teams.map(t => [t.id, t]));
  assert.deepEqual([...teams.keys()], ["resource:D1", "resource:D2"]);
  const d1 = at(teams, "resource:D1");
  assert.deepEqual(Object.keys(d1).sort(), ["id", "members", "name", "partnerId"]);
  assert.deepEqual([d1.partnerId, d1.name], ["resource:D1", "Ilse Aardewerk"]);
  assert.deepEqual(
    d1.members.slice(0, 5),
    ["resource:S1", "resource:S2", "resource:S4", "resource:B0", "resource:B1"],
    "people order, depth 1 and deeper"
  );
  assert.equal(d1.members.length, 3 + 30 + 29, "S1, S2, S4, the members under S1 and under S2 (B5 has no manager)");
  assert.ok(!d1.members.includes("resource:D1"), "the director is not in members");
  assert.equal(
    at(teams, "resource:D2").members.length,
    1 + 29 + 30,
    "S3, the members under S3 (B6 has no relationship) and under D2"
  );
  const byId = new Map(r.people.map(p => [p.id, p]));
  assert.equal(at(byId, "resource:B4").team, "resource:D1", "a member under a senior member under a director");
  assert.equal(at(byId, "resource:B4").managerId, "resource:S1", "managerId stays the direct manager");
  assert.equal(at(byId, "resource:S4").team, "resource:D1", "a senior member two steps under the director");
  assert.equal(at(byId, "resource:B3").team, "resource:D2");
  assert.equal(at(byId, "resource:D1").team, "resource:D1", "a director's team is their own id");
  assert.equal(at(byId, "resource:B5").team, null, "no manager: team null");
  assert.equal(at(byId, "resource:B6").team, null);
  assert.ok(!r.teams.some(t => t.members.includes("resource:B5") || t.members.includes("resource:B6")));
});

test("(c) a chain that ends outside the lists, a loop, a self-manager, a too-long chain: team null; a lone director has an empty team", async () => {
  const readTeam = await load();
  const f = teamFixtures();
  f[2][7] = teamRow("B7", "Memberfirst7", "Memberlast7", 2, "X999");
  f[2][9] = teamRow("B9", "Memberfirst9", "Memberlast9", 2, "B7");
  f[2][11] = teamRow("B11", "Memberfirst11", "Memberlast11", 2, "B11");
  f[2][12] = teamRow("B12", "Memberfirst12", "Memberlast12", 2, "B13");
  f[2][13] = teamRow("B13", "Memberfirst13", "Memberlast13", 2, "B12");
  for (let i = 20; i < 31; i += 1)
    f[2][i] = teamRow(`B${i}`, `Memberfirst${i}`, `Memberlast${i}`, 2, i === 30 ? "D1" : `B${i + 1}`);
  f[3] = [...f[3], teamRow("D3", "Wout", "Yperman", 3, null)];
  const r = await readTeam({ execute: startFakeTeam(f).execute });
  const byId = new Map(r.people.map(p => [p.id, p]));
  const inTeam = id => r.teams.some(t => t.members.includes(id));
  assert.deepEqual(
    [at(byId, "resource:B7").managerId, at(byId, "resource:B7").team, inTeam("resource:B7")],
    ["resource:X999", null, false],
    "chain ends outside the lists"
  );
  assert.deepEqual(
    [at(byId, "resource:B9").team, inTeam("resource:B9")],
    [null, false],
    "two steps to outside the lists"
  );
  assert.deepEqual(
    [at(byId, "resource:B11").managerId, at(byId, "resource:B11").team],
    [null, null],
    "a self-manager is no manager"
  );
  assert.deepEqual(
    [at(byId, "resource:B12").team, at(byId, "resource:B13").team, inTeam("resource:B12"), inTeam("resource:B13")],
    [null, null, false, false],
    "a loop of two"
  );
  assert.equal(at(byId, "resource:B30").team, "resource:D1", "one step to the director");
  assert.equal(at(byId, "resource:B21").team, "resource:D1", "ten steps reach the director");
  assert.equal(at(byId, "resource:B20").team, null, "eleven steps: the walk stops after 10");
  assert.equal(r.teams.length, 3);
  assert.deepEqual(
    r.teams.find(t => t.id === "resource:D3"),
    { id: "resource:D3", partnerId: "resource:D3", name: "Wout Yperman", members: [] }
  );
  assert.equal(at(byId, "resource:D3").team, "resource:D3");
});

test("(d) me: the person whose work email (trimmed, case ignored) equals the caller's; at most one; nobody without a caller email", async () => {
  const readTeam = await load();
  const mine = r => r.people.filter(p => p.me === true).map(p => p.id);
  const r = await readTeam({ execute: startFakeTeam().execute }, { callerEmail: " NOOR.Brink@example.INVALID  " });
  assert.deepEqual(mine(r), ["resource:S1"]);
  assert.ok(r.people.every(p => p.id === "resource:S1" || p.me === false));
  assert.deepEqual(mine(await readTeam({ execute: startFakeTeam().execute })), [], "no options: nobody is me");
  assert.deepEqual(
    mine(await readTeam({ execute: startFakeTeam().execute }, { callerEmail: null })),
    [],
    "a caller with no email"
  );
  assert.deepEqual(
    mine(await readTeam({ execute: startFakeTeam().execute }, { callerEmail: "nobody@example.invalid" })),
    [],
    "an email CRM does not hold"
  );
  for (const p of r.people) assert.ok(!Object.hasOwn(p, "email"), `${p.id} holds a key email`);
  assert.ok(!JSON.stringify(r).includes("@"));
});

test("(d) two people with the caller's email: the first by id is me, and one log line gives the count, never the email", async () => {
  const readTeam = await load();
  const f = teamFixtures();
  f[2][40] = teamRow("B40", "Memberfirst40", "Memberlast40", 2, "S1", { email1: "noor.brink@example.invalid" });
  const lines: string[] = [];
  const keep = console.error;
  console.error = (...a) => {
    lines.push(a.map(String).join(" "));
  };
  let r;
  try {
    r = await readTeam({ execute: startFakeTeam(f).execute }, { callerEmail: "noor.brink@example.invalid" });
  } finally {
    console.error = keep;
  }
  assert.deepEqual(
    r.people.filter(p => p.me === true).map(p => p.id),
    ["resource:B40"],
    "resource:B40 sorts before resource:S1"
  );
  assert.equal(lines.length, 1, JSON.stringify(lines));
  assert.match(lines[0], /team/);
  assert.match(lines[0], /\b2\b/);
  assert.ok(!lines[0].includes("@") && !/noor|brink/i.test(lines[0]), lines[0]);
});

test("(d) ids compare as numbers when both are numbers: resource:9 comes before resource:10", async () => {
  const readTeam = await load();
  const f = teamFixtures();
  f[2][50] = teamRow("10", "Memberfirst50", "Memberlast50", 2, "S1", { email1: "twice@example.invalid" });
  f[2][51] = teamRow("9", "Memberfirst51", "Memberlast51", 2, "S1", { email1: "twice@example.invalid" });
  const keep = console.error;
  console.error = () => {};
  let r;
  try {
    r = await readTeam({ execute: startFakeTeam(f).execute }, { callerEmail: "twice@example.invalid" });
  } finally {
    console.error = keep;
  }
  assert.deepEqual(
    r.people.filter(p => p.me === true).map(p => p.id),
    ["resource:9"]
  );
});
