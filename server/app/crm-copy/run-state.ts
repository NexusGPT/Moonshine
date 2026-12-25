/* What a run of the import saves in crm_sync_run, to resume from: where it is (cursor) and its counters (progress).
   Both are jsonb this engine wrote itself; a run saved with neither (isCursor, isProgress) starts from the first ones. */

import { isObject } from "./common.ts";
import { LISTS } from "./lists.ts";
import { NOT_OF_A_FILE } from "./sources.ts";

import type { Queryable, SyncRunRow } from "./schema.ts";
import type { Rows } from "../db/database.ts";
import type { DetailObject } from "./details.ts";

/** The codes of an error line a later run reads again (R8). */
export const RETRYABLE_CODES = Object.freeze(["unavailable", "rate-limited", "internal"]);

export const DETAIL_OBJECTS: DetailObject[] = ["opportunity", "company", "person"];
export const OBJECTS: import("./lists.ts").ListObject[] = [
  "company",
  "contact",
  "opportunity",
  "candidate",
  "resource",
  "positioning",
  "action"
];

export type ListCursor = {
  phase: "list";
  object: string;
  page: number;
  pages: number | null;
  rowsPerPage: number | null;
  total: number | null;
  ok: boolean;
};
export type DetailCursor = { phase: "detail"; object: DetailObject; after: string; entered: boolean };
export type DomainCursor = { phase: "domain"; after: string };
export type Cursor = ListCursor | DetailCursor | DomainCursor | { phase: "link" } | { phase: "end" };
export type ListCounts = { total: number | null; read: number; written: number; failed: number; pagesFailed: number };
export type DetailCounts = { due: number; read: number; failed: number; workMs: number };
export type Progress = {
  objects: Record<string, ListCounts>;
  details: Record<string, DetailCounts>;
  domains: { read: number; set: number };
  speed?: { atPeople: number; peoplePerMinute: number; minutesLeft: number; at: string };
  pace?: ReturnType<import("./pace.ts").Pace["state"]>;
  calls?: import("./pace.ts").CallCounts;
  callsByDay?: Record<string, number>;
  error?: string;
};

/** a line of crm_sync_error
   how a step ended
   how a loop ended */
export type Run = Pick<SyncRunRow, "id" | "kind" | "state" | "startedBy" | "startedAt" | "cursor" | "progress">;
export type ErrorLine = { object: string; crm_id: string; code: string };
export type StepEnd = { ended: boolean; state: string };
export type LoopEnd = StepEnd & { steps: number; error?: string };
/** The pace, the caller and the wait of one loop of a run; `caller` and `guard` are made at its first step. */
export type RunCtx = {
  id: string;
  stopped: boolean;
  lastBeat: number;
  signalStop: () => void;
  pace: import("./pace.ts").Pace;
  guard: import("./pace.ts").CallGuard | null;
  caller: import("./call.ts").CopyCaller | null;
  streakRows: { row: ErrorLine; streakId: number }[];
};

export const firstCursor = (): ListCursor => ({
  phase: "list",
  object: LISTS[0].object,
  page: 1,
  pages: null,
  rowsPerPage: null,
  total: null,
  ok: true
});
export const firstProgress = (): Progress => ({
  objects: Object.fromEntries(OBJECTS.map(o => [o, { total: null, read: 0, written: 0, failed: 0, pagesFailed: 0 }])),
  details: Object.fromEntries(DETAIL_OBJECTS.map(o => [o, { due: 0, read: 0, failed: 0, workMs: 0 }])),
  domains: { read: 0, set: 0 }
});

export const isCursor = (v: unknown): v is Cursor => isObject(v) && Boolean(v.phase);
export const isProgress = (v: unknown): v is Progress => isObject(v) && Boolean(v.objects);
/** What a halted run saved, which may be nothing yet. */
export const isPartProgress = (v: unknown): v is Partial<Progress> => isObject(v);

/** The cursor after the end of a list: the next list, or the first full records. */
export function afterList(object: string): Cursor {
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

/**
 * The lines due for a full record, as { where, args }. A first or manual run reads every line not removed (the lines an earlier run
 * left failed included); a nightly run reads the new and changed lines AND the lines an earlier run left in crm_sync_error with a
 * code that can be retried (R8).
 */
export const dueOf = (
  kind: Run["kind"],
  object: string,
  key: string,
  runId: string
): { where: string; args: unknown[] } => {
  /* the CRM holds no record of a person of an imported file */
  const live = `removed_at is null${object === "person" ? ` and ${NOT_OF_A_FILE}` : ""}`;
  return kind === "nightly"
    ? {
        where: `${live} and (detail_synced_at is null or crm_updated_at > detail_synced_at or ${key} in (select e.crm_id from crm_sync_error e where e.object = $1 and e.run_id <> $2 and e.code = any($3::text[])))`,
        args: [object, runId, RETRYABLE_CODES]
      }
    : { where: live, args: [] };
};

/** The calls of all OTHER runs on the UTC day `day` (for the day budget). */
export const callsOfOthers = async (db: Queryable, id: string, day: string) => {
  const { rows }: Rows<{ n: string }> = await db.query(
    "select coalesce(sum((progress->'callsByDay'->>$1)::bigint), 0) as n from crm_sync_run where id <> $2",
    [day, id]
  );
  return Number(rows[0].n);
};

export async function loadRun(db: Queryable, id: string) {
  const { rows }: Rows<Run> = await db.query(
    "select id, kind, state, started_by, started_at, cursor, progress from crm_sync_run where id = $1",
    [id]
  );
  return rows[0] ?? null;
}
