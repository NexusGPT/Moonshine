// on a fake CRM with a quota on the test's clock (a virtualClock: no real waiting), invented data and a scratch database
// (app_crm_scratch_<pid>, dropped at the end).
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createFakeCrm } from "./fake-crm.mjs";
import { makeScratch, loadEngine, captureConsole } from "./scratch-db.mjs";
import { copyCounts, engineOf, fullRun, virtualClock, OBJECTS, startRun } from "./_helpers.mjs";

const { createSyncEngine, BEAT_MS } = await loadEngine("run.mjs");
const { createPace, paceSettings, PaceHalt } = await loadEngine("pace.mjs");
const cap = captureConsole();
/** @type {import("./scratch-db.mjs").Scratch} */
let scratch;
/** @type {import("../schema.mjs").Database} */
let db;

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
});
after(async () => {
  cap.restore();
  if (scratch) await scratch.drop();
});
beforeEach(async () => {
  if (scratch) await scratch.empty().catch(() => {});
  cap.lines.length = 0;
});

/** A clock for one consumer at a time: sleep moves the time at once. */
const stepClock = (t0 = 1_000_000) => {
  let t = t0;
  return {
    now: () => t,
    sleep: async (/** @type {number} */ ms) => {
      t += ms;
    }
  };
};
/** What a step of the run saved (the pace, the call counts): a run before its first step has none, so a read asks first.
    @template T @param {T | undefined} x @returns {T} */
const need = x => {
  assert.ok(x);
  return x;
};
/** @param {string} id */
const runRow = async id => {
  /** @type {import("../../db/database.mjs").Rows<{ state: string, progress: import("../run-state.mjs").Progress, cursor: { phase: string, object: string, page: number, after: string } }>} */
  const { rows } = await db.query("select state, progress, cursor from crm_sync_run where id = $1", [id]);
  return rows[0];
};
const errorLines = async () =>
  (await db.query("select object, crm_id, code from crm_sync_error order by object, crm_id")).rows;
/** @template T @param {T[]} list @param {T} x */
const count = (list, x) => list.filter(y => y === x).length;

/* ---------------- the pace alone ---------------- */

test("T-pace-2 a refusal pauses every call 60 s, cuts the pace to 60% and the ceiling to 80% of the refused pace; one cut a pause", async () => {
  const c = stepClock();
  const pace = createPace({ perMinute: 60, ceiling: 120, now: c.now, sleep: c.sleep });
  const t0 = c.now();
  const a = await pace.slot(),
    b = await pace.slot(),
    d = await pace.slot();
  assert.deepEqual([c.now() - t0], [2000], "three calls at 60 a minute start 1 s apart");
  pace.refused(a);
  const at = c.now();
  assert.deepEqual(pace.state(), {
    perMinute: 36,
    ceiling: 48,
    pausedUntil: new Date(at + 60000).toISOString(),
    refused: 1
  });
  pace.refused(b);
  pace.refused(d);
  pace.refused(null);
  assert.deepEqual(
    pace.state(),
    { perMinute: 36, ceiling: 48, pausedUntil: new Date(at + 60000).toISOString(), refused: 4 },
    "calls started before the pause bring no new cut"
  );
  const e = await pace.slot();
  assert.equal(c.now(), at + 60000, "the next call starts when the pause ends");
  await pace.slot();
  assert.equal(c.now(), at + 60000 + Math.ceil(60000 / 36), "then one call every 60000/36 ms");
  pace.refused(e);
  assert.deepEqual(
    [pace.state().perMinute, pace.state().ceiling],
    [22, 29],
    "a call started after the pause is a new pause: 60% of 36, 80% of 36"
  );
  const low = createPace({ perMinute: 7, ceiling: 120, now: c.now, sleep: c.sleep });
  low.refused(await low.slot());
  assert.deepEqual([low.state().perMinute, low.state().ceiling], [6, 6], "never under the floor of 6 a minute");
});

