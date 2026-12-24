/* What this installation was started with. The sample agency leaves a mark when it is written (seed-sample.ts writeSample, in the
   same transaction); without the mark an installation holds the agency's own work, and no sample service may answer it
   (server/connectors/gate.ts).

   The sample may still be added while the installation holds no record of its own. The records are judged themselves: a draft or
   the test of a service is kept in the same table and is no record.

   The connector registry loads this file at the server's start: it imports neither the script that writes the sample nor the
   engine of the CRM copy. */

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

/** The documents that hold an installation's records (server/app/routes/v3/state.ts keeps them): needs, searches, tasks,
    conversations, sequences and people. The people found for a need are the documents x.found and x.found.<n>. */
const RECORDS = ["x.needs", "x.searches", "x.tasks", "x.inbox", "x.sequences", "data", "x.found"];
/** The copy's tables, each with the column that names the connector a line came from (crm-copy/contract-copy.ts LISTS). */
const COPIED = [
  { table: "crm_person", raw: "raw_list" },
  { table: "crm_company", raw: "raw" },
  { table: "crm_opportunity", raw: "raw" }
];
/** The connector the sample's own lines name. A line that names none was copied by an older copy: the installation's own. */
const SAMPLE = "sample";

/** Whether the sample may still be written: never written before, and nothing of the installation's own is there. A document
    that is there but empty counts: the sample leaves every document it finds as it is, so its own would be missing. */
export async function mayAddSample(db: Pick<Database, "query">): Promise<boolean> {
  const { rows: there } = await db.query<{ name: string }>(
    "select t as name from unnest($1::text[]) t where to_regclass(t) is not null",
    [["app_state", ...COPIED.map(c => c.table)]]
  );
  const made = new Set(there.map(t => t.name));
  if (made.has("app_state")) {
    const { rows } = await db.query(
      "select 1 as held from app_state where key = $1 or key = any($2::text[]) or key ~ '^x\\.found\\.[0-9]+$' limit 1",
      [MARK, RECORDS]
    );
    if (rows.length) return false;
  }
  for (const { table, raw } of COPIED.filter(c => made.has(c.table))) {
    const { rows } = await db.query(
      `select 1 as held from ${table} where ${raw}->>'connector' is distinct from $1 limit 1`,
      [SAMPLE]
    );
    if (rows.length) return false;
  }
  return true;
}
