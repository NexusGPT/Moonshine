/* Shared pieces of the tests of the import engine (the file name starts with "_": not a test file). */

import { countsOf } from "../schema.mjs";

/** @import { Queryable } from "../schema.mjs" */

export const OBJECTS = ["company", "contact", "opportunity", "candidate", "resource", "positioning", "action"];
/** @type {Record<string, string>} */
export const TABLE = {
  company: "crm_company",
  contact: "crm_contact",
  opportunity: "crm_opportunity",
  positioning: "crm_positioning",
  action: "crm_action"
};

/** The lines of the copy not marked removed, per object (the same shape as `counts` of GET /api/v3/crm-sync). @param {Queryable} db */
export const copyCounts = db =>
  countsOf(
    db,
    OBJECTS,
    `
    select 'company' as object, count(*) as n from crm_company where removed_at is null
    union all select 'contact', count(*) from crm_contact where removed_at is null
    union all select 'opportunity', count(*) from crm_opportunity where removed_at is null
    union all select kind, count(*) from crm_person where removed_at is null group by kind
    union all select 'positioning', count(*) from crm_positioning where removed_at is null
    union all select 'action', count(*) from crm_action where removed_at is null`
  );

/** Every table of the copy as text, one string per table: for the "never stored" and the "never printed" checks. @param {Queryable} db @param {string} table */
export async function tableText(db, table) {
  /** @type {import("../../db/database.mjs").Rows<{ text: string | null }>} */
  const { rows } = await db.query(`select string_agg(t::text, E'\\n') as text from ${table} t`);
  return rows[0].text ?? "";
}

export const ALL_TABLES = [
  "crm_company",
  "crm_contact",
  "crm_opportunity",
  "crm_person",
  "crm_positioning",
  "crm_action",
  "crm_sync_run",
  "crm_sync_error"
];

/**
 * A clock that waits no real time: sleep(ms) resolves when the clock reaches its time, and the clock jumps to the earliest waiting
 * time as soon as Node has nothing else ready to run (setImmediate). Timers resolve in time order; the clock never goes back.
 * @typedef {ReturnType<typeof virtualClock>} Clock
 */
export function virtualClock(startMs = Date.parse("2026-12-06T09:00:00Z")) {
  let t = startMs,
    seq = 0,
    scheduled = false;
  /** @type {{ at: number, seq: number, resolve: (value?: unknown) => void }[]} */
  const timers = [];
  const fire = () => {
    scheduled = false;
    if (!timers.length) return;
    timers.sort((a, b) => a.at - b.at || a.seq - b.seq);
    if (timers[0].at > t) t = timers[0].at;
    while (timers.length && timers[0].at <= t) timers.shift()?.resolve();
    if (timers.length) schedule();
  };
  const schedule = () => {
    if (!scheduled) {
      scheduled = true;
      setImmediate(fire);
    }
  };
  return {
    now: () => t,
    /** Moves the clock forward (a test's "the next day"). */
    advance: (/** @type {number} */ ms) => {
      t += ms;
    },
    /** @param {number} ms @returns {Promise<unknown>} */
    sleep: ms =>
      new Promise(resolve => {
        if (!(ms > 0)) {
          setImmediate(resolve);
          return;
        }
        timers.push({ at: t + ms, seq: seq++, resolve });
        schedule();
      })
  };
}

/** What a run needs of a clock. @typedef {Pick<Clock, "now" | "sleep">} RunClock */
/** The engine of a test: the fake as the CRM tool, no waiting between retries, and the fake's and the engine's clock a
    virtualClock (the pace waits no real time).
    @param {typeof import("../run.mjs").createSyncEngine} createSyncEngine @param {import("../schema.mjs").Database} db
    @param {{ execute: import("../call.mjs").Execute, clock?: RunClock, useClock?: (clock: RunClock) => void }} fake
    @param {Partial<NodeJS.ProcessEnv>} [env] @param {RunClock} [clock] */
export function engineOf(createSyncEngine, db, fake, env = {}, clock = fake.clock ?? virtualClock()) {
  fake.clock = clock;
  if (typeof fake.useClock === "function") fake.useClock(clock);
  return createSyncEngine({
    db,
    execute: fake.execute,
    env: { CRM_SYNC_PARALLEL: "6", ...env },
    retryWaitMs: 0,
    now: clock.now,
    sleep: clock.sleep
  });
}

/** @typedef {Pick<ReturnType<typeof import("../run.mjs").createSyncEngine>, "start" | "runLoop">} Runner */
/** Starts a run without its loop, and answers its id; an error when it did not start. @param {Runner} engine @param {string} [kind] */
export async function startRun(engine, kind = "first") {
  const s = await engine.start({ kind, by: "test", autorun: false });
  if (!s.started) throw new Error(`the run did not start: ${s.reason}`);
  return s;
}

/** One whole run, started and driven to its end in the test's own flow. @param {Runner} engine @param {string} [kind] */
export async function fullRun(engine, kind = "first") {
  const s = await startRun(engine, kind);
  const end = await engine.runLoop(s.id);
  return { id: s.id, ...end };
}
