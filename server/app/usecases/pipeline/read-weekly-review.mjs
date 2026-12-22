/* The `weekly-review` read: ONE statement.
   Inputs: scope, now, sessionId (a review_session started with start-review-session kind weekly; null = none).
   - start = the session's startedAt, else now.
   - queue = cards whose latest stage date ON OR BEFORE start is STUCK_DAYS days before start or older, and
     that were not already stopped at start. Order: oldest move first.
   - reviewed = (session only) a move after start, a decision after start, or a note on the person after start.
   - summary = one line per reviewed card: 'Lost' (a Skip after start, with its reason), else 'moved'
     (stage after the move), else 'note' (the note's text).
   Out: the weeklyReviewReadSchema payload, or null when the session id is unknown. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Me, Payload } from "../types.ts" */
/** @import { Scope } from "./sql-parts.mjs" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-pipeline.mjs").weeklyReviewReadSchema>} ReviewData */
import { CARD_CTES, cardParams, iso, personName } from "./sql-parts.mjs";
import { STUCK_DAYS } from "../../../../src/contracts/screens/api-pipeline.mjs";

const SQL = `with ${CARD_CTES},
sess as (select rs.id, rs.started_at, rs.ended_at, rs.led_by, coalesce(lb.name, rs.led_by) as lead_name
           from review_session rs left join member lb on lb.id = rs.led_by where rs.id = $6::text),
base as (select cj.*, coalesce((select started_at from sess), $4::timestamptz) as t0 from card_json cj),
q as (
  select base.*,
         (select max(v::timestamptz) from jsonb_each_text(base.stage_dates) as x(k, v) where v::timestamptz <= base.t0) as move_before,
         (select jsonb_build_object('text', nt.text, 'at', nt.at) from note nt
           where nt.subject->>'id' = base.person_id and nt.at > base.t0 and exists (select 1 from sess)
           order by nt.at desc, nt.id desc limit 1) as note_after
    from base
),
queue as (
  select q.*,
         (exists (select 1 from sess) and (q.last_move > q.t0 or q.d_at > q.t0 or q.note_after is not null)) as reviewed
    from q
   where q.move_before is not null and q.move_before <= q.t0 - interval '${STUCK_DAYS} days'
     and not (q.d_kind = 'skip' and q.d_at <= q.t0)
)
select
  (select jsonb_build_object('id', id, 'startedAt', ${iso("started_at")}, 'endedAt', ${iso("ended_at")},
                             'ledBy', jsonb_build_object('id', led_by, 'name', lead_name)) from sess) as session,
  ($6::text is not null and not exists (select 1 from sess)) as unknown_session,
  coalesce((select jsonb_agg(card || jsonb_build_object('reviewed', reviewed) order by move_before asc, id) from queue), '[]'::jsonb) as queue,
  coalesce((select jsonb_agg(jsonb_build_object(
      'entryId', id, 'name', ${personName("queue")},
      'outcome', case when d_kind = 'skip' and d_at > t0 then 'Lost' when last_move > t0 then 'moved' else 'note' end,
      'stage', stage,
      'reason', case when d_kind = 'skip' and d_at > t0 then d_reason when last_move > t0 then null else note_after->>'text' end,
      'at', case when d_kind = 'skip' and d_at > t0 then ${iso("d_at")} when last_move > t0 then ${iso("last_move")}
                 else ${iso("(note_after->>'at')::timestamptz")} end) order by move_before asc, id)
    from queue where reviewed), '[]'::jsonb) as summary`;

/** @param {{ db: Database, me: Me, scope: Scope, now: string, sessionId: string | null }} args */
export async function readWeeklyReview({ db, me, scope, now, sessionId }) {
  /** @type {Rows<Pick<ReviewData, "session" | "queue" | "summary"> & { unknownSession: boolean }>} */
  const { rows } = await db.query(SQL, [...cardParams({ me, scope, now, needId: null }), sessionId ?? null]);
  const r = rows[0];
  if (r.unknownSession) return null;
  const reviewed = r.queue.filter(c => c.reviewed).length;
  return {
    scope,
    session: r.session,
    queue: r.queue,
    current: r.queue.find(c => !c.reviewed)?.entryId ?? null,
    progress: { reviewed, total: r.queue.length, label: `${reviewed} of ${r.queue.length} reviewed` },
    summary: r.summary
  };
}
