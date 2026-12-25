// node --test small.test.ts : the copy, plus the retry, parallel and restart rules, on a small fake CRM (invented
// people, scratch database app_crm_scratch_<pid>, dropped at the end).
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createFakeCrm, PLANT } from "./fake-crm.ts";
import { makeScratch, loadEngine, captureConsole } from "./scratch-db.ts";
import { copyCounts, engineOf, fullRun, tableText, ALL_TABLES, startRun } from "./_helpers.ts";

const { createSyncEngine } = await loadEngine("run.ts");
const { pickDomain, FREE_MAIL } =
  await loadEngine("domain.ts"); /* free mail contacts are built from the code's own list (the cut wrote example.com) */
const cap = captureConsole();
const SMALL = {
  candidates: 1000,
  resources: 120,
  companies: 60,
  contacts: 200,
  opportunities: 40,
  positionings: 60,
  actions: 100
};
let scratch: import("./scratch-db.ts").Scratch;
let db: import("../schema.ts").Database;
let fake: import("./fake-crm.ts").FakeCrm;
let engine: ReturnType<typeof createSyncEngine>;

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
});
after(async () => {
  cap.restore();
  if (scratch) await scratch.drop();
});
beforeEach(async () => {
  if (scratch) await scratch.empty().catch(() => {}); /* the tables may not exist yet: the engine makes them */
  fake = createFakeCrm({ seed: 5, ...SMALL });
  engine = engineOf(createSyncEngine, db, fake);
  cap.lines.length = 0;
});

test("T3 stop after some steps, then resume: no page is read twice and no line is missing (stopped in the lists)", async () => {
  const s = await startRun(engine);
  const part = await engine.runLoop(s.id, { maxSteps: 5 });
  assert.equal(part.ended, false);
  assert.deepEqual(await engine.stop(), { stopped: true });
  const {
    rows: [r1]
  } = await db.query("select state, ended_at from crm_sync_run where id = $1", [s.id]);
  assert.equal(r1.state, "stopped");
  assert.ok(r1.endedAt);
  const again = await startRun(engine);
  assert.equal(again.started, true);
  assert.equal(again.id, s.id, "the stopped run resumes, it does not begin again");
  const end = await engine.runLoop(s.id);
  assert.equal(end.state, "done");
  assert.deepEqual(fake.pages.searchCandidates, [1, 2], "each candidate page is read once, in order");
  assert.deepEqual(fake.pages.searchCompanies, [1]);
  assert.deepEqual(fake.pages.searchActions, [1, 2, 3, 4]);
  assert.deepEqual(await copyCounts(db), fake.totals());
});

test("T3 stop in the middle of the full records: no person is read twice", async () => {
  const s = await startRun(engine);
  const part = await engine.runLoop(s.id, { maxSteps: 25 });
  assert.equal(part.ended, false);
  const {
    rows: [mid]
  }: import("../../db/database.ts").Rows<{ done: number }> = await db.query(
    "select count(*) filter (where detail_synced_at is not null) as done from crm_person"
  );
  assert.ok(mid.done > 0 && mid.done < 1120, `stopped with ${mid.done} full records`);
  await engine.stop();
  assert.equal((await startRun(engine)).id, s.id);
  const end = await engine.runLoop(s.id);
  assert.equal(end.state, "done");
  assert.equal(fake.calls.getCandidateInformation, 1000, "each candidate's full record is read once");
  assert.equal(fake.calls.getResourceInformation, 120);
  assert.deepEqual(await copyCounts(db), fake.totals());
});

test("T3 a server restart: a run left running with an old heartbeat is resumed by tick, a fresh one is not", async () => {
  const s = await startRun(engine);
  await engine.runLoop(s.id, { maxSteps: 7 });
  const restarted = engineOf(createSyncEngine, db, fake); /* the old process is gone */
  assert.deepEqual(
    await restarted.tick({ autorun: false }),
    { resumed: null, started: null },
    "the heartbeat is fresh: the run is alive"
  );
  await db.query("update crm_sync_run set heartbeat_at = now() - interval '2 minutes' where id = $1", [s.id]);
  const t = await restarted.tick({ autorun: false });
  assert.equal(t.resumed, s.id);
  const end = await restarted.runLoop(s.id);
  assert.equal(end.state, "done");
  assert.deepEqual(fake.pages.searchCandidates, [1, 2]);
  assert.deepEqual(await copyCounts(db), fake.totals());
});