test("T-pace-3 two clean minutes' worth of calls raise the pace 15%, never above the ceiling, never under the floor", async () => {
  const c = stepClock();
  const pace = createPace({ perMinute: 60, ceiling: 70, now: c.now, sleep: c.sleep });
  for (let i = 0; i < 119; i++) pace.good(await pace.slot());
  assert.equal(pace.state().perMinute, 60, "119 clean calls: not yet");
  pace.good(await pace.slot());
  assert.equal(pace.state().perMinute, 69, "120 clean calls (2 minutes at 60): 60 x 1.15");
  for (let i = 0; i < 138; i++) pace.good(await pace.slot());
  assert.equal(pace.state().perMinute, 70, "then 69 x 1.15 = 79, held at the ceiling of 70");
  for (let i = 0; i < 400; i++) pace.good(await pace.slot());
  assert.equal(pace.state().perMinute, 70, "never above the ceiling");
  const r = createPace({ perMinute: 60, ceiling: 120, now: c.now, sleep: c.sleep });
  for (let i = 0; i < 100; i++) r.good(await r.slot());
  r.refused(await r.slot());
  for (let i = 0; i < 71; i++) r.good(await r.slot());
  assert.equal(r.state().perMinute, 36, "a refusal starts the clean count again (36 a minute needs 72 clean calls)");
  r.good(await r.slot());
  assert.equal(r.state().perMinute, 41, "72 clean calls at 36: 36 x 1.15");
  assert.equal(r.state().ceiling, 48, "a raise never lifts the ceiling");
  const f = createPace({ perMinute: 2, ceiling: 3, now: c.now, sleep: c.sleep });
  assert.deepEqual(
    [f.state().perMinute, f.state().ceiling],
    [6, 6],
    "a start or a ceiling under the floor is the floor"
  );
});

test("R5 the settings: start pace 6 to 600 (default 60), ceiling 6 to 600 (default 120), a start above the ceiling is the ceiling", () => {
  assert.deepEqual(paceSettings({}), { perMinute: 60, ceiling: 120 });
  assert.deepEqual(paceSettings({ CRM_SYNC_PER_MINUTE: "6", CRM_SYNC_MAX_PER_MINUTE: "600" }), {
    perMinute: 6,
    ceiling: 600
  });
  for (const bad of ["5", "601", "30.5", "abc", "", " "])
    assert.deepEqual(
      paceSettings({ CRM_SYNC_PER_MINUTE: bad, CRM_SYNC_MAX_PER_MINUTE: bad }),
      { perMinute: 60, ceiling: 120 },
      `setting "${bad}"`
    );
  assert.deepEqual(paceSettings({ CRM_SYNC_PER_MINUTE: "200", CRM_SYNC_MAX_PER_MINUTE: "100" }), {
    perMinute: 100,
    ceiling: 100
  });
});

test("the cap alone: after 40 pauses in a row with no accepted call, slot throws PaceHalt cap; an accepted call starts the count again", async () => {
  const c = stepClock();
  const pace = createPace({ perMinute: 60, now: c.now, sleep: c.sleep });
  for (let i = 0; i < 39; i++) pace.refused(await pace.slot());
  pace.good(await pace.slot());
  for (let i = 0; i < 40; i++) pace.refused(await pace.slot());
  const t = await pace.slot();
  pace.refused(t);
  await assert.rejects(
    pace.slot(),
    e => e instanceof Error && e instanceof PaceHalt && "reason" in e && e.reason === "cap"
  );
  assert.equal(pace.state().refused, 39 + 41);
});

/* ---------------- the engine with the pace ---------------- */

