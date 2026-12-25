/* The crm-copy job on the CRM connector of the settings (schedule/crm-copy.ts): it copies once a day, goes on with
   a copy left at its place, and erases.
   A scratch database (tests/_scratch.ts); invented data only.
   Run: DATABASE_URL=... node --test server/app/schedule/tests/crm-copy.test.ts */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { ConnectorError } from "../../../connectors/errors.ts";
import { createFixtureCrm } from "../../../connectors/fixtures/crm/index.mjs";
import { type CrmSource, engineFor, statusOf, wireCrmSyncConnector } from "../../crm-copy/engine.ts";
import { ensureCrmCopy } from "../../crm-copy/schema.ts";
import type { Rows } from "../../db/database.ts";
import { copyJobRan, jobsStarted } from "../daily.ts";
import { NOT_WIRED_NOTE, SAMPLE_NOTE, runCrmCopy } from "../crm-copy.ts";
import { putDoc, scratchDatabase } from "./_scratch.ts";

let scratch: Awaited<ReturnType<typeof scratchDatabase>>;
let crm: CrmSource;
let asked = 0;
let fails = true;
const mode = process.env.CRM_MODE;

before(async () => {
  delete process.env.CRM_MODE;
  scratch = await scratchDatabase();
  await ensureCrmCopy(scratch.db);
  const { connector: c } = createFixtureCrm();
  const connector: typeof c = {
    ...c,
    listPeople: async input => {
      asked++;
      if (fails) throw Object.assign(new ConnectorError("rate-limited"), { retryAfter: 600 });
      return c.listPeople(input);
    }
  };
  crm = { name: "fixture", connector: async () => connector };
});
after(async () => {
  wireCrmSyncConnector(null);
  if (mode !== undefined) process.env.CRM_MODE = mode;
  await scratch.drop();
});
beforeEach(async () => {
  await scratch.db.query("truncate crm_sync_run cascade");
  await scratch.db.query("delete from app_state");
  wireCrmSyncConnector(async () => crm);
  asked = 0;
  fails = true;
});
const inMinutes = (n: number) => new Date(Date.now() + n * 60_000);
const job = async (now = new Date()) => (await runCrmCopy({ db: scratch.db, now })).note;
const last = async () => {
  const { rows }: Rows<{ id: string; state: string }> = await scratch.db.query("select id, state from crm_sync_run");
  return rows[0];
};
/** A copy the CRM asked to wait ten minutes, by the button's own engine. */
async function paused() {
  const engine = engineFor(scratch.db, { crm });
  await engine.start({ kind: "manual" });
  await engine.idle();
  assert.equal((await last()).state, "stopped");
  fails = false;
  asked = 0;
  return { engine, id: (await last()).id };
}

/* ---------- once a day, from 05:00 in Brussels, the zone of the settings ---------- */
const DAY = 24 * 60;
/** A day of the test, at an hour of Brussels in winter. */
const on = (day: number, hour: string) => new Date(`2026-12-${String(day).padStart(2, "0")}T${hour}:00+01:00`);
/** The job at an hour, and the run it started: the times the database wrote are put at that hour, as they are when no clock is moved. */
async function jobAt(now: Date) {
  const note = await job(now);
  const id = /nightly run (\S+) started/.exec(note ?? "")?.[1];
  if (!id) return note;
  await engineFor(scratch.db, { crm }).idle();
  await scratch.db.query("update crm_sync_run set started_at = $2, ended_at = $2 where id = $1", [id, now]);
  const { rows }: Rows<{ kind: string }> = await scratch.db.query("select kind from crm_sync_run where id = $1", [id]);
  return rows[0].kind;
}
const connected = (at: Date, test?: { state: string; at: string }) =>
  putDoc(scratch.db, "@server/connector-keys", { "crm/fixture": { at: at.toISOString(), ...(test ? { test } : {}) } });

test("nothing at 04:59, one copy at 05:00, none at 05:05 nor at noon, one the next day", async () => {
  fails = false;
  await connected(on(7, "10:00"));
  assert.equal(await jobAt(on(8, "05:00")), "nightly");
  assert.equal(await jobAt(on(9, "04:59")), "no run due");
  assert.equal(await jobAt(on(9, "05:00")), "nightly");
  for (const hour of ["05:05", "12:00", "23:55"]) assert.equal(await jobAt(on(9, hour)), "no run due", hour);
  assert.equal(await jobAt(on(10, "04:59")), "no run due");
  assert.equal(await jobAt(on(10, "05:00")), "nightly");
});

