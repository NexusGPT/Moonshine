/* Clearing the sample (clear-sample.ts) in the CRM copy's tables: every line of the sample and its mark go, a line of another
   CRM and what a person made stay as they were, and it is all or nothing. Invented data only.
   Makes a scratch database on the server DATABASE_URL names, and drops it at the end.
   Run: DATABASE_URL=... node --test server/app/usecases/setup/tests/clear-sample-copy.test.ts */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import { createSample } from "../../../../../connectors/crm/sample/index.ts";
import { seedSample } from "../../../../../scripts/seed-sample.ts";
import { loadConnector } from "../../../../connectors/registry.ts";
import { loadSettings } from "../../../../settings/load.ts";
import { clientRow, createContractCopy, needRow, personRow, upsertSql } from "../../../crm-copy/contract-copy.ts";
import { readStatus } from "../../../crm-copy/read/status.ts";
import { COPY_TABLES } from "../../../crm-copy/schema.ts";
import { SAMPLE_CONNECTOR } from "../../../crm-copy/sources.ts";
import type { Database } from "../../../db/database.ts";
import { createDatabase } from "../../../db/index.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { heldIndexes, indexFor } from "../../../match/store.ts";
import { up as applyDatabaseSteps } from "../../../migrations/runner.ts";
import { clearSample } from "../clear-sample.ts";
import { CLEARED_BY, MARK, mayAddSample, sampleChosen } from "../start.ts";

const NAME = `ms_scratch_clear_copy_t${process.pid}_${randomBytes(3).toString("hex")}`;
const admin = new pg.Client({ connectionString: testDatabaseUrl("postgres") });
const raw = new pg.Client({ connectionString: testDatabaseUrl(NAME) });
const db = createDatabase({ connectionString: testDatabaseUrl(NAME) });

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  await admin.connect();
  await admin.query(`create database ${NAME}`);
  await applyDatabaseSteps({ connectionString: testDatabaseUrl(NAME) });
  await raw.connect();
});
after(async () => {
  await raw.end();
  await db.close();
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.end();
});
beforeEach(async () => {
  await raw.query(`truncate app_state, ${COPY_TABLES.join(", ")}`);
});

/** Every row of every table the clearing may touch, whole. */
async function everything() {
  const all: { [table: string]: string[] } = {};
  for (const table of ["app_state", ...COPY_TABLES]) {
    const { rows } = await raw.query(`select to_jsonb(t)::text as line from ${table} t order by 1`);
    all[table] = rows.map(r => r.line);
  }
  return all;
}
const counted = async () =>
  Object.fromEntries(Object.entries(await everything()).map(([table, lines]) => [table, lines.length]));
/** The documents that hold something: those the clearing left empty say so. */
const held = async () =>
  (
    await raw.query("select key from app_state where updated_by is distinct from $1 order by key", [CLEARED_BY])
  ).rows.map(r => r.key);
const NOTHING = Object.fromEntries(COPY_TABLES.map(t => [t, 0]));

async function nothingLeft() {
  assert.deepEqual(await held(), []);
  const { app_state, ...copy } = await counted();
  assert.deepEqual(copy, NOTHING);
}

const run = (id: string, connector: string) =>
  raw.query(
    `insert into crm_sync_run (id, kind, state, ended_at, progress) values ($1, 'manual', 'done', now(), $2::jsonb)`,
    [id, JSON.stringify({ engine: "connector", connector, objects: {} })]
  );
const failedLine = (run: string) =>
  raw.query("insert into crm_sync_error (run_id, object, crm_id, code) values ($1, 'people', 'x1', 'internal')", [run]);
/** The sample, and one line of its own in each table the seed leaves empty. */
async function sampleEverywhere() {
  assert.ok((await seedSample(raw)).wrote > 0);
  await raw.query(
    `insert into crm_positioning (crm_id, person_id, raw) values ('sample-pos', 'candidate:roster-1', '{"connector":"sample"}')`
  );
  await raw.query(
    `insert into crm_action (crm_id, about_kind, about_id, raw) values ('sample-act', 'candidate', 'roster-1', '{"connector":"sample"}')`
  );
  await run("sample-run", SAMPLE_CONNECTOR);
  await failedLine("sample-run");
}