test("T-pace-1 300 full records against a CRM that accepts 60 a minute: done, 0 lines failed, every refused call asked again", async () => {
  const fake = createFakeCrm({
    seed: 21,
    companies: 10,
    contacts: 20,
    opportunities: 10,
    candidates: 280,
    resources: 0,
    positionings: 10,
    actions: 30
  });
  fake.setQuota(60);
  const engine = engineOf(createSyncEngine, db, fake, { CRM_SYNC_PARALLEL: undefined });
  const t0 = fake.clock.now();
  const end = await fullRun(engine, "first");
  assert.equal(end.state, "done");
  assert.deepEqual(await errorLines(), [], "no line failed");
  const { progress } = await runRow(end.id);
  for (const o of ["opportunity", "company", "person"])
    assert.deepEqual([progress.details[o].read, progress.details[o].failed], [progress.details[o].due, 0], o);
  assert.equal(progress.details.person.read + progress.details.company.read + progress.details.opportunity.read, 300);
  assert.deepEqual(await copyCounts(db), fake.totals());
  const listPages = 7,
    recordCalls = 10 + 10 + 280 * 2;
  assert.equal(fake.answered.length, listPages + recordCalls, "each page and each record answered once");
  assert.equal(new Set(fake.answered).size, listPages + recordCalls);
  assert.ok(fake.refusals.length >= 1, "the pace went over the quota at least once (it rises after two clean minutes)");
  for (const r of fake.refusals) assert.ok(fake.answered.includes(r.key), `${r.key} was refused and never asked again`);
  assert.equal(fake.asked.length, fake.answered.length + fake.refusals.length, "total calls = answered + refused");
  assert.deepEqual(Object.keys(need(progress.pace)).sort(), ["ceiling", "pausedUntil", "perMinute", "refused"]);
  assert.equal(need(progress.pace).refused, fake.refusals.length);
  assert.ok(need(progress.pace).ceiling < 69, `the ceiling came down after a refusal: ${need(progress.pace).ceiling}`);
  const minutes = (fake.clock.now() - t0) / 60000;
  console.error(
    `T-pace-1: ${fake.asked.length} calls (${fake.refusals.length} refused, ${fake.answered.length} answered) in ${minutes.toFixed(1)} minutes of the clock; pace at the end ${JSON.stringify(need(progress.pace))}`
  );
});

test("T-pace-4 list pages take slots: 30 pages against a CRM that accepts 10 a minute, 0 failed pages", async () => {
  const fake = createFakeCrm({
    seed: 22,
    companies: 0,
    contacts: 0,
    opportunities: 0,
    candidates: 0,
    resources: 0,
    positionings: 0,
    actions: 900
  });
  fake.setQuota(10);
  const engine = engineOf(createSyncEngine, db, fake, { CRM_SYNC_PARALLEL: undefined });
  const end = await fullRun(engine, "first");
  assert.equal(end.state, "done");
  const { progress } = await runRow(end.id);
  for (const o of OBJECTS) assert.equal(progress.objects[o].pagesFailed, 0, `${o}: a failed page`);
  assert.deepEqual(await errorLines(), []);
  const actionPages = fake.answered
    .filter(k => k.startsWith("searchActions#"))
    .map(k => Number(k.split("#")[1]))
    .sort((a, b) => a - b);
  assert.deepEqual(
    actionPages,
    Array.from({ length: 30 }, (_, i) => i + 1),
    "each of the 30 pages answered once"
  );
  assert.ok(
    fake.refusals.some(r => r.key.startsWith("searchActions#")),
    "a list page was refused for pace and asked again"
  );
  for (let i = 1; i < fake.starts.length; i++)
    assert.ok(
      fake.starts[i] - fake.starts[i - 1] >= Math.ceil(60000 / 120),
      `calls ${i - 1} and ${i} started ${fake.starts[i] - fake.starts[i - 1]} ms apart`
    );
  assert.equal((await copyCounts(db)).action, 900);
});

