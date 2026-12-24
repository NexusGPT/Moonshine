/* Whether the copy of a CRM was ever whole: what makes the CRM step of "Get set up" done for good. How the copy stands now is
   another question (copy-state.ts), and the judge of a run is that file's.

   A run that ended "done" never changes, and none of a real CRM is ever deleted, so a process judges each of them once: it
   remembers a whole copy, or the last run it judged. With a copy a day there are hundreds, and Home asks each time it opens.
   The runs of the sample go when the sample is cleared (drop-sample.ts): the sample is no connected CRM, so nobody asks for its. */

import type { Queryable, Rows } from "../db/database.ts";
import { BUILT_IN, copyStateOf, type Run } from "./copy-state.ts";

/** The runs read by one statement. The oldest come first: the first copy is most often the whole one. */
const BATCH = 20;
type Judged = { whole: boolean; after: string | null };
const judged: WeakMap<Queryable, Map<string, Judged>> = new WeakMap();

/** Whether one run of this connector's copy (BUILT_IN: of the built-in copy) read everything. */
export async function onceWhole(db: Queryable, connector: string): Promise<boolean> {
  const known = judged.get(db) ?? new Map<string, Judged>();
  judged.set(db, known);
  let { whole, after } = known.get(connector) ?? { whole: false, after: null };
  while (!whole) {
    const { rows }: Rows<Run & { id: string }> = await db.query(
      `select id, state, ended_at, heartbeat_at, progress from crm_sync_run
       where state = 'done' and ended_at is not null and coalesce(progress ->> 'connector', $1) = $2
         and ($3::text is null or (ended_at, id) > (select ended_at, id from crm_sync_run where id = $3))
       order by crm_sync_run.ended_at, id limit ${BATCH}`,
      [BUILT_IN, connector, after]
    );
    whole = rows.some(last => copyStateOf({ run: null, last }, connector, new Date()).state === "whole");
    after = rows.at(-1)?.id ?? after;
    known.set(connector, { whole, after });
    if (rows.length < BATCH) break;
  }
  return whole;
}
