// node --test clients.test.ts : POST /api/v3/copy/clients and GET .../client (+ its two paging routes)
// on the world of 25,000 invented people. The oracles are plain SQL over the stored lines, not the code under test.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { captureConsole } from "../../tests/scratch-db.ts";
import { OPEN_OPPORTUNITY_STATES } from "../../../../../src/contracts/crm-connector.ts";
import { enterWorld, WORLD } from "./_world.ts";
import { call, BASE, assertShape, allKeys, textOf, refused, SHAPES, RULE_SHAPE } from "./_call.ts";
import { crmConnectorUrl } from "../../../../../src/contracts/crm-connector.ts";

const cap = captureConsole();
let world: Awaited<ReturnType<typeof enterWorld>>;
let db: import("../../schema.ts").Database;
before(async () => {
  world = await enterWorld();
  db = world.db;
  process.env.CRM_MODE = "real";
});
after(async () => {
  cap.restore();
  delete process.env.CRM_MODE;
  if (world) await world.leave();
});
const clients = body => call(db, "POST", `${BASE}/clients`, { body });
const client = query => call(db, "GET", `${BASE}/client`, { query });
const open = `(${OPEN_OPPORTUNITY_STATES.join(",")})`;
const oracle = async () => {
  const {
    rows
  }: import("../../../db/database.ts").Rows<{
    id: string;
    contacts: number;
    needs: number;
    openNeeds: number;
    proposals: number;
    lastContact: string | null;
  }> = await db.query(`select c.crm_id as id,
  (select count(*) from crm_contact x where x.company_id = c.crm_id and x.removed_at is null) as contacts,
  (select count(*) from crm_opportunity o where o.company_id = c.crm_id and o.removed_at is null) as needs,
  (select count(*) from crm_opportunity o where o.company_id = c.crm_id and o.removed_at is null and o.state in ${open}) as open_needs,
  (select count(*) from crm_positioning p join crm_opportunity o on o.crm_id = p.opportunity_id where o.company_id = c.crm_id and o.removed_at is null and p.removed_at is null) as proposals,
  (select max(a.action_date) from crm_action a where a.removed_at is null and (a.company_id = c.crm_id or (a.about_kind = 'opportunity' and a.about_id in (select o3.crm_id from crm_opportunity o3 where o3.company_id = c.crm_id)))) as last_contact
  from crm_company c where c.removed_at is null`);
  return rows;
};

test("6 a page of clients: the keys of the shapes file, the counts of every line equal the direct counts", async () => {
  const a = await clients({ limit: 200 });
  assertShape(assert, a, "clientsPage");
  assert.deepEqual([a.mode, a.available, a.offset, a.limit, a.clients.length], ["real", true, 0, 200, 200]);
  assert.equal(a.total, (await db.query("select count(*) as n from crm_company where removed_at is null")).rows[0].n);
  const want = new Map((await oracle()).map(r => [r.id, r]));
  for (const c of a.clients) {
    assertShape(assert, c, "clientLine", c.id);
    const w = want.get(c.id.replace("company:", ""));
    assert.ok(w);
    assert.deepEqual(
      [c.contacts, c.needs, c.openNeeds, c.proposals, c.lastContact],
      [w.contacts, w.needs, w.openNeeds, w.proposals, w.lastContact],
      `counts of ${c.id}`
    );
  }
  const big = (await clients({ q: "big planted" })).clients[0];
  assert.deepEqual(
    [
      big.id,
      big.crmNumber,
      big.name,
      big.state,
      big.town,
      big.sector,
      big.domain,
      big.contacts,
      big.needs,
      big.openNeeds,
      big.proposals
    ],
    [
      `company:${WORLD.bigClient}`,
      WORLD.bigClient,
      "Big Planted Firm",
      { code: 1, label: "Client" },
      "Fakeville",
      "Sector 1",
      "big-planted.invalid",
      49,
      30,
      15,
      200
    ]
  );
  assert.deepEqual(Object.keys(big.owner).sort(), ["id", "name"]);
  assert.deepEqual(
    (await clients({ q: "removed planted", limit: 5 })).total,
    0,
    "a client the CRM no longer lists is in no list"
  );
});

