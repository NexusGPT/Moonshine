/* Kept counts of the CRM copy: numbers a page start asks for (the People total and the counts of its views, the copy's state counts)
   computed once and kept in this process's memory with the copy's VERSION, so a second identical ask runs no counting statement.

   The version: `max(heartbeat_at)` of crm_sync_run, as text, plus whether a run is running. Why it is enough: the copy's tables are
   written only by the import engine (run.ts), and only while its run is 'running'; every step commits its lines together with the run's
   heartbeat (one transaction), and the end of a run (done, failed, stopped) writes the heartbeat again. So:
     - a run is running        -> nothing is kept: the numbers move with each step, they are counted as before;
     - no run is running       -> the newest heartbeat changes with every run that started, wrote or ended since the kept answer;
     - no run was ever made    -> nothing is kept (the copy is empty or was filled by hand, as in some tests: counting is cheap there).
   Four writers are not the import engine: clearing the sample (usecases/setup/clear-sample.ts), removing who is on hold
   (crm-copy/hold.ts), adding the people of a file or taking them back (usecases/import/) and erasing who left 30 days ago (crm-copy/erase.ts). No
   heartbeat moves with them, so each calls forgetKept.
   (A decision on a pair of doubles writes only app_state, never the copy's tables: it changes none of these numbers.)
   Its cost: ONE small statement over crm_sync_run (a few rows a run), read BEFORE the counts, so a kept number is never older than the
   copy: a write between the version and the count only makes the kept number newer than its version, and the next ask counts again.

   Memory: one box per database object; a new version empties the box. Two asks that miss together share one count (the promise is kept). */

/** The version as a column of a statement (text, or null when no run was ever made). */
export const VERSION_SQL = "(select max(heartbeat_at)::text from crm_sync_run)";
export const RUNNING_SQL = "exists (select 1 from crm_sync_run where state = 'running')";

/** The copy's version: the text of VERSION_SQL, and whether a run is running. */
export type Version = { version: string | null; running: boolean };
/** { version, running } of the copy: one statement. */
export async function copyVersion(db: import("../schema.ts").Queryable): Promise<Version> {
  const {
    rows: [r]
  }: import("../../db/database.ts").Rows<{ copyVersion: string | null; running: boolean }> = await db.query(
    `select ${VERSION_SQL} as copy_version, ${RUNNING_SQL} as running`
  );
  return { version: r.copyVersion ?? null, running: r.running === true };
}

/** The kept answers of one version. */
export type Box = { version: string | null; values: Map<string, Promise<unknown>> };
const boxes: WeakMap<object, Box> = new WeakMap(); /* db -> { version, values: Map(key -> Promise) } */
const MAX_KEYS = 64; /* the start asks differ by view, removed and the list of ids to leave out: a handful of keys; past this the box is emptied */

/**
 * The value under `key` for this version of the copy, computed by `compute()` when absent. `v` comes from copyVersion (or the same two
 * columns of another statement). A running run, or a version that cannot be read, computes without keeping, and so does a copy with no run at all. A failed compute is not kept.
 */
export function keptValue<T>(db: object, v: Version | null, key: string, compute: () => Promise<T>): Promise<T>;
export function keptValue(
  db: object,
  v: Version | null,
  key: string,
  compute: () => Promise<unknown>
): Promise<unknown> {
  if (!v || v.running || v.version === null) return compute();
  let box = boxes.get(db);
  if (!box || box.version !== v.version) {
    box = { version: v.version, values: new Map() };
    boxes.set(db, box);
  }
  let p = box.values.get(key);
  if (!p) {
    if (box.values.size >= MAX_KEYS) box.values.clear();
    p = Promise.resolve().then(compute);
    const values = box.values;
    p.catch(() => {
      if (values.get(key) === p) values.delete(key);
    });
    values.set(key, p);
  }
  return p;
}

/** Forgets every kept value of this database object (a test, or a writer outside the import engine). */
export function forgetKept(db: object) {
  boxes.delete(db);
}
