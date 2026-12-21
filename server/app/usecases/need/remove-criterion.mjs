/* Action `remove-criterion` { criterionId }: deletes the criterion row. Evaluations that marked it keep their marks
   until the next judging (scoring is another part's). */

import { writableCriterion } from "./need-access.mjs";
import { actionDone, change, isoNow } from "./action-result.mjs";

const DELETE_SQL = "delete from criterion where id = $1";

export async function removeCriterion({ db, memberId, input, publish, now }) {
  const before = await writableCriterion(db, memberId, input.criterionId);
  await db.transaction(tx => tx.query(DELETE_SQL, [before.id]));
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