test("6 sort, paging, filters", async () => {
  const names = await clients({ limit: 100 });
  const { rows } = await db.query(
    "select 'company:' || crm_id as id from crm_company where removed_at is null order by name_search, crm_id limit 100"
  );
  assert.deepEqual(
    names.clients.map(c => c.id),
    rows.map(r => r.id),
    "sort name"
  );
  const p2 = await clients({ offset: 100, limit: 100 });
  assert.equal(new Set([...names.clients, ...p2.clients].map(c => c.id)).size, 200, "page 2 repeats a line of page 1");
  const dir = await clients({ sort: "name", dir: "desc", limit: 2 });
  assert.ok(dir.clients[0].name >= dir.clients[1].name);
  const want = new Map((await oracle()).map(r => [r.id, r]));
  const by = async (sort, f) => {
    const a = await clients({ sort, dir: "desc", limit: 60 });
    const v = a.clients.map(c => f(want.get(c.id.replace("company:", ""))));
    assert.deepEqual(
      v,
      [...v].sort((x, y) => (y ?? -1) - (x ?? -1)),
      `sort ${sort}`
    );
    assert.equal(new Set(a.clients.map(c => c.id)).size, 60);
  };
  await by("openNeeds", w => Number(w.openNeeds));
  await by("proposals", w => Number(w.proposals));
  await by("lastContact", w => (w.lastContact ? Date.parse(w.lastContact) : null));
  assert.equal(
    (await clients({ withOpenNeeds: true })).total,
    (
      await db.query(
        `select count(distinct company_id) as n from crm_opportunity where removed_at is null and state in ${open} and company_id in (select crm_id from crm_company where removed_at is null)`
      )
    ).rows[0].n
  );
  assert.equal(
    (await clients({ states: [1] })).total,
    (await db.query("select count(*) as n from crm_company where removed_at is null and state = 1")).rows[0].n
  );
  assert.equal(
    (await clients({ owners: ["5", "6"] })).total,
    (await db.query("select count(*) as n from crm_company where removed_at is null and main_manager_id in ('5', '6')"))
      .rows[0].n
  );
  const past = await clients({ offset: 5000 });
  assert.deepEqual([past.clients.length, past.total], [0, names.total], "a page past the end counts the same clients");
});

test("6 find: a client is found by a part of its name, any case, any accent, words in any order", async () => {
  const { rows }: import("../../../db/database.ts").Rows<{ crmId: string; name: string; nameSearch: string }> =
    await db.query(
      "select crm_id, name, name_search from crm_company where crm_id::int between 700 and 1620 order by crm_id::int limit 20 offset 100"
    );
  for (const r of rows) {
    const part = r.nameSearch.split(" ").pop(),
      a = await clients({ q: part, limit: 200 });
    assert.ok(
      a.clients.some(c => c.id === `company:${r.crmId}`),
      `"${part}" misses the client ${r.crmId}`
    );
    assert.ok(
      a.clients.every(c => c.name.toLowerCase().includes(part)),
      "every line holds the text"
    );
  }
  assert.equal((await clients({ q: "TWIN" })).total, 2);
  assert.equal((await clients({ q: "firm twin name" })).total, 2);
  assert.equal((await clients({ q: "Plánted" })).total, 1, "no accent: the big client, and not the removed one");
  assert.equal((await clients({ q: "BÍG plánted" })).total, 1);
  assert.equal((await clients({ q: "no such client" })).total, 0);
  for (const q of ["a'b", "100%", "x_y", "\\", "'; drop table crm_company; --"])
    assert.equal((await clients({ q })).available, true);
});