test("the sample alone: no line is left in any table of the copy, nor the mark, and its services refuse at once", async () => {
  await sampleEverywhere();
  const crm = await loadConnector("crm", "sample", { settings: loadSettings(), db, env: {} });
  assert.ok((await crm.connector.listPeople({})).items.length > 0);
  for (const [table, n] of Object.entries(await counted())) assert.ok(n > 0, `${table} holds the sample`);

  await clearSample(db, "u-inv");
  await nothingLeft();
  assert.equal(await sampleChosen(db), false);
  await assert.rejects(crm.connector.listPeople({}), { code: "not-connected" });

  assert.equal(await mayAddSample(db), true, "as on an installation that started empty");
  const again = await seedSample(raw);
  assert.ok(again.wrote > 0 && (again.people ?? 0) > 0, "and it comes back whole");
});

test("a sample whose people were hidden by another CRM's copy goes too", async () => {
  await sampleEverywhere();
  for (const table of ["crm_person", "crm_company", "crm_contact", "crm_opportunity"])
    await raw.query(`update ${table} set removed_at = now()`);
  await clearSample(db, "u-inv");
  await nothingLeft();
});

test("only the mark and the copied lines left, its documents emptied by hand before: they go", async () => {
  await sampleEverywhere();
  await raw.query("delete from app_state where key <> $1", [MARK]);
  assert.deepEqual(await clearSample(db, "u-inv"), { cleared: 0 });
  await nothingLeft();
});

const PERSON = { headline: null, email: null, location: null, skills: [], positions: [], history: [] };
/** What a person made and what other CRMs brought. One line names its CRM, one names none, and one took the id of a sample client. */
async function own() {
  const put = (key: string, value: object) =>
    raw.query("insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'u1')", [
      key,
      JSON.stringify(value)
    ]);
  await put("own/u1/ui.newneed", { v: 1, d: { text: "a draft" } });
  await put("@server/setup", { skipped: {} });
  await put("@server/person-linkedin.candidate:own-1", { url: "invented" });
  await put("@server/crm-doubles.l.0123456789abcdef01234567.candidate-own-1", { copy: "candidate:own-1" });
  await raw.query(upsertSql("people"), [
    JSON.stringify([personRow({ ...PERSON, id: "own-1", name: "Ines Vandaal" }, { connector: "fixture" })])
  ]);
  await raw.query("insert into crm_person (id, kind, crm_id) values ('resource:7', 'resource', '7')");
  /* the copy writes over no line of another connector now (sources.ts); an older one did */
  await raw.query("delete from crm_company where crm_id = 'client-brivane'");
  await raw.query(upsertSql("clients"), [
    JSON.stringify([
      clientRow({ id: "client-brivane", name: "Invented Client", site: null, own: false }, { connector: "fixture" })
    ])
  ]);
  await raw.query(upsertSql("needs"), [
    JSON.stringify([
      needRow(
        {
          id: "own-n1",
          title: "Invented need",
          client: null,
          description: null,
          openedOn: null,
          owner: null,
          state: "open"
        },
        { connector: "fixture" }
      )
    ])
  ]);
  await raw.query("insert into crm_contact (crm_id, company_id) values ('own-k1', 'client-brivane')");
  await raw.query("insert into crm_positioning (crm_id, person_id) values ('own-p1', 'resource:7')");
  /* a CRM's own field named "sample" does not make a line the sample's */
  await raw.query(
    `insert into crm_action (crm_id, about_kind, about_id, raw) values ('own-a1', 'resource', '7', '{"sample":true}')`
  );
  await run("own-run", "fixture");
  await failedLine("own-run");
}
/** The own need beside the sample's, in the document they share. */
const OWN_NEED = { need: "Own need", uid: "own1", seed: "", cr: { ids: ["n1"], so: ["n1"] } };
const withOwnNeed = async () => {
  await raw.query(
    `update app_state set value = jsonb_set(value, '{d}', (value->'d') || $1::jsonb), updated_by = 'u1' where key = 'x.needs'`,
    [JSON.stringify([{ ...OWN_NEED, i: 1 }])]
  );
  /* a person's own criterion is kept in the document that holds the texts of the sample's */
  await raw.query(
    `update app_state set value = jsonb_set(value, '{d,_add}', '[{"id":"n1","name":"Own criterion"}]'), updated_by = 'u1' where key = 'x.spec'`
  );
  await raw.query("update app_state set updated_by = 'u1' where key = 'x.model'");
};

