/* Use case: record the team's decision on one person for one need, inside one review session.
   In: { db, me, input: { needId, personId, outcome, reviewSessionId }, now }.
   Computation, one transaction:
   1. the session exists (not-found) and has not ended (refused);
   2. the person's owner member = the member of its pipeline entry for the need, else of its latest decision
      (no entry and no decision: not-found);
   3. signed choice 11: a member decides on their own people only, a partner on every person (forbidden,
      with the reason);
   4. one team_decision row per session, need and person: a second decision in the same session
      replaces the outcome; decidedBy = the caller; at = now;
   5. review_session.peopleCovered = the distinct people decided in the session.
   The member's own `decision` row is left as it is (invariant 4). Out: { id, changes, notify }. */

/** @import { Database, Queryable } from "../../db/database.mjs" */
/** @import { Me, ActionInput } from "../types.ts" */
/** @import { Rows } from "../../db/database.mjs" */
import { randomUUID } from "node:crypto";
import { refuse, change } from "./action-error.mjs";
import { decideRight } from "./decide-right.mjs";

const OWNER_SQL = `
select coalesce(p.member_id, d.member_id) as owner_id, b.name as owner_name from (select $1::text as need_id, $2::text as person_id) k
left join pipeline_entry p on p.need_id = k.need_id and p.person_id = k.person_id
left join lateral (select member_id from decision where need_id = k.need_id and person_id = k.person_id order by at desc, id desc limit 1) d on true
left join member b on b.id = coalesce(p.member_id, d.member_id)`;

/** @param {{ db: Database, me: Me, input: ActionInput<"save-team-decision">, now: string }} args */
export async function saveTeamDecision({ db, me, input, now }) {
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<{ id: string, ledBy: string, endedAt: string | null, peopleCovered: number }>} */
    const { rows: sr } = await tx.query(
      "select id, led_by, ended_at, people_covered from review_session where id = $1 for update",
      [input.reviewSessionId]
    );
    const session = sr[0];
    if (!session) refuse("not-found", "This review does not exist. Start the review again.", "reviewSessionId");
    if (session.endedAt) refuse("refused", "This review has ended. Start a new review to decide.", "reviewSessionId");

    /** @type {Rows<{ ownerId: string | null, ownerName: string | null }>} */
    const { rows: or } = await tx.query(OWNER_SQL, [input.needId, input.personId]);
    if (!or[0]?.ownerId) refuse("not-found", "This person is not in the pipeline of this need.", "personId");
    const owner = { id: or[0].ownerId, name: or[0].ownerName ?? or[0].ownerId };
    const right = decideRight(me, owner);
    if (!right.allowed) refuse("forbidden", right.reason, "personId");

    /** @type {Rows<{ id: string, outcome: string }>} */
    const { rows: er } = await tx.query(
      "select id, outcome from team_decision where review_session_id = $1 and need_id = $2 and person_id = $3 order by at desc, id desc limit 1 for update",
      [session.id, input.needId, input.personId]
    );
    const before = er[0] ?? null;
    const id = before?.id ?? `td-${randomUUID()}`;
    if (before) {
      await tx.query("update team_decision set outcome = $2, decided_by = $3, at = $4 where id = $1", [
        id,
        input.outcome,
        me.member.id,
        now
      ]);
    } else {
      await tx.query(
        "insert into team_decision (id, need_id, person_id, outcome, decided_by, review_session_id, at, sample) values ($1, $2, $3, $4, $5, $6, $7, false)",
        [id, input.needId, input.personId, input.outcome, me.member.id, session.id, now]
      );
    }
    /** @type {Rows<{ n: number }>} */
    const { rows: cr } = await tx.query(
      "select count(*)::int as n from (select distinct need_id, person_id from team_decision where review_session_id = $1) x",
      [session.id]
    );
    const covered = cr[0].n;
    if (covered !== session.peopleCovered)
      await tx.query("update review_session set people_covered = $2 where id = $1", [session.id, covered]);
    return {
      id,
      changes: [
        change("team-decision", id, "outcome", before?.outcome ?? null, input.outcome),
        change("team-decision", id, "decidedBy", null, me.member.id),
        change("team-decision", id, "reviewSessionId", null, session.id),
        change("review-session", session.id, "peopleCovered", session.peopleCovered, covered)
      ],
      notify: [...new Set([me.member.id, owner.id, session.ledBy])]
    };
  });
}