test("7 one client: the keys, and every part holds this client's lines only", async () => {
  const a = await client(`id=company:${WORLD.bigClient}`);
  assertShape(assert, a, "clientAnswer");
  assertShape(assert, a.client, "client", "client");
  assertShape(assert, a.proposals, "proposals", "proposals");
  assertShape(assert, a.activity, "activity", "activity");
  const c = a.client;
  assert.deepEqual(
    [
      c.id,
      c.crmNumber,
      c.name,
      c.state,
      c.domain,
      c.domainSource,
      c.sector,
      c.town,
      c.removedAt,
      c.parent && c.parent.id,
      c.owner && c.owner.id
    ],
    [
      `company:${WORLD.bigClient}`,
      WORLD.bigClient,
      "Big Planted Firm",
      { code: 1, label: "Client" },
      "big-planted.invalid",
      "website",
      "Sector 1",
      "Fakeville",
      null,
      "company:1",
      "5"
    ]
  );
  assert.ok(
    typeof c.parent.name === "string" && typeof c.owner.name === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.since)
  );
  assert.deepEqual(Object.keys(c.lastContact).sort(), ["at", "type"]);
  const { rows: oc } = await db.query("select crm_id from crm_contact where company_id = $1", [WORLD.bigClient]);
  assert.deepEqual(
    a.contacts.map(x => x.id).sort(),
    oc.map(r => `contact:${r.crmId}`).sort(),
    "the contacts are this client's, all of them"
  );
  for (const x of a.contacts) assertShape(assert, x, "contact", x.id);
  assert.ok(
    typeof a.contacts.find(x => x.id === "contact:900050").removedAt === "string",
    "a removed contact is marked, not hidden"
  );
  assert.ok(
    a.contacts.find(x => x.id === "contact:900002").lastContact,
    "the last contact of a contact is the newest action about it"
  );
  const { rows: on } = await db.query(
    "select crm_id from crm_opportunity where company_id = $1 and removed_at is null",
    [WORLD.bigClient]
  );
  assert.deepEqual(a.needs.map(n => n.id).sort(), on.map(r => `opportunity:${r.crmId}`).sort());
  for (const n of a.needs) {
    assertShape(assert, n, "clientNeed", n.id);
    assert.deepEqual(Object.keys(n.byOutcome), SHAPES.outcomeClasses);
    assert.equal(
      Object.values<number>(n.byOutcome).reduce((x, y) => x + y, 0),
      n.proposals
    );
    assert.equal(n.open, [0, 5].includes(n.state.code));
  }
  assert.deepEqual(
    a.needs.map(n => n.received),
    [...a.needs.map(n => n.received)].sort().reverse(),
    "newest first"
  );
  const need1 = a.needs.find(n => n.reference === "BIG-1");
  assert.deepEqual(
    [
      need1.title,
      need1.state,
      need1.manager && need1.manager.id,
      need1.start,
      need1.end,
      need1.answerDue,
      need1.closed,
      need1.place
    ],
    [
      "Planted need 1",
      { code: 5, label: "Open" },
      "6",
      "2027-01-10",
      "2027-06-30",
      "2026-12-20",
      "2027-01-02",
      "Fakeville"
    ]
  );
  assert.equal(need1.contact.id, "contact:900002");
  assert.equal(need1.team, "Team 2");
  const noTeam = a.needs.find(n => n.contact && n.contact.id === "contact:900003");
  assert.equal(noTeam.team, "No team stated");
  const { rows: pr } = await db.query(
    "select p.crm_id from crm_positioning p join crm_opportunity o on o.crm_id = p.opportunity_id where o.company_id = $1 and p.removed_at is null",
    [WORLD.bigClient]
  );
  assert.equal(a.proposals.total, pr.length);
  assert.deepEqual([a.proposals.offset, a.proposals.limit, a.proposals.rows.length], [0, 200, 200]);
  assert.deepEqual(a.proposals.rows.map(r => r.id).sort(), pr.map(r => r.crmId).sort());
  const needIds = new Set(a.needs.map(n => n.id));
  for (const r of a.proposals.rows) {
    assertShape(assert, r, "proposal", r.id);
    assertShape(assert, r.person, "proposal.person", "proposal.person");
    assertShape(assert, r.outcome, "proposal.outcome", "outcome");
    assert.ok(needIds.has(r.need.id));
    assert.ok(r.comment === null || r.comment.length <= 500);
    assert.ok(SHAPES.outcomeClasses.includes(r.outcome.class));
  }
  assert.deepEqual(
    a.proposals.rows.map(r => r.at),
    [...a.proposals.rows.map(r => r.at)].sort().reverse(),
    "newest first"
  );
  assert.equal(a.proposals.rows.find(r => r.id === "900001").comment.length, 500, "a comment is cut at 500 characters");
  const declined = a.proposals.rows.find(r => r.outcome.code === 1),
    declinedP = a.proposals.rows.find(r => r.outcome.code === 5);
  assert.deepEqual(
    [declined.outcome, declined.reason, declinedP.outcome, declinedP.reason],
    [
      { code: 1, label: "Declined by client", class: "declined-client" },
      "Skills",
      { code: 5, label: "Declined by candidate / resource", class: "declined-person" },
      "No interest"
    ]
  );
  assert.deepEqual(a.proposals.rows.find(r => r.outcome.code === 4).outcome, {
    code: 4,
    label: "QM",
    class: "meeting"
  });
  assert.deepEqual(a.proposals.rows.find(r => r.outcome.code === 3).outcome, {
    code: 3,
    label: "CF Sent",
    class: "sent"
  });
  assert.deepEqual(a.proposals.rows.find(r => r.outcome.code === 0).outcome, { code: 0, label: "Idea", class: "idea" });
  const goes = a.proposals.rows.filter(r => r.outcome.class === "go");
  assert.equal(a.placed.length, goes.filter(r => r.end >= new Date().toISOString().slice(0, 10)).length);
  assert.ok(a.placed.length > 0);
  for (const p of a.placed) {
    assertShape(assert, p, "placed", "placed");
    assert.match(p.until, /^\d{4}-\d{2}-\d{2}$/);
  }
  const { rows: ac } = await db.query(
    "select count(*) as n from crm_action where removed_at is null and (company_id = $1 or (about_kind = 'opportunity' and about_id in (select crm_id from crm_opportunity where company_id = $1)))",
    [WORLD.bigClient]
  );
  assert.equal(a.activity.total, ac[0].n);
  assert.deepEqual([a.activity.offset, a.activity.limit, a.activity.rows.length], [0, 100, 100]);
  for (const r of a.activity.rows) assertShape(assert, r, "activityRow", r.id);
  assert.deepEqual(
    a.activity.rows.map(r => r.at),
    [...a.activity.rows.map(r => r.at)].sort().reverse()
  );
  const about = a.activity.rows.find(r => r.about.kind === "contact");
  assert.ok(about.about.id.startsWith("contact:") && typeof about.about.name === "string");
  assert.deepEqual(a.client.lastContact.type, { code: 64, label: "Phone Call" });
  assert.deepEqual(
    about.type,
    { code: 64, label: "Phone Call" },
    "an action about a contact is labelled by the list of contacts"
  );
  const reqNote = (
    await client(`id=company:${WORLD.bigClient}`).then(() =>
      call(db, "GET", `${BASE}/client/activity`, { query: `id=company:${WORLD.bigClient}&offset=100&limit=100` })
    )
  ).rows.find(r => r.about.kind === "opportunity");
  assert.deepEqual(
    [reqNote.type, reqNote.about.id.startsWith("opportunity:"), reqNote.about.name.startsWith("Planted need")],
    [{ code: 50, label: "Note" }, true, true],
    "an action about a request of the client is in its activity, labelled by the list of requests"
  );
  assert.ok(!a.activity.rows.some(r => r.text === "a note about a request of another client"));
  assert.deepEqual(a.activity.rows.find(r => r.about.kind === "company").about, {
    kind: "company",
    id: `company:${WORLD.bigClient}`,
    name: "Big Planted Firm"
  });
  assert.ok(!textOf(a).includes("1888-") && !allKeys(a).has("raw") && !allKeys(a).has("thumbnail"));
});