test("R5 a run reads its pace from the settings: 30 a minute, ceiling 30, every call 2 s apart or more", async () => {
  const fake = createFakeCrm({
    seed: 23,
    companies: 3,
    contacts: 3,
    opportunities: 3,
    candidates: 10,
    resources: 2,
    positionings: 3,
    actions: 3
  });
  const engine = engineOf(createSyncEngine, db, fake, { CRM_SYNC_PER_MINUTE: "30", CRM_SYNC_MAX_PER_MINUTE: "30" });
  const end = await fullRun(engine, "first");
  assert.equal(end.state, "done");
  for (let i = 1; i < fake.starts.length; i++)
    assert.ok(
      fake.starts[i] - fake.starts[i - 1] >= 2000,
      `calls ${i - 1} and ${i} started ${fake.starts[i] - fake.starts[i - 1]} ms apart`
    );
  const { progress } = await runRow(end.id);
  assert.deepEqual([need(progress.pace).perMinute, need(progress.pace).ceiling], [30, 30]);
});

test("R7 progress.pace { perMinute, ceiling, pausedUntil, refused } is saved with each step", async () => {
  const fake = createFakeCrm({
    seed: 28,
    companies: 3,
    contacts: 3,
    opportunities: 3,
    candidates: 10,
    resources: 2,
    positionings: 3,
    actions: 3
  });
  const engine = engineOf(createSyncEngine, db, fake);
  const s = await startRun(engine);
  assert.equal((await runRow(s.id)).progress.pace, undefined, "no pace before the first step");
  await engine.runLoop(s.id, { maxSteps: 1 });
  assert.deepEqual(need((await runRow(s.id)).progress.pace), {
    perMinute: 60,
    ceiling: 120,
    pausedUntil: null,
    refused: 0
  });
  fake.refuseNext(1);
  await engine.runLoop(s.id, { maxSteps: 1 });
  const pace = need((await runRow(s.id)).progress.pace);
  assert.deepEqual(
    [pace.perMinute, pace.ceiling, pace.refused],
    [36, 48, 1],
    "the step that met a refusal saved the cut pace"
  );
  assert.ok(pace.pausedUntil === null || !Number.isNaN(Date.parse(pace.pausedUntil)));
});

test("T-pace-5 the heartbeat moves during a pause: written at least every 30 s of the clock while the run waits", async () => {
  const fake = createFakeCrm({
    seed: 24,
    companies: 3,
    contacts: 3,
    opportunities: 3,
    candidates: 10,
    resources: 2,
    positionings: 3,
    actions: 3
  });
  const clock = virtualClock();
  const beats = [];
  /** @type {import("../schema.mjs").Database} */
  const watched = {
    ...db,
    query: (sql, args) => {
      if (/^update crm_sync_run set heartbeat_at = now\(\) where id = \$1 and state = 'running'$/.test(sql))
        beats.push(clock.now());
      return db.query(sql, args);
    },
    transaction: fn => db.transaction(fn)
  };
  const engine = engineOf(createSyncEngine, watched, fake, {}, clock);
  fake.refuseNext(1); /* the first call is refused: a pause of 60 s before anything else */
  const end = await fullRun(engine, "first");
  assert.equal(end.state, "done");
  assert.equal(fake.refusals.length, 1);
  const p = fake.refusals[0].at,
    resumed = fake.starts[1];
  assert.ok(resumed >= p + 60000, "the next call waited the pause");
  const during = beats.filter(t => t > p && t <= resumed);
  const points = [p, ...during, resumed];
  const gaps = points.slice(1).map((t, i) => t - points[i]);
  assert.ok(during.length >= 2, `${during.length} heartbeats during the pause`);
  assert.ok(Math.max(...gaps) <= 30000, `a gap of ${Math.max(...gaps)} ms without a heartbeat during the pause`);
  assert.ok(BEAT_MS <= 30000);
});

