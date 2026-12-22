/* Use case: the team review (screen dash-a-review), one person at a time, in one SQL statement.
   The queue = the people of the scope who wait for a team decision (narrowed to a drilled figure when
   one is given) plus the people already decided in this review session, so "<n> of <total> decided"
   stays stable while the review runs.
   A mark whose criterion row is missing (the seed judges some needs against criteria they do not
   hold) is named by its key ("need-x-crit-languages" -> "Languages"), never by its raw id.
   In: { db, me, scope, now, sessionId | null, figure | null }. Out: contract dashAReviewPayloadSchema. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Me } from "../types.ts" */
/** @import { Scope } from "./scope-sql.mjs" */
/** One person of the queue, before the team decision gets its label and the right to decide is read.
    @typedef {import("zod").output<typeof import("../../../../src/contracts/screens/api-dashboard.mjs").dashReviewItemSchema>} ReviewItem
    @typedef {Omit<ReviewItem, "teamDecision" | "canDecide" | "cannotDecideReason"> & { teamDecision: Omit<NonNullable<ReviewItem["teamDecision"]>, "label"> | null }} ReviewRow
    @typedef {import("zod").output<typeof import("../../../../src/contracts/screens/api-dashboard.mjs").dashAReviewPayloadSchema>["session"]} ReviewSession */
import { TEAM_DECISION_OUTCOMES } from "../../../../src/contracts/base.mjs";
import { TEAM_DECISION_LABELS } from "../../../../src/contracts/screens/api-dashboard.mjs";
import { SCOPE_CTES, iso, needTitle, personName, scopeParams } from "./scope-sql.mjs";
import { parseFigure } from "./read-dash-a-drill.mjs";
import { decideRight } from "./decide-right.mjs";

const REVIEW_SQL = `
with ${SCOPE_CTES},
q as (
  select w.need_id, w.person_id, w.owner_id, w.at as kept_at from waiting w
  where $6::text is null or $6::text in ('kept', 'waiting') or ($6::text = 'stage' and w.stage = $7::text) or ($6::text = 'need' and w.need_id = $7::text)
  union
  select t.need_id, t.person_id, coalesce(p.member_id, l.member_id, t.decided_by), coalesce(l.at, t.at) from team_decision t
  left join pipeline_entry p on p.need_id = t.need_id and p.person_id = t.person_id
  left join ld l on l.need_id = t.need_id and l.person_id = t.person_id
  where t.review_session_id = $5::text
)
select
  $4::timestamptz as read_at,
  (select json_build_object('id', r.id, 'kind', r.kind, 'scope', r.scope,
      'ledBy', json_build_object('id', r.led_by, 'name', coalesce(lb.name, r.led_by)), 'startedAt', ${iso("r.started_at")},
      'endedAt', case when r.ended_at is null then null else ${iso("r.ended_at")} end, 'peopleCovered', r.people_covered)
    from review_session r left join member lb on lb.id = r.led_by where r.id = $5::text) as session,
  coalesce((select json_agg(json_build_object(
      'personId', q.person_id, 'name', coalesce(${personName("p")}, q.person_id), 'headline', p.headline, 'city', p.location->>'city',
      'need', json_build_object('id', q.need_id, 'title', ${needTitle("n")}, 'deadline', n.deadline, 'client', c.name),
      'member', json_build_object('id', q.owner_id, 'name', coalesce(b.name, q.owner_id)),
      'stage', pe.stage, 'score', s.value, 'reasonLine', e.reason_line,
      'marks', coalesce((select json_agg(json_build_object('criterionId', m->>'criterionId',
          'text', coalesce(cr.text, initcap(replace(regexp_replace(m->>'criterionId', '^.*-crit-', ''), '-', ' '))),
          'priority', coalesce(cr.priority, 'nice-to-have'), 'status', m->>'status', 'profileLine', m->>'profileLine') order by cr.priority, cr.id)
        from jsonb_array_elements(e.marks) m left join criterion cr on cr.id = m->>'criterionId'), '[]'),
      'memberDecision', case when l.kind is null then null else json_build_object('kind', l.kind, 'reason', l.reason,
        'by', json_build_object('id', l.member_id, 'name', coalesce(lbd.name, l.member_id)), 'at', ${iso("l.at")}) end,
      'teamDecision', case when td.outcome is null then null else json_build_object('outcome', td.outcome,
        'decidedBy', json_build_object('id', td.decided_by, 'name', coalesce(td.by_name, td.decided_by)), 'at', ${iso("td.at")},
        'reviewSessionId', td.review_session_id) end,
      'sample', coalesce(p.sample, true)
    ) order by q.kept_at, q.need_id, q.person_id)
    from q
    left join person p on p.id = q.person_id
    left join need n on n.id = q.need_id
    left join client c on c.id = n.client_id
    left join member b on b.id = q.owner_id
    left join pipeline_entry pe on pe.need_id = q.need_id and pe.person_id = q.person_id
    left join score s on s.need_id = q.need_id and s.person_id = q.person_id
    left join evaluation e on e.need_id = q.need_id and e.person_id = q.person_id
    left join ld l on l.need_id = q.need_id and l.person_id = q.person_id
    left join member lbd on lbd.id = l.member_id
    left join lateral (
      select t.outcome, t.decided_by, t.at, t.review_session_id, db.name as by_name from team_decision t left join member db on db.id = t.decided_by
      where t.need_id = q.need_id and t.person_id = q.person_id order by t.at desc, t.id desc limit 1
    ) td on true), '[]') as items`;

/** @param {{ db: Database, me: Me, scope: Scope, now: string, sessionId: string | null, figure: string | null }} args */
export async function readDashAReview({ db, me, scope, now, sessionId, figure }) {
  const f = figure ? parseFigure(figure) : null;
  /** @type {Rows<{ session: ReviewSession, items: ReviewRow[] }>} */
  const { rows } = await db.query(REVIEW_SQL, [
    ...scopeParams({ me, scope, now }),
    sessionId ?? null,
    f?.kind ?? null,
    f?.value ?? null
  ]);
  const { session } = rows[0];
  const items = rows[0].items.map(it => {
    const right = decideRight(me, it.member);
    return {
      ...it,
      teamDecision: it.teamDecision
        ? { ...it.teamDecision, label: TEAM_DECISION_LABELS[it.teamDecision.outcome] }
        : null,
      canDecide: right.allowed,
      cannotDecideReason: right.allowed ? null : right.reason
    };
  });
  const decided = session ? items.filter(it => it.teamDecision?.reviewSessionId === session.id).length : 0;
  return {
    scope,
    session: session ?? null,
    progress: { decided, total: items.length, label: `${decided} of ${items.length} decided` },
    outcomes: TEAM_DECISION_OUTCOMES.map(outcome => ({ outcome, label: TEAM_DECISION_LABELS[outcome] })),
    items
  };
}