test("7 the teams: one per department, 'No team stated' for none; their numbers are the client's, split", async () => {
  const a = await client(`id=company:${WORLD.bigClient}`);
  for (const t of a.teams) {
    assertShape(assert, t, "team", t.name);
    assert.deepEqual(Object.keys(t.byOutcome), SHAPES.outcomeClasses);
  }
  assert.deepEqual(a.teams.map(t => t.name).sort(), ["No team stated", "Team 1", "Team 2"]);
  const sum = k => a.teams.reduce((n, t) => n + t[k], 0);
  assert.deepEqual([sum("contacts"), sum("needs"), sum("proposals")], [49, 30, 200]);
  assert.equal(a.teams.find(t => t.name === "Team 1").contacts, 17);
  assert.equal(a.teams.find(t => t.name === "Team 2").contacts, 16, "the removed contact is in no count");
  assert.equal(a.teams.find(t => t.name === "No team stated").contacts, 16);
  assert.equal(
    a.teams.reduce((n, t) => n + t.openNeeds, 0),
    a.needs.filter(x => x.open).length
  );
});

test("7 the two paging routes answer the parts, with no line of the first page", async () => {
  const first = await client(`id=company:${WORLD.bigClient}`);
  const p = await call(db, "GET", `${BASE}/client/proposals`, {
    query: `id=company:${WORLD.bigClient}&offset=150&limit=100`
  });
  assert.deepEqual([p.total, p.offset, p.limit, p.rows.length], [200, 150, 100, 50]);
  assert.equal(new Set([...first.proposals.rows.slice(0, 150), ...p.rows].map(r => r.id)).size, 200);
  assert.deepEqual(
    p.rows.map(r => r.id),
    first.proposals.rows.slice(150).map(r => r.id)
  );
  const act = await call(db, "GET", `${BASE}/client/activity`, { query: `id=company:${WORLD.bigClient}&offset=100` });
  assert.deepEqual([act.total, act.offset, act.limit, act.rows.length], [150, 100, 100, 50]);
  assert.equal(new Set([...first.activity.rows, ...act.rows].map(r => r.id)).size, 150);
  assertShape(assert, p, "proposals", "proposals part");
  assertShape(assert, act, "activity", "activity part");
  assert.deepEqual(await call(db, "GET", `${BASE}/client/proposals`, { query: "id=company:999999" }), {
    mode: "real",
    available: false,
    reason: "The copy does not hold this record"
  });
  assert.match(
    await refused(() => call(db, "GET", `${BASE}/client/proposals`, { query: "id=company:1&limit=9999" })),
    /^invalid:limit$/
  );
  assert.match(await refused(() => call(db, "GET", `${BASE}/client/activity`, { query: "id=nope" })), /^invalid:id$/);
});

