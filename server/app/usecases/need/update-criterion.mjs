/* Action `update-criterion` { criterionId, text?, priority?, confirmedByClient? }: an absent key leaves the field
   unchanged. A text that is given is non-empty (contract schema). One change per field whose value moved. */

/** @import { Queryable } from "../../db/database.mjs" */
/** @import { NeedArgs, ActionInput } from "../types.ts" */
import { writableCriterion } from "./need-access.mjs";
import { actionDone, change, isoNow } from "./action-result.mjs";

const UPDATE_SQL = "update criterion set text = $2, priority = $3, confirmed_by_client = $4 where id = $1";

/** @param {NeedArgs<ActionInput<"update-criterion">>} args */
export async function updateCriterion({ db, memberId, input, publish, now }) {
  const before = await writableCriterion(db, memberId, input.criterionId);
  const after = {
    text: input.text === undefined ? before.text : input.text.trim(),
    priority: input.priority ?? before.priority,
    confirmedByClient: input.confirmedByClient ?? before.confirmedByClient
  };
  /** @type {(keyof typeof after)[]} */
  const fields = ["text", "priority", "confirmedByClient"];
  const changes = fields
    .filter(k => after[k] !== before[k])
    .map(k => change("criterion", before.id, k, before[k], after[k]));
  if (changes.length) {
    await db.transaction((/** @type {Queryable} */ tx) =>
      tx.query(UPDATE_SQL, [before.id, after.text, after.priority, after.confirmedByClient])
    );
  }
  return actionDone({
    action: "update-criterion",
    at: isoNow(now),
    record: "criterion",
    id: before.id,
    changes,
    memberId,
    publish
  });
}
