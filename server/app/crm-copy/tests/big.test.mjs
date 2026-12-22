// people and a scratch Postgres database (app_crm_scratch_<pid>, dropped at the end). One state runs through the four tests, in order.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createFakeCrm } from "./fake-crm.mjs";
import { makeScratch, loadEngine, captureConsole } from "./scratch-db.mjs";
import { copyCounts, engineOf, fullRun, OBJECTS } from "./_helpers.mjs";

const { createSyncEngine } = await loadEngine("run.mjs");
const cap = captureConsole();
/** @type {import("./scratch-db.mjs").Scratch} */
let scratch;
/** @type {import("../schema.mjs").Database} */
let db;
/** @type {import("./fake-crm.mjs").FakeCrm} */
let fake;
/** @type {ReturnType<typeof createSyncEngine>} */
let engine;
const t0 = {};

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  fake = createFakeCrm({
    seed: 11
  }); /* 24,464 candidates + 536 consultants = 25,000 people; 1,624 clients; 10,191 contacts; 995 needs; 1,614 positionings; 7,091 actions */
  engine = engineOf(createSyncEngine, db, fake);
});
after(async () => {
  cap.restore();
  if (scratch) await scratch.drop();
});

test("T1 first run on 25,000 people: every count in the copy equals the fake's total", async () => {
  assert.equal(fake.totals().candidate + fake.totals().resource, 25000);
  const started = performance.now();
  const end = await fullRun(engine, "first");
  const secs = (performance.now() - started) / 1000;
  assert.equal(end.state, "done");
  const want = fake.totals(),
    got = await copyCounts(db);
  for (const o of OBJECTS) assert.equal(got[o], want[o], `${o}: the copy holds ${got[o]}, the fake has ${want[o]}`);
  const lines = OBJECTS.reduce((n, o) => n + want[o], 0);
  /** @type {import("../../db/database.mjs").Rows<{ progress: import("../run-state.mjs").Progress, state: string }>} */
  const {
    rows: [run]
  } = await db.query("select progress, state from crm_sync_run where id = $1", [end.id]);
  assert.ok(
    run.progress.speed && run.progress.speed.peoplePerMinute > 0 && run.progress.speed.minutesLeft >= 0,
    "the run measured its speed after 500 full records"
  );
  const {
    rows: [d]
  } = await db.query(
    "select count(*) filter (where detail_synced_at is null) as nodetail, count(*) as n from crm_person"
  );
  assert.equal(d.nodetail, 0, "every person has a full record");
  console.error(
    `T1 first run: ${secs.toFixed(1)} s for ${lines} lines (${(lines / secs).toFixed(0)} lines a second); ${fake.fullRecordCalls()} full-record calls; speed ${JSON.stringify(run.progress.speed)}`
  );
  t0.afterFirst = { calls: { ...fake.calls } };
});

test("T2 second run: no count changes, no key appears twice", async () => {
  const before = await copyCounts(db);
  const end = await fullRun(engine, "manual");
  assert.equal(end.state, "done");
  assert.deepEqual(await copyCounts(db), before);
  const { rows } =
    await db.query(`select (select count(*) - count(distinct id) from crm_person) as person, (select count(*) - count(distinct (kind, crm_id)) from crm_person) as kindid,
    (select count(*) - count(distinct crm_id) from crm_company) as company, (select count(*) - count(distinct crm_id) from crm_contact) as contact,
    (select count(*) - count(distinct crm_id) from crm_opportunity) as opportunity, (select count(*) - count(distinct crm_id) from crm_positioning) as positioning,
    (select count(*) - count(distinct crm_id) from crm_action) as action, (select count(*) from crm_sync_run) as runs`);
  assert.deepEqual(
    [
      rows[0].person,
      rows[0].kindid,
      rows[0].company,
      rows[0].contact,
      rows[0].opportunity,
      rows[0].positioning,
      rows[0].action,
      rows[0].runs
    ],
    [0, 0, 0, 0, 0, 0, 0, 2]
  );
  const {
    rows: [r]
  } = await db.query("select count(*) filter (where removed_at is not null) as removed from crm_person");
  assert.equal(r.removed, 0);
});

