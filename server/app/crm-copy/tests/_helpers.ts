/* Shared pieces of the tests of the import engine (the file name starts with "_": not a test file). */

import { countsOf } from "../schema.ts";

import type { Queryable } from "../schema.ts";

export const OBJECTS = ["company", "contact", "opportunity", "candidate", "resource", "positioning", "action"];
export const TABLE: Record<string, string> = {
  company: "crm_company",
  contact: "crm_contact",
  opportunity: "crm_opportunity",
  positioning: "crm_positioning",
  action: "crm_action"
};

/** The lines of the copy not marked removed, per object (the same shape as `counts` of GET /api/v3/crm-sync). */
export const copyCounts = (db: Queryable) =>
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

/** Every table of the copy as text, one string per table: for the "never stored" and the "never printed" checks. */
export async function tableText(db: Queryable, table: string) {
  const { rows }: import("../../db/database.ts").Rows<{ text: string | null }> = await db.query(
    `select string_agg(t::text, E'\\n') as text from ${table} t`
  );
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

/** A clock that waits no real time: sleep(ms) resolves when the clock reaches its time, and the clock jumps to the earliest waiting
   time as soon as Node has nothing else ready to run (setImmediate). Timers resolve in time order; the clock never goes back. */
export type Clock = ReturnType<typeof virtualClock>;
export function virtualClock(startMs = Date.parse("2026-12-06T09:00:00Z")) {
  let t = startMs,
    seq = 0,
    scheduled = false;
  const timers: { at: number; seq: number; resolve: (value?: unknown) => void }[] = [];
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
    advance: (ms: number) => {
      t += ms;
    },
    sleep: (ms: number): Promise<unknown> =>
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

/** What a run needs of a clock. */
export type RunClock = Pick<Clock, "now" | "sleep">;
/**
 * The engine of a test: the fake as the CRM tool, no waiting between retries, and the fake's and the engine's clock a
 * virtualClock (the pace waits no real time).
 */
export function engineOf(
  createSyncEngine: typeof import("../run.ts").createSyncEngine,
  db: import("../schema.ts").Database,
  fake: { execute: import("../call.ts").Execute; clock?: RunClock; useClock?: (clock: RunClock) => void },
  env: Partial<NodeJS.ProcessEnv> = {},
  clock: RunClock = fake.clock ?? virtualClock()
) {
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

export type Runner = Pick<ReturnType<typeof import("../run.ts").createSyncEngine>, "start" | "runLoop">;
/** Starts a run without its loop, and answers its id; an error when it did not start. */
export async function startRun(engine: Runner, kind: string = "first") {
  const s = await engine.start({ kind, by: "test", autorun: false });
  if (!s.started) throw new Error(`the run did not start: ${s.reason}`);
  return s;
}

/** One whole run, started and driven to its end in the test's own flow. */
export async function fullRun(engine: Runner, kind: string = "first") {
  const s = await startRun(engine, kind);
  const end = await engine.runLoop(s.id);
  return { id: s.id, ...end };
}
