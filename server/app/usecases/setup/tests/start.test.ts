/* When the sample agency may still be written (start.ts mayAddSample), and what writes it (scripts/seed-sample.ts): opening a
   page or testing a service is no record, a need, a search, a person or a line copied from a CRM is one. And the parts an
   installation does without (skipPart), kept one beside the other. Invented data only.
   Makes a scratch database on the server DATABASE_URL names, and drops it at the end.
   Run: DATABASE_URL=... node --test server/app/usecases/setup/tests/start.test.ts */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import { seedSample } from "../../../../../scripts/seed-sample.ts";
import { clientRow, needRow, personRow, upsertSql } from "../../../crm-copy/contract-copy.ts";
import { createDatabase } from "../../../db/index.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { up as applyDatabaseSteps } from "../../../migrations/runner.ts";
import { MARK, mayAddSample, SETUP_KEY, setupDoc, skippedParts, skipPart } from "../start.ts";

const NAME = `ms_scratch_setup_start_t${process.pid}_${randomBytes(3).toString("hex")}`;
const admin = new pg.Client({ connectionString: testDatabaseUrl("postgres") });
const db = new pg.Client({ connectionString: testDatabaseUrl(NAME) });
/** a second person asking at the same time: a connection of its own */
const other = new pg.Client({ connectionString: testDatabaseUrl(NAME) });
/** the server's own way to the same database, which makes its transactions */
const server = createDatabase({ connectionString: testDatabaseUrl(NAME) });

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  await admin.connect();
  await admin.query(`create database ${NAME}`);
  await applyDatabaseSteps({ connectionString: testDatabaseUrl(NAME) });
  await db.connect();
  await other.connect();
});
after(async () => {
  await db.end();
  await other.end();
  await server.close();
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.end();
});
beforeEach(async () => {
  await db.query("truncate app_state, crm_person, crm_company, crm_contact, crm_opportunity");
});

const put = (key: string, value: object) =>
  db.query("insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'u1')", [key, JSON.stringify(value)]);
const count = async (table: string) => (await db.query(`select count(*)::int as n from ${table}`)).rows[0].n;
const REFUSED = { wrote: 0, why: "the database already holds the app's documents" };

test("opening New need and testing a service leave the choice open: the sample is written beside what they saved", async () => {
  await put("own/u1/ui.newneed", { v: 1, d: { text: "a draft" } });
  await put("own/u1/who", { email: "u1@example.com" });
  await put("own/u1/x.connections", { v: 1, d: {} });
  assert.equal(await mayAddSample(db), true);
  const r = await seedSample(db);
  assert.ok(r.wrote > 0, `wrote nothing: ${r.why}`);
  assert.equal(await count("crm_person"), r.people);
  const draft = await db.query("select value from app_state where key = 'own/u1/ui.newneed'");
  assert.deepEqual(draft.rows[0].value, { v: 1, d: { text: "a draft" } }, "the draft is as it was");
  const mark = await db.query("select 1 from app_state where key = $1", [MARK]);
  assert.equal(mark.rows.length, 1);
});

const PAGES: { [what: string]: [key: string, d: object] } = {
  "a need": ["x.needs", [{ need: "Own need", i: 0, seed: "" }]],
  "a search": ["x.searches", [{ name: "Own search", need: null }]],
  "a task": ["x.tasks", [{ t: "Call the client", s: "Own" }]],
  "a conversation": ["x.inbox", { c: { one: { who: "id:crm-1", msgs: [] } } }],
  "a sequence": ["x.sequences", { list: [{ id: "own", need: 0 }] }],
  "a person": ["data", { people: [{ id: "crm-1", name: "Invented Person" }] }],
  "a found person": ["x.found.0", { "found-1": { person: { name: "Invented Person" } } }]
};
for (const [what, [key, d]] of Object.entries(PAGES))
  test(`${what} of the installation's own: the sample is refused and nothing is written`, async () => {
    await put(key, { v: 1, d });
    assert.equal(await mayAddSample(db), false);
    assert.deepEqual(await seedSample(db), REFUSED);
    assert.equal(await count("app_state"), 1);
    assert.equal(await count("crm_person"), 0);
  });