test("7 ?name=: one client answers it; two of one name answer a pick; none answers 'not held'; a removed client is answered", async () => {
  const solo = await client("name=" + encodeURIComponent("SOLO name FIRM"));
  assert.deepEqual([solo.available, solo.client.id, solo.matches], [true, `company:${WORLD.soloId}`, undefined]);
  const twin = await client("name=" + encodeURIComponent("Twin Name  Firm"));
  assert.deepEqual([twin.available, twin.client], [true, null]);
  assert.deepEqual(twin.matches.map(m => m.id).sort(), WORLD.twinIds.map(i => `company:${i}`).sort());
  for (const m of twin.matches) assert.deepEqual(Object.keys(m).sort(), ["id", "name", "town"]);
  assert.equal(
    twin.contacts.length + twin.needs.length + twin.proposals.rows.length,
    0,
    "no part is answered for a pick"
  );
  assertShape(assert, twin, "clientAnswer");
  assert.deepEqual(await client("name=" + encodeURIComponent("Nobody Here")), {
    mode: "real",
    available: false,
    reason: "The copy does not hold this record"
  });
  assert.deepEqual(await client("id=company:999999"), {
    mode: "real",
    available: false,
    reason: "The copy does not hold this record"
  });
  assert.ok(typeof (await client(`id=company:${WORLD.removedClient}`)).client.removedAt === "string");
  for (const bad of ["", "id=", "id=5", "id=person:5", "name=", "id=company:1;x", "name=" + "x".repeat(300)])
    assert.match(await refused(() => client(bad)), /^invalid:(id|name)$/, bad.slice(0, 30));
});