test("the sample beside a need of their own and lines of other CRMs: those stay exactly as they were", async () => {
  await sampleEverywhere();
  const seeded = await everything();
  await own();
  const both = await everything();
  await withOwnNeed();
  await clearSample(db, "u-inv");
  const left = await everything();

  for (const table of COPY_TABLES) {
    const was = new Set(seeded[table]);
    assert.deepEqual(
      left[table],
      both[table].filter(line => !was.has(line)),
      table
    );
    assert.ok(left[table].length > 0, `${table} holds a line of theirs`);
  }
  const { rows } = await raw.query("select key, value from app_state where updated_by <> $1 order by key", [
    CLEARED_BY
  ]);
  const docs = new Map(rows.map(r => [r.key, r.value]));
  assert.deepEqual(
    [...docs.keys()].sort(),
    [
      "@server/crm-doubles.l.0123456789abcdef01234567.candidate-own-1",
      "@server/person-linkedin.candidate:own-1",
      "@server/setup",
      "own/u1/ui.newneed",
      "x.needs",
      "x.spec"
    ].sort()
  );
  assert.deepEqual(docs.get("x.needs").d, [{ ...OWN_NEED, i: 0 }]);
  assert.deepEqual(docs.get("x.spec").d, { _add: [{ id: "n1", name: "Own criterion" }] });
  assert.equal(await mayAddSample(db), false);
});

test("a pair or a link of a searched person with a sample person goes with that person; an answer a recruiter gave stays", async () => {
  await sampleEverywhere();
  const { rows } = await raw.query("select id from crm_person order by id limit 1");
  const at = "0123456789abcdef01234567.candidate-roster-1";
  for (const type of ["l", "p", "d"])
    await raw.query("insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'u1')", [
      `@server/crm-doubles.${type}.${at}`,
      JSON.stringify({ copy: rows[0].id })
    ]);
  await clearSample(db, "u-inv");
  assert.deepEqual(await held(), [`@server/crm-doubles.d.${at}`]);
});

test("a failure half-way: every table is as it was, and the sample's services still answer", async () => {
  await sampleEverywhere();
  await own();
  const was = await everything();
  /** the last statement is the one that fails, whichever it is */
  let asked = 0,
    failAt = Infinity;
  const failing: Pick<Database, "transaction"> = {
    transaction: fn =>
      db.transaction(tx =>
        fn({
          query: (text, params) => {
            if (++asked === failAt) throw new Error("invented failure");
            return tx.query(text, params);
          }
        })
      )
  };
  const all = await raw.query("select count(*)::int as n from app_state");
  assert.ok(all.rows[0].n > 0);
  /* each statement in turn, until a clearing passes with none refused */
  for (failAt = 1; ; failAt++) {
    asked = 0;
    const failed = await clearSample(failing, "u-inv").then(
      () => false,
      () => true
    );
    if (!failed) break;
    assert.deepEqual(await everything(), was, `statement ${failAt}`);
    assert.equal(await sampleChosen(db), true);
  }
  assert.ok(failAt > 10, `${failAt - 1} statements were refused in turn`);
  assert.equal(await sampleChosen(db), false);
});

test("a copy of the sample under way: it ends, and writes no line back", async () => {
  await seedSample(raw);
  const copy = createContractCopy({ db, connector: createSample(), name: SAMPLE_CONNECTOR, log: () => {} });
  const started = await copy.start({ autorun: false });
  assert.ok(started.started);
  await copy.runLoop(started.id, { maxSteps: 1 });
  await clearSample(db, "u-inv");
  assert.equal((await copy.runLoop(started.id)).ended, true);
  await nothingLeft();
});

test("what the server keeps in memory of the copy is counted again, without a new copy", async () => {
  await sampleEverywhere();
  await run("own-run", "fixture"); /* the last run is another CRM's: clearing leaves the copy at the same version */
  await raw.query("update crm_sync_run set heartbeat_at = now() + interval '1 minute' where id = 'own-run'");
  const people = async () => (await readStatus(db)).counts.candidate;
  assert.ok((await people()) > 0);
  await indexFor(db, { wait: true, log: () => {} });
  assert.equal(heldIndexes().held, 1);
  await clearSample(db, "u-inv");
  assert.equal(await people(), 0);
  assert.equal(heldIndexes().held, 0);
});
