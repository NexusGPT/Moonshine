/* Tests of the timer (connectors/scheduled-jobs/timer/) without a database: a test clock, ticks called by the test.
   A job is due at each multiple of its period (everyMinutes) counted from 1970-01-01 00:00 UTC; the timer runs it once
   per due time. Invented job names only.
   Run: node --test connectors/scheduled-jobs/timer/timer.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createTimer, dueOf } from "./lib/jobs.mjs";
import create from "./index.mjs";

const MIN = 1000; // a test minute: 1 s of the test clock
const quiet = () => {};

function clockAt(t) {
  const c = { t, now: () => c.t };
  return c;
}

test("dueOf: the start of the period a moment falls in", () => {
  assert.equal(dueOf(0, 1, MIN), 0);
  assert.equal(dueOf(999, 1, MIN), 0);
  assert.equal(dueOf(1000, 1, MIN), 1000);
  assert.equal(dueOf(7_500, 5, MIN), 5_000);
});

test("start answers the running names; a job runs once per due time, never before its first due time", async () => {
  const clock = clockAt(10_500);
  const calls = [];
  const t = createTimer({ minuteMs: MIN, now: clock.now, tickMs: 0, log: quiet });
  const r = await t.start({
    jobs: [
      { name: "digest-invented", everyMinutes: 1 },
      { name: "sweep-invented", everyMinutes: 2 }
    ],
    run: async n => {
      calls.push(n);
      return { ok: true };
    }
  });
  assert.deepEqual(r, { running: ["digest-invented", "sweep-invented"] });
  await t.tick();
  assert.deepEqual(calls, [], "nothing runs before the next due time");
  clock.t = 11_000;
  await t.tick();
  await t.tick();
  assert.deepEqual(calls, ["digest-invented"], "one run at 11 s, however many ticks");
  clock.t = 12_100;
  await t.tick();
  assert.deepEqual(calls.sort(), ["digest-invented", "digest-invented", "sweep-invented"]);
  assert.deepEqual(await t.stop(), { stopped: true });
  clock.t = 20_000;
  await t.tick();
  assert.equal(calls.length, 3, "nothing runs after stop()");
});

test("a run that throws or answers a wrong shape is kept as failed; the timer goes on", async () => {
  const clock = clockAt(0);
  let n = 0;
  const t = createTimer({ minuteMs: MIN, now: clock.now, tickMs: 0, log: quiet });
  await t.start({
    jobs: [{ name: "flaky-invented", everyMinutes: 1 }],
    run: async () => {
      n += 1;
      if (n === 1) throw new Error("invented failure");
      if (n === 2) return JSON.parse('{ "done": 1 }');
      return { ok: true, note: "fine" };
    }
  });
  clock.t = 1_000;
  await t.tick();
  assert.deepEqual((await t.leaseOf("flaky-invented"))?.state, "failed");
  clock.t = 2_000;
  await t.tick();
  const second = await t.leaseOf("flaky-invented");
  assert.equal(second?.state, "failed");
  assert.match(String(second?.note), /wrong shape/);
  clock.t = 3_000;
  await t.tick();
  const third = await t.leaseOf("flaky-invented");
  assert.deepEqual([third?.state, third?.note, third?.due], ["done", "fine", 3_000]);
  await t.stop();
});

test("a run still going at its next due time: that due time is skipped, never run twice at once", async () => {
  const clock = clockAt(0);
  let open = 0,
    most = 0,
    /** @type {(value?: unknown) => void} */
    release = () => {};
  const t = createTimer({ minuteMs: MIN, now: clock.now, tickMs: 0, log: quiet });
  await t.start({
    jobs: [{ name: "slow-invented", everyMinutes: 1 }],
    run: async () => {
      open += 1;
      most = Math.max(most, open);
      await new Promise(ok => {
        release = ok;
      });
      open -= 1;
      return { ok: true };
    }
  });
  clock.t = 1_000;
  const first = t.tick();
  await new Promise(ok => setImmediate(ok));
  clock.t = 2_000;
  await t.tick();
  assert.equal(most, 1);
  release();
  await first;
  await t.stop();
});

test("start refuses an input of a wrong shape with ConnectorError invalid", async () => {
  const t = createTimer({ minuteMs: MIN, tickMs: 0, log: quiet });
  await assert.rejects(t.start({ jobs: [{ name: "Bad Name", everyMinutes: 1 }], run: async () => ({ ok: true }) }), {
    code: "invalid"
  });
  await assert.rejects(
    t.start({ jobs: [{ name: "zero-invented", everyMinutes: 0 }], run: async () => ({ ok: true }) }),
    { code: "invalid" }
  );
  await assert.rejects(t.start({ jobs: [], run: JSON.parse('"not a function"') }), { code: "invalid" });
});

test("the connector: label, start/stop of the contract, connect.test without a database answers failed with a reason", async () => {
  const c = await create({ settings: null, env: {}, db: null });
  assert.equal(typeof c.label, "string");
  const r = await c.connect.test();
  assert.equal(r.state, "failed");
  assert.ok(r.reason != null);
  assert.match(r.reason, /database/);
  assert.deepEqual(
    await c.start({ jobs: [{ name: "contract-invented", everyMinutes: 60 }], run: async () => ({ ok: true }) }),
    { running: ["contract-invented"] }
  );
  assert.deepEqual(await c.stop(), { stopped: true });
});
