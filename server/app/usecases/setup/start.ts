/* What this installation was started with. The sample agency leaves a mark when it is written (scripts/seed-sample.ts, in the
   same transaction); without the mark an installation holds the agency's own work, and no sample service may answer it
   (server/connectors/gate.ts). */

import type { Database } from "../../db/database.ts";

/** The key of the row that says the sample agency was written here. */
export const MARK = "@server/sample-seeded";

/** Whether the sample agency was written on this installation. A table that is not there yet: no. */
export async function sampleChosen(db: Pick<Database, "query">): Promise<boolean> {
  /* the connectors load before the database steps make the table: asked for first, so no failed query is logged */
  const there = await db.query("select to_regclass('app_state') as t");
  if (!there.rows[0]?.t) return false;
  const { rows } = await db.query("select value from app_state where key = $1", [MARK]);
  return rows.length > 0;
}
