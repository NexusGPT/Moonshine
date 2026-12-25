// node --test status.test.ts : GET /api/v3/copy (the state of the copy).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { captureConsole } from "../../tests/scratch-db.ts";
import { copyCounts } from "../../tests/_helpers.ts";
import { enterWorld } from "./_world.ts";
import { call, BASE, assertShape } from "./_call.ts";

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

test("1 the answer has the keys of the shapes file, at every level", async () => {
  const a = await call(db, "GET", BASE);
  assertShape(assert, a, "status");
  assertShape(assert, a.counts, "status.counts", "counts");
  assert.deepEqual([a.mode, a.available], ["real", true]);
  assert.equal(a.crm, "not-wired", "no CRM call is wired in this test");
  assertShape(assert, a.run, "status.run", "run");
});

test("1 every count equals the direct count of the lines not marked removed, and removedPeople counts the marked people", async () => {
  const a = await call(db, "GET", BASE);
  const want = await copyCounts(db);
  for (const k of ["candidate", "resource", "company", "contact", "opportunity", "positioning", "action"])
    assert.equal(a.counts[k], want[k], `counts.${k}`);
  const {
    rows: [r]
  } = await db.query("select count(*) as n from crm_person where removed_at is not null");
  assert.equal(r.n, 3, "the world holds three removed people");
  assert.equal(a.counts.removedPeople, r.n);
  assert.equal(a.counts.candidate + a.counts.resource, 25000 - 3, "a removed person is in no count");
  assert.equal(a.counts.company, 1624, "1,624 + the planted big client - the removed client");
});

test("1 goneInUse is empty while nobody of the removed is in a need or a conversation, or it cannot be told", async () => {
  assert.deepEqual((await call(db, "GET", BASE)).goneInUse, []);
});

test("1 run is the running one; lastFailed is a failure newer than the last whole one; when it was copied is not said here", async () => {
  const a = await call(db, "GET", BASE);
  const {
    rows: [d]
  } = await db.query("select max(ended_at) as at from crm_sync_run where state = 'done'");
  assert.ok(d.at, "the engine's full run is done");
  assert.equal("syncedAt" in a, false);
  assert.equal(a.run.id, "zz-running");
  assert.deepEqual([a.run.kind, a.run.state], ["manual", "running"]);
  assert.deepEqual(a.run.progress, { candidate: { total: 5, read: 2 } });
  assert.deepEqual(Object.keys(a.lastFailed).sort(), ["endedAt", "state"]);
  assert.equal(a.lastFailed.state, "failed");
  assert.ok(a.lastFailed.endedAt > d.at);
});
