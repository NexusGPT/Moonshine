/* One timer process of lease.test.mjs (a test part): the timer on the database TIMER_TEST_DB with a test minute of
   TIMER_TEST_MINUTE_MS, one job "count-invented" every minute; each run writes a row (name, pid, at_ms) into timer_runs.
   Prints "ready" once started; stops on SIGTERM. */

import { createRequire } from "node:module";
import { createTimer } from "../lib/jobs.mjs";

const pg = createRequire(import.meta.url)("pg");
const pool = new pg.Pool({ connectionString: process.env.TIMER_TEST_DB, max: 3 });
const timer = createTimer({ db: pool, minuteMs: Number(process.env.TIMER_TEST_MINUTE_MS), tickMs: 20, log: () => {} });
await timer.start({
  jobs: [{ name: "count-invented", everyMinutes: 1 }],
  run: async (name) => {
    await pool.query("insert into timer_runs (name, pid, at_ms) values ($1, $2, $3)", [name, process.pid, Date.now()]);
    return { ok: true };
  },
});
// the timer's interval does not hold a process open (a server's listener does): this one holds it until SIGTERM
const alive = setInterval(() => {}, 60_000);
process.stdout.write("ready\n");
process.on("SIGTERM", async () => {
  clearInterval(alive);
  await timer.stop();
  await pool.end();
  process.exit(0);
});
