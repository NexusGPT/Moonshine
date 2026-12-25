// node --test people.test.ts : POST /api/v3/copy/people (paging, sort, views, find, filters, facets)
// on the world of 25,000 invented people. The oracles are plain SQL or plain JavaScript over the stored lines, not the code under test.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { captureConsole } from "../../tests/scratch-db.ts";
import { PLANT } from "../../tests/fake-crm.ts";
import { skillsOf } from "../../../../../src/contracts/crm-connector.ts";
import { CANDIDATE_STATE, RESOURCE_STATE } from "../../../../../src/contracts/crm-connector.ts";
import { plain } from "../../common.ts";
import { enterWorld, WORLD } from "./_world.ts";
import { call, BASE, assertShape, allKeys, textOf, SHAPES } from "./_call.ts";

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
const people = body => call(db, "POST", `${BASE}/people`, { body });
const direct = async (where: string, params: unknown[] = []) => {
  const { rows }: import("../../../db/database.ts").Rows<{ n: number }> = await db.query(
    `select count(*) as n from crm_person where ${where}`,
    params
  );
  return rows[0].n;
};
const idsOf = a => a.people.map(p => p.id);

test("2 a page has the keys of the shapes file; a line holds no mail, no phone, no date of birth, no civility, no picture, no raw record", async () => {
  const a = await people({});
  assertShape(assert, a, "peoplePage");
  assert.deepEqual([a.mode, a.available, a.offset, a.limit, a.people.length], ["real", true, 0, 50, 50]);
  assert.ok(typeof a.tookMs === "number" && a.tookMs >= 0);
  for (const p of a.people) assertShape(assert, p, "personLine", p.id);
  const text = textOf(a.people),
    keys = allKeys(a.people);
  for (const k of SHAPES["personLine.forbidden"]) assert.ok(!keys.has(k), `the key ${k} is in a line`);
  assert.ok(!text.includes("@") && !text.includes(PLANT.mailDomain), "a mail is in a line");
  assert.ok(!/\+99\d/.test(text), "a phone is in a line");
  assert.ok(
    !text.includes(PLANT.dateOfBirthPrefix) && !text.includes(PLANT.thumbnailPart),
    "a date of birth or a picture is in a line"
  );
  const c = a.people.find(p => p.kind === "candidate"),
    r = (await people({ view: "consultants", limit: 3 })).people[0];
  assert.deepEqual([c.id.startsWith("candidate:"), r.id.startsWith("resource:"), r.kind], [true, true, "consultant"]);
  assert.ok(
    c.state &&
      typeof c.state.label === "string" &&
      c.experience &&
      c.owner &&
      typeof c.owner.name === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(c.since)
  );
  assert.equal(c.short, `${c.name.split(" ")[0]} ${c.name.split(" ")[1][0]}.`);
});

test("2 the labels come from codes.ts: state by kind, availability of a consultant is a day", async () => {
  const cand = (await people({ kind: "candidate", limit: 200 })).people,
    res = (await people({ kind: "consultant", limit: 200 })).people;
  for (const p of cand) assert.equal(p.state.label, CANDIDATE_STATE[p.state.code] ?? null);
  for (const p of res) {
    assert.equal(p.state.label, RESOURCE_STATE[p.state.code] ?? null);
    assert.ok(p.availability === null || typeof p.availability === "string");
  }
  assert.ok(
    cand.every(p => p.doNotContact === (p.state.code === 5)),
    "doNotContact is state 5 of a candidate"
  );
});

test("2 total is the direct count of the same filter; someone the CRM no longer lists is in no list, no search and no count unless they are asked for", async () => {
  assert.equal((await people({})).total, await direct("removed_at is null"), "nobody asked for them");
  assert.equal((await people({ removed: "with" })).total, await direct("true"));
  const { rows: gone }: import("../../../db/database.ts").Rows<{ id: string; name: string }> = await db.query(
    "select id, name_search as name from crm_person where removed_at is not null"
  );
  for (const g of gone) {
    assert.ok(!idsOf(await people({ q: g.name, limit: 200 })).includes(g.id), "a search does not find them");
    assert.ok(idsOf(await people({ q: g.name, limit: 200, removed: "with" })).includes(g.id));
  }
  const without = await people({ removed: "without", limit: 200 });
  assert.equal(without.total, await direct("removed_at is null"));
  assert.ok(without.people.every(p => p.removedAt === null));
  const only = await people({ removed: "only" });
  assert.deepEqual(idsOf(only).sort(), [...WORLD.removedPeople].sort());
  assert.ok(only.people.every(p => typeof p.removedAt === "string"));
  assert.equal(
    (await people({ removed: "without", view: "consultants" })).total,
    await direct("kind = 'resource' and removed_at is null")
  );
  assert.equal(
    (await people({ kind: "candidate", removed: "without" })).total,
    await direct("kind = 'candidate' and removed_at is null")
  );
  assert.equal(
    (await people({ states: [0, 1], removed: "without" })).total,
    await direct("state in (0, 1) and removed_at is null")
  );
  assert.equal((await people({ limit: 0 })).people.length, 0, "limit 0 answers the count only");
  assert.equal((await people({ limit: 0, offset: 40000 })).total, await direct("removed_at is null"));
});

