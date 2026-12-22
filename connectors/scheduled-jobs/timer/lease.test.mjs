/* Tests of the timer's lease on a real Postgres: one run per due time across processes.
   A scratch database ms_scratch_scheduled_jobs_timer_<pid>_<hex>, made on the server DATABASE_URL names
   (server/app/db/test-server.mjs), dropped at the end. Invented job names only.
   Two OS processes (tests/timer-process.mjs) run the same job on the one database with a 300 ms test minute; every run
   writes one row; each due time has one row.
   Run: node --test connectors/scheduled-jobs/timer/lease.test.mjs */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createTimer, LEASE_PREFIX } from "./lib/jobs.mjs";
import { testDatabaseUrl } from "../../../server/app/db/test-server.mjs";

const pg = createRequire(import.meta.url)("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROC = path.join(HERE, "tests/timer-process.mjs");
const ADMIN = testDatabaseUrl("postgres");
const quiet = () => {};

let scratchName, scratchUrl, pool;

describe("the timer's lease on one database", () => {
  before(async () => {
    scratchName = `ms_scratch_scheduled_jobs_timer_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(ADMIN);
    u.pathname = `/${scratchName}`;
    scratchUrl = u.toString();
    const admin = new pg.Client({ connectionString: ADMIN });
    await admin.connect();
    await admin.query(`create database "${scratchName}"`);
    await admin.end();
    pool = new pg.Pool({ connectionString: scratchUrl, max: 6 });
    await pool.query(
      "create table timer_runs (name text not null, pid int not null, at_ms bigint not null, due bigint)"
    );
  });

  after(async () => {
    if (pool) await pool.end();
    if (!scratchName) return;
    const admin = new pg.Client({ connectionString: ADMIN });
    await admin.connect();
    await admin.query(`drop database if exists "${scratchName}" with (force)`);
    await admin.end();
  });

  it("two timers on one database and one clock: one run per due time; the lease document says who ran it", async () => {
    const clock = { t: 59_500 };
    const runs = [];
    const mk = who => createTimer({ db: pool, minuteMs: 1000, tickMs: 0, now: () => clock.t, holder: who, log: quiet });
    const a = mk("a"),
      b = mk("b");
    /** @type {[typeof a, string][]} */
    const pair = [
      [a, "a"],
      [b, "b"]
    ];
    for (const [t, who] of pair)
      await t.start({
        jobs: [{ name: "pair-invented", everyMinutes: 1 }],
        run: async n => {
          runs.push([n, who]);
          return { ok: true, note: `ran by ${who}` };
        }
      });
    for (const s of [60_000, 61_000, 62_000]) {
      clock.t = s;
      await Promise.all([a.tick(), b.tick(), a.tick(), b.tick()]);
    }
    assert.equal(runs.length, 3, JSON.stringify(runs));
    const row = (
      await pool.query("select value, updated_by from app_state where key = $1", [LEASE_PREFIX + "pair-invented"])
    ).rows[0];
    assert.equal(row.value.due, 62_000);
    assert.equal(row.value.state, "done");
    assert.match(row.value.note, /^ran by [ab]$/);
    assert.equal(row.updated_by, "scheduled-jobs/timer");
    await a.stop();
    await b.stop();
  });

  it("two processes on one database run a due job once", async () => {
    const MINUTE = 300;
    const kids = [0, 1].map(() =>
      spawn(process.execPath, [PROC], {
        env: { ...process.env, TIMER_TEST_DB: scratchUrl, TIMER_TEST_MINUTE_MS: String(MINUTE) },
        stdio: ["ignore", "pipe", "inherit"]
      })
    );
    const ready = kids.map(
      k =>
        new Promise((ok, no) => {
          let out = "";
          k.stdout.on("data", d => {
            out += d;
            if (out.includes("ready")) ok(undefined);
          });
          k.on("exit", code => no(new Error(`a timer process ended early: ${code}`)));
        })
    );
    await Promise.all(ready);
    const from = Date.now();
    await new Promise(ok => setTimeout(ok, MINUTE * 7));
    const to = Date.now();
    assert.deepEqual(
      kids.map(k => k.exitCode),
      [null, null],
      "both timer processes ran the whole time"
    );
    const ended = kids.map(k => new Promise(ok => k.once("exit", ok)));
    for (const k of kids) k.kill("SIGTERM");
    await Promise.all(ended);
    const rows = (
      await pool.query("select pid, at_ms, due from timer_runs where name = 'count-invented' order by at_ms")
    ).rows;
    // one run per due time: the due time is the one of the timer's own lease, never the clock of the run (a run that starts late stays in its due time)
    const dues = rows.map(r => Number(r.due));
    assert.ok(
      dues.every(d => Number.isFinite(d) && d > 0),
      `a run with no due time: ${JSON.stringify(rows)}`
    );
    assert.deepEqual(dues, [...new Set(dues)], `two runs in one due time: ${JSON.stringify(rows)}`);
    const dueTimes = Math.floor(to / MINUTE) - Math.floor(from / MINUTE);
    assert.ok(rows.length >= dueTimes - 1 && rows.length >= 4, `${rows.length} runs for ${dueTimes} due times`);
    assert.equal(new Set(rows.map(r => r.pid)).size >= 1, true);
  });
});