test("T12 nightly: after 3 changed, 2 new and 1 removed person, at most 10 full-record calls, and the removed one is marked", async () => {
  fake.resetCalls();
  fake.changePerson("candidate:10", { title: "Changed Title A" });
  fake.changePerson("candidate:20", { title: "Changed Title B" });
  fake.changePerson("resource:30", { title: "Changed Title C" });
  const added = [fake.addCandidate(), fake.addCandidate()];
  fake.removePerson("candidate:40");
  const end = await fullRun(engine, "nightly");
  assert.equal(end.state, "done");
  assert.ok(fake.fullRecordCalls() <= 10, `the nightly run made ${fake.fullRecordCalls()} full-record calls`);
  assert.equal(fake.fullRecordCalls(), 10, "3 changed + 2 new people, two calls each");
  const {
    rows: [gone]
  } = await db.query("select removed_at from crm_person where id = 'candidate:40'");
  assert.ok(gone.removedAt, "the person gone from the list is marked removed");
  const { rows: ch } = await db.query(
    "select id, title from crm_person where id in ('candidate:10','candidate:20','resource:30') order by id"
  );
  assert.deepEqual(
    ch.map(x => x.title),
    ["Changed Title A", "Changed Title B", "Changed Title C"]
  );
  for (const k of added) {
    const {
      rows: [p]
    } = await db.query("select detail_synced_at, raw_information is not null as info from crm_person where id = $1", [
      k
    ]);
    assert.ok(p.detailSyncedAt && p.info, `${k} has its full record`);
  }
  assert.ok(
    fake.calls.searchCandidates >= 49 && fake.calls.searchCompanies >= 4,
    "the nightly run reads every list again"
  );
  assert.deepEqual(await copyCounts(db), fake.totals());
});

test("T13 find speed: a planted person is found by a part of the name and by a skill word in under 100 ms in the database", async () => {
  await db.query("analyze crm_person");
  const timed = async (/** @type {string} */ label, /** @type {string} */ sql) => {
    const wallStart = performance.now();
    const { rows } = await db.query(sql);
    const wall = performance.now() - wallStart;
    /** @type {import("../../db/database.mjs").Rows<{ "QUERY PLAN": { "Execution Time": number }[] }>} */
    const {
      rows: [plan]
    } = await db.query(`explain (analyze, format json) ${sql}`);
    const p = plan["QUERY PLAN"][0];
    const { rows: text } = await db.query(`explain (analyze) ${sql}`);
    console.error(
      `T13 ${label}: found ${rows.map(r => r.id).join(",")} · execution ${p["Execution Time"].toFixed(2)} ms in the database, ${wall.toFixed(1)} ms with the connection\n${text.map(x => "   " + x["QUERY PLAN"]).join("\n")}`
    );
    return { ids: rows.map(r => r.id), ms: p["Execution Time"] };
  };
  const byName = await timed(
    "part of the name 'zymurg'",
    "select id from crm_person where removed_at is null and name_search like '%zymurg%' limit 50"
  );
  const byFirst = await timed(
    "part of the first name 'quill'",
    "select id from crm_person where removed_at is null and name_search like 'quill%' limit 50"
  );
  const bySkill = await timed(
    "skill word 'zymurgyxpert'",
    "select id from crm_person where removed_at is null and search @@ plainto_tsquery('simple', unaccent('zymurgyxpert')) limit 50"
  );
  for (const r of [byName, byFirst, bySkill]) {
    assert.ok(r.ids.includes("candidate:777"), "the planted person is found");
    assert.ok(r.ms < 100, `took ${r.ms} ms`);
  }
});