test("T-pace-6 the cap: CRM refuses everything, the run ends stopped with rate-limited after 40 pauses, 0 lines failed; start resumes it", async () => {
  const fake = createFakeCrm({
    seed: 25,
    companies: 5,
    contacts: 5,
    opportunities: 5,
    candidates: 20,
    resources: 3,
    positionings: 5,
    actions: 5
  });
  fake.setQuota(0);
  const guard = setInterval(() => {
    if (fake.refusals.length > 120) fake.setQuota(null);
  }, 20); /* a broken cap ends instead of hanging */
  const engine = engineOf(createSyncEngine, db, fake);
  const t0 = fake.clock.now();
  let end;
  try {
    end = await fullRun(engine, "first");
  } finally {
    clearInterval(guard);
  }
  assert.equal(end.state, "stopped");
  const row = await runRow(end.id);
  assert.equal(row.state, "stopped");
  assert.equal(row.progress.error, "rate-limited");
  assert.equal(fake.refusals.length, 41, "40 pauses, then the refusal that would start the 41st ends the run");
  assert.ok(fake.clock.now() - t0 >= 40 * 60000, "40 pauses of 60 s were waited");
  assert.equal(need(row.progress.pace).refused, 41);
  assert.deepEqual(await errorLines(), [], "no line and no page marked failed");
  for (const o of OBJECTS) assert.equal(row.progress.objects[o].pagesFailed, 0);
  assert.ok(
    cap.lines.some(l => l === "[crm-copy] run: rate-limited"),
    "the log names the code"
  );
  fake.setQuota(null);
  const again = await startRun(engine);
  assert.deepEqual([again.started, again.id], [true, end.id], "start resumes the stopped run");
  const fin = await engine.runLoop(end.id);
  assert.equal(fin.state, "done");
  const done = await runRow(end.id);
  assert.equal(done.progress.error, undefined, "the resumed run no longer carries the cap's code");
  assert.deepEqual(await copyCounts(db), fake.totals());
});

test("a stop during a pause ends the wait at once (the clock does not move): the run is stopped with no error code and no failed line", {
  timeout: 15000
}, async () => {
  const fake = createFakeCrm({
    seed: 29,
    companies: 3,
    contacts: 3,
    opportunities: 3,
    candidates: 10,
    resources: 2,
    positionings: 3,
    actions: 3
  });
  let t = Date.parse("2026-12-06T09:00:00Z");
  const held = {
    now: () => t,
    sleep: ms =>
      new Promise(r => {
        if (!(ms > 0)) setImmediate(r); /* else: never resolves, the clock is held */
      })
  };
  const engine = engineOf(createSyncEngine, db, fake, {}, held);
  fake.refuseNext(1);
  const s = await startRun(engine);
  const loop = engine.runLoop(s.id);
  for (let i = 0; i < 2000 && fake.refusals.length === 0; i++) await new Promise(r => setTimeout(r, 2));
  assert.equal(fake.refusals.length, 1, "the first call was refused: the run waits its pause");
  assert.deepEqual(await engine.stop(), { stopped: true });
  assert.deepEqual(await loop, { ended: true, state: "stopped", steps: 0 });
  const row = await runRow(s.id);
  assert.equal(row.state, "stopped");
  assert.equal(row.progress.error, undefined);
  assert.deepEqual(await errorLines(), []);
  assert.equal(fake.asked.length, 1, "no call after the stop");
  const engine2 = engineOf(createSyncEngine, db, fake, {}, virtualClock());
  assert.equal((await startRun(engine2)).id, s.id);
  assert.equal((await engine2.runLoop(s.id)).state, "done");
  assert.deepEqual(await copyCounts(db), fake.totals());
});

