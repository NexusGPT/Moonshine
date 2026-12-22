/* Action `remove-criterion` { criterionId }: deletes the criterion row. Evaluations that marked it keep their marks
   until the next judging (scoring is another part's). */

import type { Queryable } from "../../db/database.ts";
import type { NeedArgs, ActionInput } from "../types.ts";
import { writableCriterion } from "./need-access.ts";
import { actionDone, change, isoNow } from "./action-result.ts";

const DELETE_SQL = "delete from criterion where id = $1";

export async function removeCriterion({
  db,
  memberId,
  input,
  publish,
  now
}: NeedArgs<ActionInput<"remove-criterion">>) {
  const before = await writableCriterion(db, memberId, input.criterionId);
  await db.transaction((tx: Queryable) => tx.query(DELETE_SQL, [before.id]));
  return actionDone({
    action: "remove-criterion",
    at: isoNow(now),
    record: "criterion",
    id: before.id,
    memberId,
    publish,
    changes: [change("criterion", before.id, "text", before.text, null)]
  });
}
