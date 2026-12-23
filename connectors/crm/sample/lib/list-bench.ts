/* listBench({ unit }): the consultants of one unit (CRM's "bench"), soonest bench end first.
   One statement on `crm_record`. The unit compares trimmed and without case; an unknown unit
   gives []. A blank unit is `invalid` (field unit). */

import type { Queryable } from "../../../../server/app/db/database.ts";
import { COLUMNS, toPerson, filled } from "./rows.ts";
import { storeFailure } from "./errors.ts";

export async function listBench({ db }: { db: Queryable }, args: { unit: string }) {
  const unit = filled(args?.unit, "unit");
  try {
    const { rows } = await db.query(
      `select ${COLUMNS} from crm_record where kind = 'consultant' and lower(btrim(unit)) = lower($1) order by bench_end asc nulls last, name, id`,
      [unit]
    );
    return rows.map(toPerson);
  } catch (e) {
    throw storeFailure("listBench", e);
  }
}