test("T4 one page fails once, one person always fails: the run ends done, the person is the only error line, every other person has its full record", async () => {
  fake.failPageOnce("searchCandidates", 2);
  fake.failPersonAlways("candidate:42");
  const end = await fullRun(engine, "first");
  assert.equal(end.state, "done");
  const { rows: errs }: import("../../db/database.ts").Rows<{ object: string; crmId: string; code: string }> =
    await db.query("select object, crm_id, code from crm_sync_error");
  assert.equal(errs.length, 1, JSON.stringify(errs));
  assert.deepEqual([errs[0].object, errs[0].crmId], ["person", "candidate:42"]);
  assert.match(errs[0].code, /^[a-z][a-z0-9-]{1,40}$/);
  assert.equal(fake.pages.searchCandidates.filter(p => p === 2).length, 2, "the failed page was read again");
  const { rows: miss } = await db.query(
    "select id from crm_person where detail_synced_at is null or raw_information is null or raw_technical is null"
  );
  assert.deepEqual(
    miss.map(x => x.id),
    ["candidate:42"]
  );
  assert.deepEqual(await copyCounts(db), fake.totals(), "the page that failed once left no line missing");
  const {
    rows: [p]
  } = await db.query("select first_name, raw_list <> '{}'::jsonb as listed from crm_person where id = 'candidate:42'");
  assert.ok(p.firstName && p.listed, "the failed person keeps what the list gave");
});

test("T5 never stored: no date of birth, civility or picture in any column of any table", async () => {
  await fullRun(engine, "first");
  for (const table of ALL_TABLES) {
    const text = await tableText(db, table);
    assert.ok(!text.includes(PLANT.dateOfBirthPrefix), `${table} holds a planted date of birth`);
    assert.ok(!text.includes(PLANT.thumbnailPart), `${table} holds a planted picture`);
    assert.ok(
      !/"(civility|dateOfBirth|thumbnail)"/.test(text),
      `${table} holds a key civility, dateOfBirth or thumbnail`
    );
  }
  const {
    rows: [n]
  } = await db.query(
    "select count(*) as n from crm_person where raw_list is not null and raw_information is not null and raw_technical is not null"
  );
  assert.equal(n.n, 1120, "the raw answers are kept, minus the three fields");
});

test("T6 removed: a person gone is marked; a list read with a failed page marks nothing; a person who comes back is unmarked", async () => {
  await fullRun(engine, "first");
  const removedKeys = async () =>
    (await db.query("select id from crm_person where removed_at is not null order by id")).rows.map(r => r.id);
  assert.deepEqual(await removedKeys(), []);
  fake.removePerson("candidate:5");
  await fullRun(engine, "manual");
  assert.deepEqual(await removedKeys(), ["candidate:5"]);
  const {
    rows: [c5]
  } = await db.query("select first_name, detail_synced_at from crm_person where id = 'candidate:5'");
  assert.ok(c5.firstName && c5.detailSyncedAt, "the line is kept, never deleted");
  /* a list read with a page that always fails: nothing more is marked removed, even a person truly gone */
  fake.removePerson("candidate:900");
  fake.failPageAlways("searchCandidates", 2);
  const end = await fullRun(engine, "manual");
  assert.equal(end.state, "done");
  assert.deepEqual(await removedKeys(), ["candidate:5"], "the incomplete list marks nothing");
  const { rows: errs } = await db.query("select object, code from crm_sync_error");
  assert.ok(
    errs.some(e => e.object === "list:candidate"),
    JSON.stringify(errs)
  );
  /* the page answers again: the gone person is marked, the one who comes back is not */
  fake.clearFailures();
  fake.addPersonBack("candidate:5");
  await fullRun(engine, "manual");
  assert.deepEqual(await removedKeys(), ["candidate:900"]);
  assert.deepEqual(await copyCounts(db), fake.totals());
});