/* ---- the relationship level and the counts of proposals on a client (the numbers are in the shapes file) ---- */
const ruleOf = () => RULE_SHAPE;
const levelOf = z => {
  const found = ruleOf().levelFromZ.find(([, min]) => min === null || z >= min);
  assert.ok(found);
  return found[0];
};
/** The relationship of every client by the rule, from the stored needs: an oracle that shares no code with the server. */
async function relationshipOracle() {
  const days = ruleOf().windowDays;
  const { rows }: import("../../../db/database.ts").Rows<{ id: string; n: number; f: number }> = await db.query(
    `select company_id as id, count(*) as n, count(*) filter (where state = $2) as f from crm_opportunity
    where removed_at is null and company_id is not null and crm_created_at >= now() - ($1 || ' days')::interval group by company_id`,
    [days, ruleOf().filledState]
  );
  const pts = rows.map(r => ({ id: r.id, n: r.n, f: r.f, points: Math.log(1 + r.n) + Math.log(1 + r.f) }));
  const mean = pts.reduce((a, p) => a + p.points, 0) / pts.length,
    sd = Math.sqrt(pts.reduce((a, p) => a + (p.points - mean) ** 2, 0) / pts.length);
  const out = new Map();
  for (const p of pts) {
    const z = sd === 0 ? 0 : (p.points - mean) / sd;
    out.set(p.id, {
      level: levelOf(z),
      requests12: p.n,
      filled12: p.f,
      points: Math.round(p.points * 100) / 100,
      place: 1 + pts.filter(q => q.points > p.points + 1e-9).length,
      of: pts.length
    });
  }
  return { out, active: pts.length };
}
const none = of => ({ level: "none", requests12: 0, filled12: 0, points: 0, place: null, of });

test("R the relationship of a client: levels, counts, place on the curve of the active clients, as the rule says (the oracle reads the stored needs)", async () => {
  const { out, active } = await relationshipOracle();
  assert.equal(active, 6, "the world holds six active clients");
  for (const [id, [n, f]] of Object.entries(WORLD.relationshipActive))
    assert.deepEqual([out.get(id).requests12, out.get(id).filled12], [n, f], `the planted counts of ${id}`);
  const levels = new Set([...out.values()].map(r => r.level));
  assert.ok(levels.size >= 3, `the planted clients cover several levels (${[...levels].join(", ")})`);
  const lines = (await clients({ limit: 200, sort: "name" })).clients;
  for (const id of [...Object.keys(WORLD.relationshipActive), "6", "7", "9", "10", "11"]) {
    const c = (await client(`id=company:${id}`)).client;
    assertShape(assert, c.relationship, "relationship", `relationship of ${id}`);
    assert.deepEqual(c.relationship, out.get(id) ?? none(active), `client ${id}`);
    assert.ok(SHAPES.relationshipLevels.includes(c.relationship.level));
  }
  const page = (await clients({ q: "big planted" })).clients[0];
  assert.deepEqual(page.relationship, out.get(WORLD.bigClient), "the same rule on the line of the list");
  for (const c of lines)
    assert.ok(
      SHAPES.relationshipLevels.includes(c.relationship.level) && c.relationship.of === active,
      `every line of the list holds a relationship (${c.id})`
    );
  assert.deepEqual(
    (await client(`id=company:${WORLD.removedClient}`)).client.relationship,
    none(active),
    "a client with no request in the window has none, even when removed or old"
  );
  assert.equal((await client("id=company:7")).client.relationship.requests12, 0, "a removed request is not counted");
  assert.equal(
    (await client("id=company:6")).client.relationship.level,
    "none",
    "a request of 400 days ago is out of the window"
  );
  assert.deepEqual(
    [
      (await client("id=company:8")).client.relationship.requests12,
      (await client("id=company:9")).client.relationship.requests12
    ],
    [1, 0],
    "364 days is in, 367 days is out"
  );
});

test("R the rule's numbers in the code are the numbers of the shapes file", async () => {
  const { RELATIONSHIP_RULE } = await import("../relationship.ts");
  assert.deepEqual(
    {
      windowDays: RELATIONSHIP_RULE.windowDays,
      filledState: RELATIONSHIP_RULE.filledState,
      levelFromZ: RELATIONSHIP_RULE.levelFromZ
    },
    { windowDays: ruleOf().windowDays, filledState: ruleOf().filledState, levelFromZ: ruleOf().levelFromZ }
  );
});