test("2 paging: pages of 50 repeat no line, whatever the sort; the order is the sort's, with the id as the last tie-break", async () => {
  const oracle = {
    updated: "crm_updated_at desc nulls last, id",
    name: "name_search, id",
    state: "state nulls last, id",
    town: "town nulls last, id",
    experience: "experience nulls last, id"
  };
  for (const [sort, order] of Object.entries(oracle)) {
    const dir = sort === "updated" ? "desc" : "asc";
    const pages = [
      await people({ sort, dir, offset: 0, limit: 50, removed: "without" }),
      await people({ sort, dir, offset: 50, limit: 50, removed: "without" })
    ];
    const ids = [...idsOf(pages[0]), ...idsOf(pages[1])];
    assert.equal(new Set(ids).size, 100, `${sort}: page 2 repeats a line of page 1`);
    const { rows } = await db.query(`select id from crm_person where removed_at is null order by ${order} limit 100`);
    assert.deepEqual(
      ids,
      rows.map(r => r.id),
      `${sort}: the order differs from the direct query`
    );
  }
  for (const sort of ["owner", "availability", "relevance"]) {
    const a = await people({ sort, offset: 0, limit: 100 }),
      b = await people({ sort, offset: 100, limit: 100 });
    assert.equal(new Set([...idsOf(a), ...idsOf(b)]).size, 200, `${sort}: a line is repeated`);
  }
  const desc = await people({ sort: "name", dir: "desc", limit: 3, removed: "without" });
  const { rows } = await db.query(
    "select id from crm_person where removed_at is null order by name_search desc, id limit 3"
  );
  assert.deepEqual(
    idsOf(desc),
    rows.map(r => r.id)
  );
  assert.deepEqual(
    idsOf(await people({ offset: 24990, limit: 50, removed: "without" })).length,
    7,
    "the last page holds what is left"
  );
  assert.equal((await people({ offset: 99999 })).people.length, 0);
});

test("2 views: the consultants, the bench, the free ones, the ones not contacted; counts of each view with counts:true", async () => {
  assert.equal(
    (await people({ view: "consultants", removed: "without" })).total,
    await direct("kind = 'resource' and removed_at is null")
  );
  assert.equal(
    (await people({ view: "bench", removed: "without" })).total,
    await direct("kind = 'resource' and state = 1 and removed_at is null")
  );
  const dayMs = 24 * 3600 * 1000,
    today = Date.parse(new Date().toISOString().slice(0, 10));
  const {
    rows
  }: import("../../../db/database.ts").Rows<{
    id: string;
    availability: string | null;
    realAvailability: string | null;
  }> = await db.query(
    "select id, availability, real_availability from crm_person where kind = 'resource' and removed_at is null"
  );
  const free = within =>
    rows
      .filter(r => {
        const d = r.realAvailability ?? r.availability ?? "";
        return /^\d{4}-\d{2}-\d{2}$/.test(d) && Date.parse(d) >= today && Date.parse(d) <= today + within * dayMs;
      })
      .map(r => r.id)
      .sort();
  const f60 = await people({ view: "free60", removed: "without", limit: 200 });
  assert.deepEqual(idsOf(f60).sort(), free(60), "free60 differs from the direct reading of the dates");
  assert.ok(
    idsOf(f60).includes(WORLD.freeSoon) &&
      !idsOf(f60).includes(WORLD.freeLater) &&
      !idsOf(f60).includes(WORLD.freeNoDate)
  );
  assert.ok(f60.people.every(p => p.kind === "consultant"));
  const wide = await people({ view: "free60", withinDays: 365, removed: "without", limit: 1 });
  assert.equal(wide.total, free(365).length, "a wider window");
  assert.deepEqual(
    idsOf(
      await people({ view: "free60", withinDays: 365, ids: [WORLD.freeLater, WORLD.freeSoon, WORLD.freeNoDate] })
    ).sort(),
    [WORLD.freeLater, WORLD.freeSoon].sort(),
    "100 days is inside 365, no date is never in"
  );
  const except = ["candidate:1", "candidate:2", "resource:1"];
  const nc = await people({ view: "notcontacted", exceptIds: except, removed: "without" });
  assert.equal(nc.total, (await direct("removed_at is null")) - 3);
  const v = await people({ counts: true, exceptIds: except, limit: 1 });
  assertShape(assert, v.views, "views", "views");
  assert.deepEqual(v.views, {
    all: await direct("removed_at is null"),
    consultants: await direct("kind = 'resource' and removed_at is null"),
    bench: await direct("kind = 'resource' and state = 1 and removed_at is null"),
    free60: f60.total,
    notcontacted: (await direct("removed_at is null")) - 3
  });
  assert.equal((await people({ limit: 1 })).views, undefined, "views are asked for");
});

