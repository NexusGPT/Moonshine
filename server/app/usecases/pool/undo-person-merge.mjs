/* Use case: undo a merge (action `undo-person-merge`), in one transaction.

   In: tx, the parsed input { personMergeId }, now (ISO).
   Computation: the merge must exist (not-found), not be undone yet (conflict), and be at most
   MERGE_UNDO_MINUTES old (refused after). Sets `undone` to true; the merged person shows again
   with its own sources, since every read resolves only active merges.
   Out: { changes }. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { ActionInput } from "../types.ts" */
import { MERGE_UNDO_MINUTES } from "../../../../src/contracts/screens/api-pool.mjs";
import { PoolRefusal } from "./refusal.mjs";

const READ_SQL = `select id, undone, at from person_merge where id = $1 for update`;
const UNDO_SQL = `update person_merge set undone = true where id = $1`;

/** @param {Queryable} tx @param {{ input: ActionInput<"undo-person-merge">, now: string }} args */
export async function undoPersonMerge(tx, { input, now }) {
  /** @type {Rows<{ id: string, undone: boolean, at: string }>} */
  const found = await tx.query(READ_SQL, [input.personMergeId]);
  const m = found.rows[0];
  if (!m) throw new PoolRefusal("not-found", "this merge does not exist", "personMergeId");
  if (m.undone) throw new PoolRefusal("conflict", "this merge is already undone", "personMergeId");
  if (Date.parse(now) - Date.parse(m.at) > MERGE_UNDO_MINUTES * 60_000) {
    throw new PoolRefusal("refused", `a merge can be undone for ${MERGE_UNDO_MINUTES} minutes only`, "personMergeId");
  }
  await tx.query(UNDO_SQL, [m.id]);
  return { changes: [{ record: "person-merge", id: m.id, field: "undone", before: false, after: true }] };
}