test("a server that was off at 05:00 copies at its first look after", async () => {
  fails = false;
  assert.equal(await jobAt(on(9, "05:00")), "nightly", "a key of the server's own settings counts as connected");
  assert.equal(await jobAt(on(12, "13:20")), "nightly");
  assert.equal(await jobAt(on(12, "13:25")), "no run due");
  assert.equal(await jobAt(on(13, "05:00")), "nightly");
});

test("a key accepted, or a CRM picked, at 10:00: nothing before the next 05:00, while somebody may still choose whom to copy", async () => {
  fails = false;
  const rows: [string, object][] = [
    ["@server/connector-keys", { "crm/fixture": { at: on(9, "10:00").toISOString() } }],
    ["@server/connector-choice", { crm: { name: "fixture", by: "u1", at: on(9, "10:00").toISOString() } }]
  ];
  for (const [key, value] of rows) {
    await scratch.db.query("truncate crm_sync_run cascade");
    await scratch.db.query("delete from app_state");
    await putDoc(scratch.db, key, value);
    for (const now of [on(9, "10:05"), on(9, "23:00"), on(10, "04:59")])
      assert.equal(await jobAt(now), "no run due", key);
    assert.equal(await jobAt(on(10, "05:00")), "nightly", key);
  }
});

test("a copy made by hand after 05:00, or one that ended after it, is the day's", async () => {
  fails = false;
  const made = (id: string, started: Date, ended: Date) =>
    scratch.db.query(
      `insert into crm_sync_run (id, kind, state, started_at, ended_at, progress)
       values ($1, 'manual', 'done', $2, $3, '{"engine":"connector","connector":"fixture"}')`,
      [id, started, ended]
    );
  await made("by-hand", on(9, "09:00"), on(9, "09:02"));
  assert.equal(await jobAt(on(9, "09:05")), "no run due");
  assert.equal(await jobAt(on(10, "05:00")), "nightly");
  await made("long", on(11, "04:50"), on(11, "05:03"));
  assert.equal(await jobAt(on(11, "05:05")), "no run due");
});

test("a refused key is not tried again each night, but after it passed a test; another failure is tried again the next night", async () => {
  fails = false;
  const failed = (error: string) =>
    scratch.db.query(
      `insert into crm_sync_run (id, kind, state, started_at, ended_at, progress)
       values ($1, 'nightly', 'failed', $2, $2, jsonb_build_object('engine', 'connector', 'connector', 'fixture', 'error', $1::text))`,
      [error, on(8, "05:00")]
    );
  await failed("refused");
  await connected(on(1, "10:00"), { state: "connected", at: on(7, "10:00").toISOString() });
  for (const day of [9, 10]) assert.equal(await jobAt(on(day, "05:00")), "no run due");
  await connected(on(1, "10:00"), { state: "failed", at: on(10, "10:00").toISOString() });
  assert.equal(await jobAt(on(11, "05:00")), "no run due");
  assert.equal(asked, 0);
  await connected(on(1, "10:00"), { state: "connected", at: on(11, "10:00").toISOString() });
  assert.equal(await jobAt(on(12, "05:00")), "nightly");
  await scratch.db.query("truncate crm_sync_run cascade");
  await failed("unavailable");
  assert.equal(await jobAt(on(9, "05:00")), "nightly");
});

test("a copy that waits since yesterday gives way to the night's, which reads everything from its first page; one of this night goes on", async () => {
  const { id } = await paused();
  await scratch.db.query("update crm_sync_run set started_at = now() - interval '26 hours'");
  const next = await job(inMinutes(DAY));
  assert.match(next ?? "", /^nightly run \S+ started$/);
  assert.doesNotMatch(next ?? "", new RegExp(id));
  await engineFor(scratch.db, { crm }).idle();
  const { rows }: Rows<{ id: string; state: string }> = await scratch.db.query(
    "select id, state from crm_sync_run order by started_at"
  );
  assert.deepEqual(
    rows.map(r => r.state),
    ["stopped", "done"]
  );
});

