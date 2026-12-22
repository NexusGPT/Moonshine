/* Use case: start a review session led by the caller ("Start the review", "Decide on these").
   In: { db, me, input: { kind, scope }, now }. Out: { id, changes, notify }. One statement. */

/** @import { Database, Queryable } from "../../db/database.mjs" */
/** @import { Me, ActionInput } from "../types.ts" */
import { randomUUID } from "node:crypto";
import { change } from "./action-error.mjs";

/** @param {{ db: Database, me: Me, input: ActionInput<"start-review-session">, now: string }} args */
export async function startReviewSession({ db, me, input, now }) {
  const id = `review-${randomUUID()}`;
  await db.transaction(async (/** @type {Queryable} */ tx) => {
    await tx.query(
      "insert into review_session (id, kind, scope, led_by, started_at, ended_at, people_covered, sample) values ($1, $2, $3, $4, $5, null, 0, false)",
      [id, input.kind, input.scope, me.member.id, now]
    );
  });
  return {
    id,
    changes: [
      change("review-session", id, "startedAt", null, now),
      change("review-session", id, "ledBy", null, me.member.id)
    ],
    notify: [me.member.id]
  };
}