test("R every client line and client record holds sent, accepted, placedNow and lastContactType (lines) equal to the direct counts", async () => {
  const states = list => `(${list.join(", ")})`;
  const { POSITIONING_SENT } = await import(crmConnectorUrl("lib/v3/codes.ts"));
  const today = new Date().toISOString().slice(0, 10);
  const {
    rows: direct
  }: import("../../../db/database.ts").Rows<{ id: string; sent: number; accepted: number; placedNow: number }> =
    await db.query(
      `select o.company_id as id, count(*) filter (where p.state in ${states(POSITIONING_SENT)}) as sent, count(*) filter (where p.state = 2) as accepted,
      count(*) filter (where p.state = 2 and p.end_date >= $1::date) as placed_now from crm_positioning p join crm_opportunity o on o.crm_id = p.opportunity_id
      where p.removed_at is null and o.removed_at is null group by o.company_id`,
      [today]
    );
  const want = new Map(direct.map(r => [r.id, r]));
  const lines = (await clients({ limit: 200 })).clients.concat((await clients({ q: "big planted" })).clients);
  for (const c of lines) {
    const w = want.get(c.id.replace("company:", "")) ?? { sent: 0, accepted: 0, placedNow: 0 };
    assert.deepEqual([c.sent, c.accepted, c.placedNow], [w.sent, w.accepted, w.placedNow], `proposals of ${c.id}`);
  }
  const big = (await client(`id=company:${WORLD.bigClient}`)).client,
    w = want.get(WORLD.bigClient);
  assert.ok(w);
  assert.deepEqual([big.sent, big.accepted, big.placedNow], [w.sent, w.accepted, w.placedNow]);
  assert.ok(
    w.sent > 0 && w.accepted > 0 && w.placedNow > 0 && w.sent > w.accepted,
    "the planted client has sent, accepted and placed proposals"
  );
  assert.equal(
    (await client(`id=company:${WORLD.bigClient}`)).placed.length,
    w.placedNow,
    "the placed list and the count agree"
  );
  const big2 = (await clients({ q: "big planted" })).clients[0];
  assert.deepEqual(
    big2.lastContactType,
    { code: 64, label: "Phone Call" },
    "the newest action is about a contact, code 64"
  );
  assert.equal(
    (await clients({ q: "company dw" })).clients.find(c => c.lastContact === null)?.lastContactType ?? null,
    null,
    "no action, no type"
  );
});

test("R every client of the copy, page after page: the oracle's relationship, or none; equal points share a place; `of` is the count of clients with a request in the window", async () => {
  const { out, active } = await relationshipOracle();
  const seen: { id: string; relationship: { level: string; of: number } }[] = [];
  for (let offset = 0; offset < 1700; offset += 200) seen.push(...(await clients({ offset, limit: 200 })).clients);
  assert.equal(new Set(seen.map(c => c.id)).size, seen.length, "a client repeated");
  assert.equal(
    seen.length,
    (await db.query("select count(*) as n from crm_company where removed_at is null")).rows[0].n
  );
  for (const c of seen)
    assert.deepEqual(c.relationship, out.get(c.id.replace("company:", "")) ?? none(active), `relationship of ${c.id}`);
  assert.equal(
    seen.filter(c => c.relationship.level !== "none").length,
    active,
    "only the clients with a request in the window have a level"
  );
  assert.ok(seen.every(c => c.relationship.of === active));
  const a = out.get("2"),
    b = out.get("8");
  assert.equal(a.points, b.points, "client 2 and client 8 hold one request, one filled");
  assert.equal(a.place, b.place, "equal points, equal place");
});