test("2 ids and exceptIds", async () => {
  const ids = ["candidate:5", "resource:7", "candidate:999999"];
  assert.deepEqual(idsOf(await people({ ids })), ["candidate:5"]);
  const a = await people({ ids, removed: "with" });
  assert.deepEqual(
    idsOf(a).sort(),
    ["candidate:5", "resource:7"],
    "the people of a need: a removed line is in the answer, an unknown id is not"
  );
  assert.equal(
    (await people({ exceptIds: ["candidate:5"], removed: "without" })).total,
    (await direct("removed_at is null")) - 1
  );
});

test("3 find: the planted person is found by a part of the name, by the skill word, by two words in any order", async () => {
  const want = "candidate:777";
  for (const q of [
    "quill",
    "quillon",
    "zymurg",
    "zymurgeon",
    `${PLANT.nameFirst} ${PLANT.nameLast}`,
    `${PLANT.nameLast} ${PLANT.nameFirst}`,
    "QUILLON zymurgeon",
    "Quíllon",
    PLANT.skillWord,
    "zymurgyx",
    `quill ${PLANT.skillWord}`,
    `${PLANT.skillWord} zymurg`
  ]) {
    const a = await people({ q, removed: "without" });
    assert.ok(idsOf(a).includes(want), `"${q}" does not find the planted person (${a.total} found)`);
  }
  const exact = await people({ q: PLANT.skillWord });
  assert.deepEqual([exact.total, idsOf(exact)], [1, [want]]);
  const two = await people({ q: "zymurgeon nosuchword" });
  assert.deepEqual([two.total, two.people.length], [0, 0], "every word must match");
});

test("3 find: the total is the direct count of the same words; a word is a part of the name or the start of a word of the search column", async () => {
  for (const q of ["kelvorix", "kelvorix dramuth", "zel", "invent"]) {
    const words = plain(q).split(" ");
    const sql = words
      .map((_, i) => `(name_search like '%' || $${i + 1} || '%' or search @@ to_tsquery('simple', $${i + 1} || ':*'))`)
      .join(" and ");
    const a = await people({ q, removed: "without", limit: 1 });
    assert.equal(a.total, await direct(`removed_at is null and ${sql}`, words), `q "${q}"`);
    assert.ok(a.total > 0, `"${q}" finds nobody: the oracle is empty too`);
  }
});

test("3 find: a name that starts with the text comes first (order relevance); the text is only data", async () => {
  const a = await people({ q: "zel", sort: "relevance", limit: 200, removed: "without" });
  const starts = p => {
    const n = plain(p.name);
    return n.startsWith("zel") || n.includes(" zel");
  };
  const flags = a.people.map(starts);
  assert.ok(flags[0], "the first line starts with the text");
  const cut = flags.indexOf(false);
  assert.ok(
    cut === -1 || !flags.slice(cut).includes(true),
    "a line that starts with the text comes after one that does not"
  );
  for (const q of [
    "a'b",
    "100%",
    "x_y",
    "back\\slash",
    "a & b | !c",
    "( ) ::",
    "quill:*",
    "'; drop table crm_person; --",
    "名前",
    "é",
    "+++",
    "   "
  ]) {
    const r = await people({ q }),
      n = await direct("true");
    assert.ok(Array.isArray(r.people) && r.available === true && r.total <= n, `q ${JSON.stringify(q)} broke the find`);
  }
  assert.equal((await db.query("select to_regclass('crm_person') as t")).rows[0].t, "crm_person");
  assert.equal((await people({ q: "   " })).total, await direct("removed_at is null"), "a blank text is no find");
});

