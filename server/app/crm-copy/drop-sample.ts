/* Takes the invented lines of the sample out of the CRM copy, in every table of it, for the clearing of the sample agency
   (usecases/setup/clear-sample.ts). In the caller's transaction: all of it or none.

   A line goes only when it says itself that it is the sample's: its raw column names the sample connector, or, for a contact,
   marks it sample: true, as scripts/seed-sample.ts writes them. A CRM's own field "sample" on another line says nothing. A line of
   another connector stays, and so does one that names none (the built-in copy writes those), whatever it points at: it may be the
   agency's own.

   The tables are closed to other writers first, in the order a page of a copy writes them (its lines, then its run), so a page
   of a sample copy under way is either there before and goes too, or finds its run gone and writes nothing. */

import type { Queryable } from "../db/database.ts";
import { LISTS, SAMPLE_CONNECTOR } from "./contract-copy.ts";

const { people, clients, needs } = LISTS;
/** The tables that hold lines of a CRM, each with the column that says where a line came from. */
const LINES: { table: string; raw: string }[] = [
  people,
  clients,
  { table: "crm_contact", raw: "raw" },
  needs,
  { table: "crm_positioning", raw: "raw" },
  { table: "crm_action", raw: "raw" }
];

export async function dropSample(tx: Queryable): Promise<void> {
  /* the tables are made together: a database that never had a copy holds none of them */
  const { rows: made } = await tx.query("select 1 as made where to_regclass('crm_sync_run') is not null");
  if (!made.length) return;
  await tx.query(
    `lock table ${LINES.map(l => l.table).join(", ")}, crm_sync_run, crm_sync_error in share row exclusive mode`
  );
  /* the links and the waiting pairs of its people (doubles.ts keeps them, and works them out again from the copy); what a
     recruiter answered about one stays */
  await tx.query(
    `delete from app_state where left(key, 22) in ('@server/crm-doubles.l.', '@server/crm-doubles.p.')
       and value ->> 'copy' in (select id from ${people.table} where ${people.raw} ->> 'connector' = $1)`,
    [SAMPLE_CONNECTOR]
  );
  for (const { table, raw } of LINES)
    await tx.query(
      `delete from ${table} where ${raw} ->> 'connector' = $1${
        table === "crm_contact" ? ` or (${raw} ->> 'connector' is null and ${raw} ->> 'sample' = 'true')` : ""
      }`,
      [SAMPLE_CONNECTOR]
    );
  await tx.query(
    "delete from crm_sync_error where run_id in (select id from crm_sync_run where progress ->> 'connector' = $1)",
    [SAMPLE_CONNECTOR]
  );
  await tx.query("delete from crm_sync_run where progress ->> 'connector' = $1", [SAMPLE_CONNECTOR]);
}