test("R filter `levels` and sort `relationship` (by place)", async () => {
  const { out, active } = await relationshipOracle();
  const { rows: counted }: import("../../../db/database.ts").Rows<{ n: number }> = await db.query(
    "select count(*) as n from crm_company where removed_at is null"
  );
  const total = counted[0].n;
  let sum = 0;
  for (const level of SHAPES.relationshipLevels) {
    const a = await clients({ levels: [level], limit: 200 });
    sum += a.total;
    const want = level === "none" ? total - active : [...out.values()].filter(r => r.level === level).length;
    assert.equal(a.total, want, `levels [${level}]`);
    assert.ok(a.clients.every(c => c.relationship.level === level));
  }
  assert.equal(sum, total, "the five levels cover every client once");
  const two = await clients({ levels: ["top", "none"], limit: 1 });
  assert.equal(two.total, total - active + [...out.values()].filter(r => r.level === "top").length);
  assert.equal(
    (await clients({ levels: ["strong"], q: "planted" })).clients.every(c => c.relationship.level === "strong"),
    true
  );
  const asc = (await clients({ sort: "relationship", limit: 12 })).clients.map(c => c.relationship);
  const places = [...out.values()].map(r => r.place).sort((x, y) => x - y);
  assert.deepEqual(
    asc.slice(0, active).map(r => r.place),
    places,
    "best place first"
  );
  assert.ok(
    asc.slice(active).every(r => r.level === "none"),
    "no request: last"
  );
  const desc = (await clients({ sort: "relationship", dir: "desc", limit: 12 })).clients.map(c => c.relationship);
  assert.deepEqual(
    desc.slice(0, active).map(r => r.place),
    [...places].reverse(),
    "worst place first, with dir desc"
  );
  assert.ok(desc.slice(active).every(r => r.level === "none"));
  const p1 = await clients({ sort: "relationship", limit: 3, offset: 0 }),
    p2 = await clients({ sort: "relationship", limit: 3, offset: 3 });
  assert.equal(new Set([...p1.clients, ...p2.clients].map(c => c.id)).size, 6, "page 2 repeats nothing");
  assert.match(await refused(() => clients({ levels: ["gold"] })), /^invalid:levels$/);
  assert.match(await refused(() => clients({ levels: Array(6).fill("top") })), /^invalid:levels$/);
});

test("7 an action about a request of a client of the fake is in that client's activity and last contact, though it names no client", async () => {
  const {
    rows: [r]
  }: import("../../../db/database.ts").Rows<{ crmId: string; actionDate: string; companyId: string }> =
    await db.query(`select a.crm_id, a.action_date, o.company_id from crm_action a join crm_opportunity o on o.crm_id = a.about_id
    where a.about_kind = 'opportunity' and a.company_id is null and a.removed_at is null and a.crm_id::int < 900000 and o.company_id in (select crm_id from crm_company) order by a.crm_id::int limit 1`);
  assert.ok(r, "the fake holds an action about a request");
  const a = await client(`id=company:${r.companyId}`);
  assert.ok(
    a.activity.rows.some(x => x.id === r.crmId && x.about.kind === "opportunity"),
    "the action is in the activity"
  );
  assert.ok(a.client.lastContact.at >= r.actionDate, "the last contact is at least that action");
  const line = (await clients({ q: a.client.name, limit: 200 })).clients.find(c => c.id === `company:${r.companyId}`);
  assert.ok(line.lastContact >= r.actionDate && line.lastContactType !== null);
});

test("perf-start: rest true answers every line after the first page in ONE answer, the same lines and counts as the pages of 200; a wrong rest is refused", async () => {
  const Z = { limit: 200, sort: "lastContact", dir: "desc" };
  const first = await clients(Z);
  const rest = await clients({ ...Z, offset: first.clients.length, rest: true });
  assert.deepEqual([rest.available, rest.total, rest.offset], [true, first.total, first.clients.length]);
  assert.equal(first.clients.length + rest.clients.length, first.total, "the first page and the rest hold every line");
  const pages: unknown[] = [];
  for (let o = first.clients.length; o < first.total; o += 200)
    pages.push(...(await clients({ ...Z, offset: o })).clients);
  assert.deepEqual(rest.clients, pages, "the one answer equals the pages of 200, line by line and count by count");
  assert.equal((await clients({ ...Z, rest: false })).clients.length, 200, "rest false: the limit of the request");
  assert.equal(await refused(() => clients({ ...Z, rest: "yes" })), "invalid:rest");
});
