/* listBench({ unit }): the consultants of one unit (CRM's "bench"), soonest bench end first.
   One statement on `crm_record`. The unit compares trimmed and without case; an unknown unit
   gives []. A blank unit is `invalid` (field unit). */

import { COLUMNS, toPerson, filled } from "./rows.mjs";
import { storeFailure } from "./errors.mjs";

/** @param {{ db: { query: Function } }} deps @param {{ unit: string }} args */
export async function listBench({ db }, args) {
  const unit = filled(args?.unit, "unit");
  try {
    const { rows } = await db.query(
      `select ${COLUMNS} from crm_record where kind = 'consultant' and lower(btrim(unit)) = lower($1) order by bench_end asc nulls last, name, id`,
      [unit],
    );
    return rows.map(toPerson);
  } catch (e) {
    throw storeFailure("listBench", e);
  }
}