test("a person of an imported file is no person of the CRM: a whole copy counts, reads and removes the CRM's own only", async () => {
  await fullRun(engine, "first");
  await db.query(
    `insert into crm_person (id, kind, crm_id, first_name, raw_list, synced_at)
     values ('candidate:file-0a1b2c3d-2', 'candidate', 'file-0a1b2c3d-2', 'Ann', '{"connector":"@file"}', now() - interval '1 day')`
  );
  fake.removePerson("candidate:5");
  const end = await fullRun(engine, "manual");
  assert.equal(end.state, "done");
  const { rows } = await db.query("select id from crm_person where removed_at is not null");
  assert.deepEqual(rows, [{ id: "candidate:5" }]);
  assert.deepEqual((await engine.status()).counts, fake.totals());
  const errors = await db.query("select crm_id from crm_sync_error");
  assert.deepEqual(errors.rows, [], "nor asked the CRM for the record of someone it does not hold");
  /* one who arrives while the list is read does not make it look wrong */
  await db.query("update crm_person set synced_at = now() + interval '1 day' where id like 'candidate:file-%'");
  fake.removePerson("candidate:900");
  await fullRun(engine, "manual");
  assert.equal(
    (await db.query("select removed_at is not null as gone from crm_person where id = 'candidate:900'")).rows[0].gone,
    true
  );
});

test("T7 do not contact: the mark of the fake persons is true in the copy, and only theirs", async () => {
  await fullRun(engine, "first");
  const want = fake.doNotContactKeys().sort();
  assert.ok(want.length >= 20);
  const { rows } = await db.query("select id from crm_person where do_not_contact order by id");
  assert.deepEqual(
    rows.map(r => r.id),
    want
  );
  const {
    rows: [r]
  } = await db.query("select count(*) as n from crm_person where kind = 'resource' and do_not_contact");
  assert.equal(r.n, 0);
});

test("T8 the client's domain: the web address wins; a free mail service is never chosen; a tie gives none", async () => {
  const cases = fake.plantDomainScenario();
  await fullRun(engine, "first");
  const dom = async id =>
    (await db.query("select domain, domain_source from crm_company where crm_id = $1", [id])).rows[0];
  assert.deepEqual(await dom(cases.web), { domain: "alpha-case.invalid", domainSource: "website" });
  assert.deepEqual(await dom(cases.contactsWin), { domain: "beta-case.invalid", domainSource: "contacts" });
  assert.deepEqual(await dom(cases.onlyFree), { domain: null, domainSource: null });
  assert.deepEqual(await dom(cases.tie), { domain: null, domainSource: null });
  assert.deepEqual(await dom(cases.freeMost), { domain: "only-case.invalid", domainSource: "contacts" });
  const { rows } = await db.query(
    "select count(*) as n from crm_company where domain in ('gmail.com','hotmail.com','outlook.com','yahoo.com')"
  );
  assert.equal(rows[0].n, 0);
});

test("T8 the domain rule alone: website forms, free mail services, ties", () => {
  assert.deepEqual(pickDomain({ website: "HTTP://WWW.Acme-Case.invalid:8080/a/b?x=1", emails: [] }), {
    domain: "acme-case.invalid",
    source: "website"
  });
  assert.deepEqual(pickDomain({ website: "acme-case.invalid", emails: [] }), {
    domain: "acme-case.invalid",
    source: "website"
  });
  assert.deepEqual(pickDomain({ website: "not a web address", emails: ["a@one.invalid"] }), {
    domain: "one.invalid",
    source: "contacts"
  });
  assert.deepEqual(
    pickDomain({
      website: "",
      emails: [5, 9, 10, 11, 12, 13].map(n => `person${n}@${FREE_MAIL[n % FREE_MAIL.length]}`)
    }),
    { domain: null, source: null }
  );
  assert.deepEqual(pickDomain({ website: "", emails: ["a@x.invalid", "b@y.invalid"] }), { domain: null, source: null });
  assert.deepEqual(pickDomain({ website: "", emails: ["a@x.invalid", "b@X.invalid", "c@y.invalid"] }), {
    domain: "x.invalid",
    source: "contacts"
  });
  assert.deepEqual(pickDomain({ website: null, emails: ["no-at-sign", "", null] }), { domain: null, source: null });
});

