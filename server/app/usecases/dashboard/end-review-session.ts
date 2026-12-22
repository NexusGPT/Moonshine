/* Use case: end a review session. In: { db, me, input: { reviewSessionId }, now }.
   Only the person who leads it or a partner ends it. Sets endedAt and peopleCovered (the people
   decided in it). Refusals: not-found, forbidden, refused (already ended). One transaction. */

import type { Database, Queryable, Rows } from "../../db/database.ts";
import type { Me, ActionInput } from "../types.ts";
import { ROLE_PARTNER } from "../../identity/index.ts";
import { refuse, change } from "./action-error.ts";

export async function endReviewSession({
  db,
  me,
  input,
  now
}: {
  db: Database;
  me: Me;
  input: ActionInput<"end-review-session">;
  now: string;
}) {
  return db.transaction(async (tx: Queryable) => {
    const { rows }: Rows<{ id: string; ledBy: string; endedAt: string | null; peopleCovered: number }> = await tx.query(
      "select id, led_by, ended_at, people_covered from review_session where id = $1 for update",
      [input.reviewSessionId]
    );
    const s = rows[0];
    if (!s) refuse("not-found", "This review does not exist.", "reviewSessionId");
    if (s.ledBy !== me.member.id && me.role !== ROLE_PARTNER)
      refuse("forbidden", "Only the person who leads this review or a partner can end it.", "reviewSessionId");
    if (s.endedAt) refuse("refused", "This review has already ended.", "reviewSessionId");
    const { rows: c }: Rows<{ n: number }> = await tx.query(
      "select count(*)::int as n from (select distinct need_id, person_id from team_decision where review_session_id = $1) x",
      [s.id]
    );
    await tx.query("update review_session set ended_at = $2, people_covered = $3 where id = $1", [s.id, now, c[0].n]);
    return {
      id: s.id,
      changes: [
        change("review-session", s.id, "endedAt", null, now),
        change("review-session", s.id, "peopleCovered", s.peopleCovered, c[0].n)
      ],
      notify: [me.member.id]
    };
  });
}
