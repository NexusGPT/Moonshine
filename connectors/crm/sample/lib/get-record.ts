/* getRecord(personId): the CRM record of one person, or null. `personId` is a CRM id
   (from listBench / listPastCandidates) or the Moonshine person id a writeInterviewRecord used.
   One statement on `crm_record`. */

import type { Queryable } from "../../../../server/app/db/database.ts";
import { COLUMNS, toRecord, filled } from "./rows.ts";
import { storeFailure } from "./errors.ts";

export async function getRecord({ db }: { db: Queryable }, personId: string) {
  const id = filled(personId, "personId");
  try {
    const { rows } = await db.query(`select ${COLUMNS} from crm_record where id = $1`, [id]);
    return rows.length ? toRecord(rows[0]) : null;
  } catch (e) {
    throw storeFailure("getRecord", e);
  }
}
