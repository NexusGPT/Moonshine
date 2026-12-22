/* What a run of the import saves in crm_sync_run, to resume from: where it is (cursor) and its counters (progress).
   Both are jsonb this engine wrote itself; a run saved with neither (isCursor, isProgress) starts from the first ones. */

import { isObject } from "./common.mjs";
import { LISTS } from "./lists.mjs";

/** @import { Queryable, SyncRunRow } from "./schema.mjs" */
/** @import { Rows } from "../db/database.mjs" */
/** @import { DetailObject } from "./details.mjs" */

/** The codes of an error line a later run reads again (R8). */
export const RETRYABLE_CODES = Object.freeze(["unavailable", "rate-limited", "internal"]);

/** @type {DetailObject[]} */
export const DETAIL_OBJECTS = ["opportunity", "company", "person"];
/** @type {import("./lists.mjs").ListObject[]} */
export const OBJECTS = ["company", "contact", "opportunity", "candidate", "resource", "positioning", "action"];

/**
 * @typedef {{
 *   phase: "list", object: string, page: number, pages: number | null, rowsPerPage: number | null,
 *   total: number | null, ok: boolean
 * }} ListCursor
 * @typedef {{ phase: "detail", object: DetailObject, after: string, entered: boolean }} DetailCursor
 * @typedef {{ phase: "domain", after: string }} DomainCursor
 * @typedef {ListCursor | DetailCursor | DomainCursor | { phase: "link" } | { phase: "end" }} Cursor
 */
/**
 * @typedef {{ total: number | null, read: number, written: number, failed: number, pagesFailed: number }} ListCounts
 * @typedef {{ due: number, read: number, failed: number, workMs: number }} DetailCounts
 * @typedef {{
 *   objects: Record<string, ListCounts>,
 *   details: Record<string, DetailCounts>,
 *   domains: { read: number, set: number },
 *   speed?: { atPeople: number, peoplePerMinute: number, minutesLeft: number, at: string },
 *   pace?: ReturnType<import("./pace.mjs").Pace["state"]>,
 *   calls?: import("./pace.mjs").CallCounts,
 *   callsByDay?: Record<string, number>,
 *   error?: string
 * }} Progress
 */

/**
 * @typedef {Pick<SyncRunRow, "id" | "kind" | "state" | "startedAt" | "cursor" | "progress">} Run
 * @typedef {{ object: string, crm_id: string, code: string }} ErrorLine a line of crm_sync_error
 * @typedef {{ ended: boolean, state: string }} StepEnd how a step ended
 * @typedef {StepEnd & { steps: number, error?: string }} LoopEnd how a loop ended
 */
/**
 * The pace, the caller and the wait of one loop of a run; `caller` and `guard` are made at its first step.
 * @typedef {{
 *   id: string, stopped: boolean, lastBeat: number, signalStop: () => void, pace: import("./pace.mjs").Pace,
 *   guard: import("./pace.mjs").CallGuard | null, caller: import("./call.mjs").CopyCaller | null,
 *   streakRows: { row: ErrorLine, streakId: number }[]
 * }} RunCtx
 */

/** @returns {ListCursor} */
export const firstCursor = () => ({
  phase: "list",
  object: LISTS[0].object,
  page: 1,
  pages: null,
  rowsPerPage: null,
  total: null,
  ok: true
});
/** @returns {Progress} */
export const firstProgress = () => ({
  objects: Object.fromEntries(OBJECTS.map(o => [o, { total: null, read: 0, written: 0, failed: 0, pagesFailed: 0 }])),
  details: Object.fromEntries(DETAIL_OBJECTS.map(o => [o, { due: 0, read: 0, failed: 0, workMs: 0 }])),
  domains: { read: 0, set: 0 }
});

/** @param {unknown} v @returns {v is Cursor} */
export const isCursor = v => isObject(v) && Boolean(v.phase);
/** @param {unknown} v @returns {v is Progress} */
export const isProgress = v => isObject(v) && Boolean(v.objects);
/** What a halted run saved, which may be nothing yet. @param {unknown} v @returns {v is Partial<Progress>} */
export const isPartProgress = v => isObject(v);

/** The cursor after the end of a list: the next list, or the first full records. @param {string} object @returns {Cursor} */
export function afterList(object) {
  const i = LISTS.findIndex(l => l.object === object);
  if (i + 1 < LISTS.length)
    return {
      phase: "list",
      object: LISTS[i + 1].object,
      page: 1,
      pages: null,
      rowsPerPage: null,
      total: null,
      ok: true
    };
  return { phase: "detail", object: DETAIL_OBJECTS[0], after: "", entered: false };
}

/** The lines due for a full record, as { where, args }. A first or manual run reads every line not removed (the lines an earlier run
    left failed included); a nightly run reads the new and changed lines AND the lines an earlier run left in crm_sync_error with a
    code that can be retried (R8).
    @param {Run["kind"]} kind @param {string} object @param {string} key @param {string} runId @returns {{ where: string, args: unknown[] }} */
export const dueOf = (kind, object, key, runId) =>
  kind === "nightly"
    ? {
        where: `removed_at is null and (detail_synced_at is null or crm_updated_at > detail_synced_at or ${key} in (select e.crm_id from crm_sync_error e where e.object = $1 and e.run_id <> $2 and e.code = any($3::text[])))`,
        args: [object, runId, RETRYABLE_CODES]
      }
    : { where: "removed_at is null", args: [] };

/** The calls of all OTHER runs on the UTC day `day` (for the day budget). @param {Queryable} db @param {string} id @param {string} day */
export const callsOfOthers = async (db, id, day) => {
  /** @type {Rows<{ n: string }>} */
  const { rows } = await db.query(
    "select coalesce(sum((progress->'callsByDay'->>$1)::bigint), 0) as n from crm_sync_run where id <> $2",
    [day, id]
  );
  return Number(rows[0].n);
};

/** @param {Queryable} db @param {string} id */
export async function loadRun(db, id) {
  /** @type {Rows<Run>} */
  const { rows } = await db.query(
    "select id, kind, state, started_at, cursor, progress from crm_sync_run where id = $1",
    [id]
  );
  return rows[0] ?? null;
}