test("T-pace-7 under the pace, a not-found is still not retried; another failure still gets 3 retries, then one error line", async () => {
  const fake = createFakeCrm({
    seed: 26,
    companies: 5,
    contacts: 5,
    opportunities: 5,
    candidates: 300,
    resources: 3,
    positionings: 5,
    actions: 5
  });
  fake.setQuota(60);
  fake.failPersonAlways("candidate:7");
  const engine = engineOf(createSyncEngine, db, fake);
  const s = await startRun(engine);
  for (let i = 0; i < 50 && (await runRow(s.id)).cursor.phase === "list"; i++)
    await engine.runLoop(s.id, { maxSteps: 1 });
  assert.equal((await runRow(s.id)).cursor.phase, "detail");
  fake.removePerson("candidate:9"); /* listed, then gone: its full record answers not-found */
  fake.refuseNext(2); /* and the first two record calls are refused for pace */
  const end = await engine.runLoop(s.id);
  assert.equal(end.state, "done");
  const refusedOf = key => fake.refusals.filter(r => r.key === key).length;
  assert.equal(
    count(fake.asked, "getCandidateInformation#9") - refusedOf("getCandidateInformation#9"),
    1,
    "the not-found is asked once"
  );
  assert.equal(
    count(fake.asked, "getCandidateInformation#7") - refusedOf("getCandidateInformation#7"),
    4,
    "the failure is asked 1 + 3 times, refusals apart"
  );
  assert.ok(fake.refusals.length >= 2);
  assert.deepEqual(await errorLines(), [
    { object: "person", crmId: "candidate:7", code: "unavailable" },
    { object: "person", crmId: "candidate:9", code: "not-found" }
  ]);
  const { calls } = (await runRow(s.id)).progress;
  assert.deepEqual(
    calls,
    { made: fake.asked.length, refused: fake.refusals.length, failed: 4 * 2 + 2 },
    "R10: every call made is counted, a refused call and a failed call too (candidate 7: 2 calls x 4; candidate 9: 2 not-found)"
  );
});

test("T-pace-8 repair: a line an earlier run left failed (unavailable, rate-limited, internal) is read by the next nightly run and its error line is gone", async () => {
  const fake = createFakeCrm({
    seed: 27,
    companies: 5,
    contacts: 5,
    opportunities: 5,
    candidates: 60,
    resources: 3,
    positionings: 5,
    actions: 5
  });
  const engine = engineOf(createSyncEngine, db, fake);
  assert.equal((await fullRun(engine, "first")).state, "done");
  fake.failPersonAlways("candidate:42");
  const second = await fullRun(engine, "manual");
  assert.equal(second.state, "done");
  assert.deepEqual(await errorLines(), [{ object: "person", crmId: "candidate:42", code: "unavailable" }]);
  await db.query(
    "insert into crm_sync_error (run_id, object, crm_id, code) values ($1, 'person', 'candidate:43', 'rate-limited'), ($1, 'person', 'candidate:44', 'internal'), ($1, 'person', 'candidate:45', 'not-found'), ($1, 'company', '3', 'unavailable')",
    [second.id]
  );
  fake.clearFailures();
  fake.resetCalls();
  fake.asked.length = 0;
  const third = await fullRun(engine, "nightly");
  assert.equal(third.state, "done");
  const records = fake.asked.filter(k => !k.startsWith("search")).sort();
  assert.deepEqual(
    records,
    [
      "getCandidateInformation#42",
      "getCandidateInformation#43",
      "getCandidateInformation#44",
      "getCandidateTechnicalData#42",
      "getCandidateTechnicalData#43",
      "getCandidateTechnicalData#44",
      "getCompanyInformation#3"
    ],
    "the nightly run reads exactly the lines left failed with a code that can be retried (nothing changed in CRM)"
  );
  assert.deepEqual(
    await errorLines(),
    [{ object: "person", crmId: "candidate:45", code: "not-found" }],
    "the error lines of the lines read well are gone; not-found stays"
  );
});

/* ---------------- R9: a refusal of everything ---------------- */

const toDetails = async (engine, id) => {
  for (let i = 0; i < 50 && (await runRow(id)).cursor.phase === "list"; i++) await engine.runLoop(id, { maxSteps: 1 });
  assert.equal((await runRow(id)).cursor.phase, "detail");
};

