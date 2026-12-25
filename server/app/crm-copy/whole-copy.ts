/* When the copy of a CRM was last whole: what a copy that is not whole says beside its state, and what makes the CRM step of
   "Get set up" done for good. How the copy stands now is another question (copy-state.ts), and the judge of a run is that file's.

   A run that ended "done" never changes, and none of a real CRM is ever deleted, so a process judges each of them once: it
   remembers the last whole one, and the newest it judged. With a copy a day there are hundreds, and Home asks each time it opens.
   The last copies that ended, for the History, are read here too: ten of them, with the same judge.
   The runs of the sample go when the sample is cleared (drop-sample.ts): the sample is no connected CRM, so nobody asks for its. */

import type { CopyEnded } from "../../../src/contracts/setup.ts";
import type { Queryable, Rows } from "../db/database.ts";
import { BUILT_IN, copyStateOf, endedOf, type Run } from "./copy-state.ts";

/** The runs read by one statement. The newest come first: the last copy is most often a whole one. */
const BATCH = 20;
type Judged = { whole: string | null; newest: string | null };
const judged: WeakMap<Queryable, Map<string, Judged>> = new WeakMap();

/** When the last run of this connector's copy (BUILT_IN: of the built-in copy) that read everything ended; null when none did. */
export async function lastWhole(db: Queryable, connector: string): Promise<string | null> {
  const known = judged.get(db) ?? new Map<string, Judged>();
  judged.set(db, known);
  const before = known.get(connector) ?? { whole: null, newest: null };
  let newest = before.newest,
    whole: string | null = null,
    under: string | null = null;
  while (!whole) {
    const { rows }: Rows<Run & { id: string }> = await db.query(
      `select id, state, ended_at, heartbeat_at, progress from crm_sync_run
       where state = 'done' and ended_at is not null and coalesce(progress ->> 'connector', $1) = $2
         and ($3::text is null or (ended_at, id) > (select ended_at, id from crm_sync_run where id = $3))
         and ($4::text is null or (ended_at, id) < (select ended_at, id from crm_sync_run where id = $4))
       order by crm_sync_run.ended_at desc, id desc limit ${BATCH}`,
      [BUILT_IN, connector, before.newest, under]
    );
    if (!under && rows.length) newest = rows[0].id;
    whole =
      rows.find(last => copyStateOf({ run: null, last }, connector, new Date()).state === "whole")?.endedAt ?? null;
    under = rows.at(-1)?.id ?? under;
    if (rows.length < BATCH) break;
  }
  whole ??= before.whole;
  known.set(connector, { whole, newest });
  return whole;
}

const HISTORY = 10;
/** The last copies of this connector that ended, the newest first. A paused one has not ended: it is the state of the copy now. */
export async function lastCopies(db: Queryable, connector: string): Promise<CopyEnded[]> {
  const { rows }: Rows<Run> = await db.query(
    `select state, ended_at, heartbeat_at, progress from crm_sync_run
     where state <> 'running' and ended_at is not null and coalesce(progress ->> 'connector', $1) = $2
     order by crm_sync_run.ended_at desc, id desc limit ${HISTORY + 1}`,
    [BUILT_IN, connector]
  );
  return rows.flatMap(run => endedOf(run, connector) ?? []).slice(0, HISTORY);
}