test("of two looks at once, one starts the copy of the night", async () => {
  fails = false;
  const both = await Promise.all([job(on(9, "05:00")), job(on(9, "05:00"))]);
  assert.equal(both.filter(note => note?.startsWith("nightly run")).length, 1);
  await engineFor(scratch.db, { crm }).idle();
});

test("the sample CRM is never copied by the night", async () => {
  const sample = await crm.connector();
  wireCrmSyncConnector(async () => ({ ...crm, name: "sample", connector: async () => sample }));
  assert.equal(await job(on(9, "05:00")), "no run due", "whatever the connector says of itself");
  assert.equal(asked, 0);
});

test("the promise of a copy each day is made only where the job runs", async () => {
  fails = false;
  jobsStarted(null);
  copyJobRan(on(1, "05:00"));
  const s = { crm };
  await engineFor(scratch.db, s).start({ kind: "manual" });
  await engineFor(scratch.db, s).idle();
  const daily = async (source = s) => (await statusOf(scratch.db, source)).copy.daily;
  assert.equal(await daily(), undefined, "nobody starts it");
  jobsStarted("caller");
  assert.equal(await daily(), undefined, "somebody outside has to, and nobody did");
  copyJobRan(new Date());
  assert.equal(await daily(), true, "somebody did today");
  copyJobRan(on(1, "05:00"));
  jobsStarted("timer");
  assert.equal(await daily(), true);
  assert.equal(await daily({ crm: { ...crm, refused: async () => new ConnectorError("not-connected") } }), undefined);
  jobsStarted(null);
});

test("a paused copy goes on once its time came, not before", async () => {
  const { engine, id } = await paused();
  assert.equal(await job(inMinutes(9)), "no run due");
  assert.equal(await job(inMinutes(11)), `run ${id} resumed`);
  await engine.idle();
  assert.equal((await last()).state, "done");
});

test("a sample CRM, one without its key, and no CRM: nothing is asked", async () => {
  await paused();
  const sample = await crm.connector();
  assert.ok(sample);
  wireCrmSyncConnector(async () => ({ ...crm, connector: async () => ({ ...sample, sample: true }) }));
  assert.equal(await job(inMinutes(11)), SAMPLE_NOTE);
  wireCrmSyncConnector(async () => ({ ...crm, refused: async () => new ConnectorError("not-connected") }));
  assert.equal(await job(inMinutes(11)), NOT_WIRED_NOTE);
  wireCrmSyncConnector(async () => null);
  assert.equal(await job(inMinutes(11)), NOT_WIRED_NOTE);
  assert.equal(asked, 0);
});

test("a key typed since may open another account: the place in the old one is left, by the job and by Copy now", async () => {
  const { engine, id } = await paused();
  await putDoc(scratch.db, "@server/connector-keys", { "crm/fixture": { at: inMinutes(1).toISOString() } });
  assert.equal(await job(inMinutes(11)), "no run due");
  assert.equal(asked, 0);
  const again = await engine.start({ kind: "manual" });
  assert.notEqual(again.id, id);
  await engine.idle();
});

test("each tick erases a batch: with no CRM, with the sample, and after a copy that failed; a document that does not read stops the erasing only", async () => {
  const gone = (id: string) =>
    scratch.db.query(
      `insert into crm_person (id, kind, crm_id, raw_list, removed_at)
       values ('candidate:' || $1, 'candidate', $1, '{"connector":"left"}', now() - interval '31 days')`,
      [id]
    );
  const here = async () =>
    (await scratch.db.query("select 1 from crm_person where removed_at is not null")).rows.length;
  wireCrmSyncConnector(async () => null);
  await gone("e1");
  await putDoc(scratch.db, "x.needs", { v: 1, d: "lost" });
  assert.equal(await job(), NOT_WIRED_NOTE);
  assert.equal(await here(), 1);
  await scratch.db.query("delete from app_state");
  assert.equal(await job(), NOT_WIRED_NOTE);
  assert.equal(await here(), 0);

  await gone("e2");
  assert.equal((await runCrmCopy({ db: scratch.db, crm: { mode: "sample" }, now: new Date() })).note, SAMPLE_NOTE);
  assert.equal(await here(), 0);

  await gone("e3");
  wireCrmSyncConnector(async () => ({
    ...crm,
    connector: async () => {
      throw new Error("the connector does not load");
    }
  }));
  await assert.rejects(job(), /the connector does not load/);
  assert.equal(await here(), 0);
});