test("T9 logs: no planted name, mail or phone appears in what the run printed, even when CRM's errors name them", async () => {
  fake.failPersonAlways("candidate:42");
  fake.failPageOnce("searchContacts", 1);
  const end = await fullRun(engine, "first");
  assert.equal(end.state, "done");
  const printed = cap.lines.join("\n").toLowerCase();
  assert.ok(printed.length > 50, "the run printed something to check");
  assert.ok(/\[crm-copy\]/.test(printed), "the run prints its own lines");
  const leaks = [...fake.secrets()].filter(s => printed.includes(s));
  assert.deepEqual(leaks, [], `the log holds ${leaks.length} planted values`);
  assert.ok(!printed.includes("invented upstream failure"), "no text of CRM's error");
});

test("T10 one run at a time: a second start is not accepted, also when both start together", async () => {
  const a = await startRun(engine);
  assert.equal(a.started, true);
  assert.deepEqual(await engine.start({ kind: "manual", by: "test", autorun: false }), {
    started: false,
    reason: "already-running"
  });
  await engine.stop();
  await db.query("delete from crm_sync_run");
  const [x, y] = await Promise.all([
    engine.start({ kind: "first", by: "test", autorun: false }),
    engineOf(createSyncEngine, db, fake).start({ kind: "first", by: "test", autorun: false })
  ]);
  assert.equal([x, y].filter(r => r.started).length, 1, JSON.stringify([x, y]));
  assert.equal([x, y].find(r => !r.started).reason, "already-running");
  const {
    rows: [n]
  } = await db.query("select count(*) as n from crm_sync_run where state = 'running'");
  assert.equal(n.n, 1);
});

test("a failed full record is read again up to 3 times with half the parallel calls, then logged once", async () => {
  fake.failPersonAlways("resource:7");
  const end = await fullRun(engine, "first");
  assert.equal(end.state, "done");
  assert.equal(
    fake.calls.getResourceInformation,
    120 - 1 + 4,
    "the failing person is read 1 + 3 times, every other once"
  );
  const { rows } = await db.query("select object, crm_id from crm_sync_error");
  assert.deepEqual(rows, [{ object: "person", crmId: "resource:7" }]);
});

test("CRM_SYNC_PARALLEL sets how many people are read at once (default 3, 1 to 12), under the pace", async () => {
  /* A call takes 30 s on the test's clock and the pace starts one call a second: without the setting's limit up to 30 calls would be
     in flight at once. (Before the pace the default was 6; it is 3 since the pace control.) */
  const settings: [string | undefined, number][] = [
    ["2", 2 * 2],
    ["12", 2 * 12],
    [undefined, 2 * 3],
    ["99", 2 * 3],
    ["0", 2 * 3]
  ];
  for (const [setting, max] of settings) {
    await scratch.empty();
    fake = createFakeCrm({ seed: 5, ...SMALL });
    fake.setLatency(30000);
    const e = engineOf(createSyncEngine, db, fake, { CRM_SYNC_PARALLEL: setting });
    await fullRun(e, "first");
    assert.ok(fake.maxInFlight <= max, `setting ${setting}: ${fake.maxInFlight} calls at once, at most ${max}`);
    assert.ok(fake.maxInFlight >= Math.min(max, 4), `setting ${setting}: only ${fake.maxInFlight} calls at once`);
  }
});

test("a client's contacts, a need's client and an action's client are linked after the run", async () => {
  await fullRun(engine, "first");
  const {
    rows: [r]
  }: import("../../db/database.ts").Rows<{ contacts: number; needs: number; own: number; bad: number }> =
    await db.query(`select count(*) filter (where about_kind = 'contact' and company_id is not null) as contacts,
    count(*) filter (where about_kind = 'opportunity' and company_id is not null) as needs, count(*) filter (where about_kind = 'company' and company_id = about_id) as own,
    count(*) filter (where about_kind in ('candidate','resource') and about_id like '%:%') as bad from crm_action`);
  assert.ok(r.contacts > 0 && r.needs > 0 && r.own > 0, JSON.stringify(r));
  assert.equal(r.bad, 0, "an action about a person carries the person's key without a prefix of the kind in about_id");
});
