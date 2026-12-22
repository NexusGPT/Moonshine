/* Use case: bring back a person a rule set aside (action `bring-back-ruled-out`), in one transaction.
   "Leave out, allow return".

   In: tx, { memberId, input { ruledOutId, why }, now }.
   Computation: the `ruled_out` row, locked, on a need the caller may see (else not-found); already brought
   back -> conflict; set `brought_back` = { by: caller, at: now, why } (who, when and why together).
   Out: { needId, personId, changes }. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { ActionInput } from "../types.ts" */
import { VISIBLE_NEEDS_CTE } from "../search/sql.mjs";
import { PeopleRefusal } from "./refusal.mjs";

const ROW_SQL = `with ${VISIBLE_NEEDS_CTE.trim()}
  select r.id, r.need_id, r.person_id, r.brought_back from ruled_out r
  where r.id = $2 and r.need_id in (select id from vis_need)`;
const LOCK_SQL = `select id from ruled_out where id = $1 for update`;
const UPDATE_SQL = `update ruled_out set brought_back = $2 where id = $1 and brought_back is null`;

/** @param {Queryable} tx @param {{ memberId: string, input: ActionInput<"bring-back-ruled-out">, now: string }} args */
export async function bringBackRuledOut(tx, { memberId, input, now }) {
  await tx.query(LOCK_SQL, [input.ruledOutId]);
  /** @type {Rows<{ id: string, needId: string, personId: string, broughtBack: object | null }>} */
  const found = await tx.query(ROW_SQL, [memberId, input.ruledOutId]);
  const row = found.rows[0];
  if (!row) throw new PeopleRefusal("not-found", "No ruled-out person with this id that you may see", "ruledOutId");
  if (row.broughtBack) throw new PeopleRefusal("conflict", "This person is already brought back", "ruledOutId");
  const broughtBack = { by: memberId, at: now, why: input.why.trim() };
  await tx.query(UPDATE_SQL, [row.id, JSON.stringify(broughtBack)]);
  return {
    needId: row.needId,
    personId: row.personId,
    changes: [{ record: "ruled-out", id: row.id, field: "broughtBack", before: null, after: broughtBack }]
  };
}
