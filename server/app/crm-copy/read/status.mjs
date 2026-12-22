/* GET /api/v3/copy (PLAN.md 1.1): the state of the copy. The counts are those of crm-copy/tests/_helpers.mjs `copyCounts`, plus the removed people.
   The counts come from the kept counts (kept.mjs): counted once per version of the copy. The version is read in the same statement as the
   running run, so a kept answer costs three small statements and no count. */

import { syncedAtOf } from "./common.mjs";
import { countsOf } from "../schema.mjs";
import { VERSION_SQL, keptValue } from "./kept.mjs";

/** @import { Rows } from "../../db/database.mjs" */
/** @import { SyncRunRow } from "../schema.mjs" */

const COUNT_KEYS = [
  "candidate",
  "resource",
  "company",
  "contact",
  "opportunity",
  "positioning",
  "action",
  "removedPeople"
];

/** @param {import("../schema.mjs").Queryable} db */
const counted = db =>
  countsOf(
    db,
    COUNT_KEYS,
    `select 'company' as object, count(*) as n from crm_company where removed_at is null
      union all select 'contact', count(*) from crm_contact where removed_at is null
      union all select 'opportunity', count(*) from crm_opportunity where removed_at is null
      union all select kind, count(*) from crm_person where removed_at is null group by kind
      union all select 'positioning', count(*) from crm_positioning where removed_at is null
      union all select 'action', count(*) from crm_action where removed_at is null
      union all select 'removedPeople', count(*) from crm_person where removed_at is not null`
  );

/** @param {import("../schema.mjs").Queryable} db */
export async function readStatus(db) {
  /* one row always: the copy's version, and the running run's columns (all null when none runs) */
  /** @type {Promise<Rows<{ copyVersion: string | null } & { [K in "id" | "kind" | "state" | "startedAt" | "heartbeatAt" | "progress"]: SyncRunRow[K] | null }>>} */
  const runNow =
    db.query(`select ${VERSION_SQL} as copy_version, r.id, r.kind, r.state, r.started_at, r.heartbeat_at, r.progress
      from (select 1) one left join lateral (select id, kind, state, started_at, heartbeat_at, progress from crm_sync_run where state = 'running' limit 1) r on true`);
  const filled = syncedAtOf(db);
  /** @type {Promise<Rows<{ endedAt: string, state: SyncRunRow["state"] }>>} */
  const lastEnded = db.query(
    "select ended_at, state from crm_sync_run where state <> 'running' and ended_at is not null order by ended_at desc limit 1"
  );
  const [
    {
      rows: [run]
    },
    syncedAt,
    {
      rows: [ended]
    }
  ] = await Promise.all([runNow, filled, lastEnded]);
  const running = run.id !== null && run.id !== undefined;
  const counts = {
    ...(await keptValue(db, { version: run.copyVersion ?? null, running }, "status-counts", () => counted(db)))
  };
  const lastFailed =
    ended && ended.state === "failed" && (syncedAt === null || ended.endedAt > syncedAt)
      ? { endedAt: ended.endedAt, state: ended.state }
      : null;
  return {
    syncedAt,
    run: running
      ? {
          id: run.id,
          kind: run.kind,
          state: run.state,
          startedAt: run.startedAt,
          heartbeatAt: run.heartbeatAt,
          progress: run.progress
        }
      : null,
    lastFailed,
    counts
  };
}