test("T-pace-10 CRM answers 422 to everything from the middle of a chunk: the run stops with code refused, no line failed, and start resumes it", async () => {
  const fake = createFakeCrm({
    seed: 30,
    companies: 5,
    contacts: 5,
    opportunities: 40,
    candidates: 30,
    resources: 3,
    positionings: 5,
    actions: 5
  });
  const engine = engineOf(createSyncEngine, db, fake, {
    CRM_SYNC_PARALLEL: undefined
  }); /* 3 at once: chunks of 15 needs */
  const s = await startRun(engine);
  await toDetails(engine, s.id);
  fake.failAllWith(422, {
    after: 8
  }); /* 8 needs answer, then the quota: 7 needs of the first chunk fail and are retried, then the next chunk */
  const end = await engine.runLoop(s.id);
  assert.deepEqual([end.state, end.error], ["stopped", "refused"]);
  const row = await runRow(s.id);
  assert.deepEqual([row.state, row.progress.error], ["stopped", "refused"]);
  assert.deepEqual(
    await errorLines(),
    [],
    "no line marked failed for it (the 7 lines a step had marked are taken back)"
  );
  assert.equal(row.progress.details.opportunity.failed, 0);
  assert.deepEqual([row.cursor.phase, row.cursor.object], ["detail", "opportunity"]);
  assert.equal(need(row.progress.calls).made, fake.asked.length);
  assert.equal(need(row.progress.calls).failed, fake.failures.length);
  assert.ok(
    fake.failures.length >= 10 && fake.failures.length <= 7 * 4 + 10,
    `${fake.failures.length} failed calls before the stop`
  );
  assert.ok(cap.lines.includes("[crm-copy] run: refused-all"));
  assert.ok(
    cap.lines.includes("[crm-copy] opportunity: rewound lines=7"),
    "the 7 needs a step had marked failed are taken back"
  );
  fake.failAllWith(null);
  const again = await startRun(engine);
  assert.deepEqual([again.started, again.id], [true, s.id]);
  assert.equal((await engine.runLoop(s.id)).state, "done");
  const {
    rows: [n]
  } = await db.query(
    "select count(*) filter (where detail_synced_at is null) as missing, count(*) as n from crm_opportunity"
  );
  assert.deepEqual([n.missing, n.n], [0, 40], "every need has its full record after the resume");
  assert.deepEqual(await errorLines(), []);
  assert.equal((await runRow(s.id)).progress.error, undefined);
  assert.deepEqual(await copyCounts(db), fake.totals());
});

test("T-pace-10 CRM answers 503 (code unavailable) from the first call of a first run: stopped with unavailable, no page failed, the lists read again on resume", async () => {
  const fake = createFakeCrm({
    seed: 31,
    companies: 5,
    contacts: 5,
    opportunities: 5,
    candidates: 30,
    resources: 3,
    positionings: 5,
    actions: 5
  });
  const engine = engineOf(createSyncEngine, db, fake);
  fake.failAllWith(503);
  const end = await fullRun(engine, "first");
  assert.deepEqual([end.state, end.error], ["stopped", "unavailable"]);
  const row = await runRow(end.id);
  assert.equal(row.progress.error, "unavailable");
  assert.deepEqual(await errorLines(), [], "no page marked failed for it");
  for (const o of OBJECTS) assert.equal(row.progress.objects[o].pagesFailed, 0, o);
  assert.deepEqual(
    [row.cursor.phase, row.cursor.object, row.cursor.page],
    ["list", "company", 1],
    "back to the first list"
  );
  fake.failAllWith(null);
  assert.equal((await startRun(engine)).id, end.id);
  assert.equal((await engine.runLoop(end.id)).state, "done");
  assert.deepEqual(await copyCounts(db), fake.totals());
  assert.deepEqual(await errorLines(), []);
});