const COPIED = {
  people: personRow(
    {
      id: "p1",
      name: "Ines Vandaal",
      headline: null,
      email: null,
      location: null,
      skills: [],
      positions: [],
      history: []
    },
    { connector: "fixture" }
  ),
  clients: clientRow({ id: "c1", name: "Invented Client", site: null, own: false }, { connector: "fixture" }),
  needs: needRow(
    { id: "n1", title: "Invented need", client: null, description: null, openedOn: null, owner: null, state: "open" },
    { connector: "fixture" }
  )
};
for (const object of ["people", "clients", "needs"] as const)
  test(`one line of ${object} copied from another CRM: the sample is refused and nothing is written`, async () => {
    await db.query(upsertSql(object), [JSON.stringify([COPIED[object]])]);
    assert.equal(await mayAddSample(db), false);
    assert.deepEqual(await seedSample(db), REFUSED);
    assert.equal(await count("app_state"), 0);
  });

test("a sample whose records were emptied by hand is not written again while its mark is there", async () => {
  assert.ok((await seedSample(db)).wrote > 0);
  assert.deepEqual(await seedSample(db), REFUSED);
  await db.query("delete from app_state where key <> $1", [MARK]);
  await db.query("truncate crm_person, crm_company, crm_contact, crm_opportunity");
  assert.deepEqual(await seedSample(db), REFUSED);
  assert.equal(await count("app_state"), 1);
});

test("a database without the table of the documents: the command makes it and writes", async () => {
  await db.query("drop table app_state");
  assert.equal(await mayAddSample(db), true, "a table that is not there holds nothing");
  assert.ok((await seedSample(db)).wrote > 0);
});

test("two at once: one writes the sample, the other says why it did not", async () => {
  const both = await Promise.all([seedSample(db), seedSample(other)]);
  const [wrote, refused] = both.sort((a, b) => b.wrote - a.wrote);
  assert.ok(wrote.wrote > 0);
  assert.deepEqual(refused, REFUSED);
  assert.equal(await count("crm_person"), wrote.people);
});

test("the sample's day is the day in the time zone of the sending hours: 23:30 UTC on 14 March is the 15th there", async () => {
  await seedSample(db, { now: new Date("2027-03-14T23:30:00Z") });
  const { rows } = await db.query("select value->'d'->0->>'closes' as closes from app_state where key = 'x.needs'");
  /* the need closes ten days after the sample's own day: the 24th if the day were counted in UTC */
  assert.equal(rows[0].closes, "25 March");
});

const NOON = new Date("2026-03-02T12:00:00.000Z");
const LATER = new Date("2026-03-03T12:00:00.000Z");
const setupRow = async () => (await db.query("select value from app_state where key = $1", [SETUP_KEY])).rows[0]?.value;

test("nothing skipped: no part, and reading writes no row", async () => {
  assert.deepEqual(await skippedParts(server), []);
  assert.equal(await count("app_state"), 0);
});

test("two parts skipped one after the other: both are kept, each with who and when", async () => {
  await skipPart(server, { part: "ai-steps", by: "u1", now: NOON });
  assert.deepEqual(await skippedParts(server), ["ai-steps"]);
  await skipPart(server, { part: "crm", by: "u2", now: LATER });
  assert.deepEqual(await skippedParts(server), ["crm", "ai-steps"]);
  assert.deepEqual(await setupRow(), {
    skipped: { "ai-steps": { by: "u1", at: NOON.toISOString() }, crm: { by: "u2", at: LATER.toISOString() } }
  });
});

test("two parts skipped at once, on an installation that skipped none: both are kept", async () => {
  await Promise.all([
    skipPart(server, { part: "crm", by: "u1", now: NOON }),
    skipPart(server, { part: "ai-steps", by: "u1", now: NOON })
  ]);
  assert.deepEqual(await skippedParts(server), ["crm", "ai-steps"]);
});

const DAMAGED: { [what: string]: object } = {
  "a part that cannot be skipped": { skipped: { messaging: { by: "u1", at: NOON.toISOString() } } },
  "a day that is none": { skipped: { crm: { by: "u1", at: "yesterday" } } },
  "another document": { v: 1, d: ["crm"] }
};
for (const [what, value] of Object.entries(DAMAGED))
  test(`a row of another shape (${what}) skips nothing, and the next skip replaces it whole`, async () => {
    await put(SETUP_KEY, value);
    assert.deepEqual(await skippedParts(server), []);
    await skipPart(server, { part: "crm", by: "u1", now: NOON });
    const row = await setupRow();
    assert.deepEqual(row, { skipped: { crm: { by: "u1", at: NOON.toISOString() } } });
    assert.equal(setupDoc.safeParse(row).success, true);
  });

test("a skip is no record: the sample can still be added", async () => {
  await skipPart(server, { part: "crm", by: "u1", now: NOON });
  assert.equal(await mayAddSample(server), true);
});