test("4 filters: states, kind, skills (every one), towns (one of), owners, clients, each equal to its direct count", async () => {
  const {
    rows: all
  }: import("../../../db/database.ts").Rows<{
    id: string;
    kind: string;
    state: number | null;
    town: string | null;
    skills: string | null;
    tools: unknown;
    m: string | null;
  }> = await db.query(
    "select id, kind, state, town, skills, tools, main_manager_id as m, removed_at from crm_person where removed_at is null"
  );
  const keysOf = r => new Set(skillsOf({ skills: r.skills, tools: r.tools }).map(s => plain(s)));
  const total = async b => (await people({ ...b, removed: "without", limit: 1 })).total;
  assert.equal(await total({ skills: ["kelvorix"] }), all.filter(r => keysOf(r).has("kelvorix")).length);
  assert.equal(
    await total({ skills: ["Kelvorix", "dramuth"] }),
    all.filter(r => keysOf(r).has("kelvorix") && keysOf(r).has("dramuth")).length
  );
  assert.equal(await total({ skills: ["kelv"] }), 0, "a skill is held whole, not by a part");
  const towns: (string | null)[] = ["Fakeville", "Sampleton"];
  assert.equal(await total({ towns }), all.filter(r => towns.includes(r.town)).length);
  const owners: (string | null)[] = ["3", "4"];
  assert.equal(await total({ owners }), all.filter(r => owners.includes(r.m)).length);
  assert.equal(
    await total({ kind: "consultant", states: [1] }),
    all.filter(r => r.kind === "resource" && r.state === 1).length
  );
  const states: (number | null)[] = [0, 1, 2];
  const three = await total({ kind: "candidate", states, towns, skills: ["tenfolk"] });
  assert.equal(
    three,
    all.filter(
      r => r.kind === "candidate" && states.includes(r.state) && towns.includes(r.town) && keysOf(r).has("tenfolk")
    ).length
  );
  const byClient = await people({ clients: [`company:${WORLD.bigClient}`], removed: "without", limit: 200 });
  assert.equal(byClient.total, WORLD.bigProposals, "the people proposed to a need of the client");
  assert.equal(
    (await people({ clients: [WORLD.bigClient], removed: "without", limit: 1 })).total,
    WORLD.bigProposals,
    "a bare number is a client too"
  );
  const sum = (await Promise.all(["candidate", "consultant"].map(kind => total({ kind })))).reduce((a, b) => a + b, 0);
  assert.equal(sum, await total({}), "a filter and its opposite add up to the total");
});

test("4 facets: each count equals the direct count among the lines found; at most 30; sorted by count; narrowed by facetQ", async () => {
  const a = await people({ facets: ["state", "skill", "town", "owner"], removed: "without", limit: 1 });
  assertShape(assert, a.facets, "facets", "facets");
  const all = (
    await db.query(
      "select id, kind, state, town, skills, tools, main_manager_id as m from crm_person where removed_at is null"
    )
  ).rows;
  const skillCount = new Map();
  for (const r of all)
    for (const k of new Set(skillsOf({ skills: r.skills, tools: r.tools }).map(s => plain(s))))
      skillCount.set(k, (skillCount.get(k) ?? 0) + 1);
  assert.ok(a.facets.skill.length > 0 && a.facets.skill.length <= 30);
  for (const s of a.facets.skill) assert.equal(s.n, skillCount.get(plain(s.v)), `skill ${s.v}`);
  assert.deepEqual(
    a.facets.skill.map(s => s.n),
    [...a.facets.skill.map(s => s.n)].sort((x, y) => y - x)
  );
  assert.equal(
    a.facets.skill[0].n,
    [...skillCount.values()].sort((x, y) => y - x)[0],
    "the first skill is the most frequent"
  );
  for (const t of a.facets.town) assert.equal(t.n, all.filter(r => r.town === t.v).length, `town ${t.v}`);
  assert.equal(
    a.facets.town.reduce((n, t) => n + t.n, 0),
    all.length,
    "the towns add up to the lines found"
  );
  for (const o of a.facets.owner) {
    assert.equal(o.n, all.filter(r => r.m === o.id).length);
    assert.ok(typeof o.name === "string");
  }
  assert.equal(
    a.facets.owner.reduce((n, o) => n + o.n, 0),
    all.length
  );
  for (const s of a.facets.state) assert.equal(s.n, all.filter(r => r.state === s.code).length, `state ${s.code}`);
  assert.equal(
    a.facets.state.reduce((n, s) => n + s.n, 0),
    all.length
  );
  const narrow = await people({ facets: ["skill"], facetQ: "kelv", removed: "without", limit: 1 });
  assert.ok(
    narrow.facets.skill.length > 0 && narrow.facets.skill.every(s => plain(s.v).includes("kelv")),
    "facetQ narrows the skills"
  );
  assert.deepEqual(
    Object.keys((await people({ facets: ["town"], limit: 1 })).facets),
    ["town"],
    "only the asked facets"
  );
  const res = await people({ facets: ["state"], kind: "consultant", removed: "without", limit: 1 });
  for (const s of res.facets.state)
    assert.equal(s.label, RESOURCE_STATE[s.code] ?? null, "the labels of the consultants' list");
  assert.equal(
    res.facets.state.reduce((n, s) => n + s.n, 0),
    await direct("kind = 'resource' and removed_at is null")
  );
  const found = await people({ facets: ["skill", "town"], q: PLANT.skillWord, removed: "without", limit: 1 });
  assert.equal(
    found.facets.town.reduce((n, t) => n + t.n, 0),
    1,
    "facets are counted over the lines found by the find"
  );
});