test("T-pace-10 two people who always fail in one chunk do not stop the run (a retry is not a new call in the row): done, two error lines", async () => {
  const fake = createFakeCrm({
    seed: 32,
    companies: 3,
    contacts: 3,
    opportunities: 3,
    candidates: 40,
    resources: 3,
    positionings: 3,
    actions: 3
  });
  fake.failPersonAlways("candidate:11");
  fake.failPersonAlways("candidate:12");
  const end = await fullRun(engineOf(createSyncEngine, db, fake), "first");
  assert.equal(end.state, "done");
  assert.deepEqual(
    (await errorLines()).map(e => e.crmId),
    ["candidate:11", "candidate:12"]
  );
});

/* ---------------- R10: the call budget ---------------- */

test("T-pace-11 CRM_SYNC_MAX_CALLS_PER_RUN: the run stops with code budget after that many calls; each resume makes as many more", async () => {
  const fake = createFakeCrm({
    seed: 33,
    companies: 5,
    contacts: 5,
    opportunities: 5,
    candidates: 60,
    resources: 3,
    positionings: 5,
    actions: 5
  });
  fake.refuseNext(2);
  const engine = engineOf(createSyncEngine, db, fake, { CRM_SYNC_MAX_CALLS_PER_RUN: "50" });
  const end = await fullRun(engine, "first");
  assert.deepEqual([end.state, end.error], ["stopped", "budget"]);
  assert.equal(fake.asked.length, 50, "50 calls made, 2 refused ones included");
  let row = await runRow(end.id);
  assert.deepEqual(
    [row.state, row.progress.error, need(row.progress.calls).made, need(row.progress.calls).refused],
    ["stopped", "budget", 50, 2]
  );
  assert.deepEqual(await errorLines(), []);
  assert.equal((await startRun(engine)).id, end.id);
  assert.equal((await engine.runLoop(end.id)).error, "budget");
  assert.equal(fake.asked.length, 100);
  row = await runRow(end.id);
  assert.equal(need(row.progress.calls).made, 100, "the run's count goes on over its loops");
  const free = engineOf(createSyncEngine, db, fake, {});
  assert.equal((await startRun(free)).id, end.id);
  assert.equal((await free.runLoop(end.id)).state, "done");
  assert.deepEqual(await copyCounts(db), fake.totals());
  assert.equal(need((await runRow(end.id)).progress.calls).made, fake.asked.length);
});

test("T-pace-11 CRM_SYNC_MAX_CALLS_PER_DAY: counts every run of the day; a run stopped by it waits for the next day (UTC)", async () => {
  const fake = createFakeCrm({
    seed: 34,
    companies: 5,
    contacts: 5,
    opportunities: 5,
    candidates: 60,
    resources: 3,
    positionings: 5,
    actions: 5
  });
  const clock = virtualClock(Date.parse("2026-12-06T08:00:00Z"));
  const first = await fullRun(engineOf(createSyncEngine, db, fake, {}, clock), "first");
  assert.equal(first.state, "done");
  const used = fake.asked.length;
  const day = engineOf(createSyncEngine, db, fake, { CRM_SYNC_MAX_CALLS_PER_DAY: String(used + 20) }, clock);
  const second = await fullRun(day, "manual");
  assert.deepEqual([second.state, second.error], ["stopped", "budget"]);
  assert.equal(fake.asked.length, used + 20, "the first run's calls count for the day");
  assert.equal((await startRun(day, "manual")).id, second.id);
  assert.equal((await day.runLoop(second.id)).error, "budget", "the same day: stopped again");
  assert.equal(fake.asked.length, used + 20, "with no call");
  clock.advance(24 * 3600000);
  assert.equal((await startRun(day, "manual")).id, second.id);
  assert.equal((await day.runLoop(second.id)).state, "done", "the next day the run goes on to its end");
  const { progress } = await runRow(second.id);
  assert.deepEqual(Object.keys(need(progress.callsByDay)).sort(), ["2026-12-06", "2026-12-07"]);
  assert.equal(need(progress.callsByDay)["2026-12-06"], 20);
  assert.ok(need(progress.callsByDay)["2026-12-07"] <= used + 20);
});
