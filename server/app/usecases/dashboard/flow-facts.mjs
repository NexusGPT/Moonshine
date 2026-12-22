/* The one SQL statement behind dash-a and dash-a-build: every raw fact the flow, the needs, the
   waiting list, the figures under the funnel and the person's tiles need, in one row.
   In: { me, scope, now } (me = the identity object of requirePerson). Out: the facts (below). */

/** @import { Stage } from "../../../../src/contracts/types.ts" */
/** @import { Database } from "../../db/database.mjs" */
/** @import { Me } from "../types.ts" */
/** @import { Scope } from "./scope-sql.mjs" */
import { SCOPE_CTES, iso, needTitle, personName, scopeParams } from "./scope-sql.mjs";

/**
 * The one row of the statement below (camelCase column names; the json columns carry the keys written in the SQL).
 * @typedef {{
 *   found: number,
 *   kept: number,
 *   cells: { stage: Stage, needId: string, memberId: string, n: number }[],
 *   stageDays: { stage: Stage, median: number }[],
 *   needs: { id: string, title: string, status: string, deadline: string | null, sample: boolean,
 *            client: { id: string, name: string } | null, owner: { id: string, name: string } }[],
 *   waiting: { personId: string, name: string, headline: string | null, needId: string, needTitle: string,
 *              memberId: string, memberName: string, stage: Stage | null, keptAt: string, sample: boolean }[],
 *   members: { id: string, name: string, target: number, interviews: number, sent: number }[],
 *   credits: { seats: number, left: number | null },
 *   tiles: { id: string, owner: string, measure: string, split: string | null, chart: string, position: number,
 *            mine: boolean, sample: boolean }[]
 * }} Facts
 */

/** The time zone a "week" is counted in (Monday 00:00 to Sunday 24:00): the firm's office zone. */
export const WEEK_TIME_ZONE = "Europe/Brussels";

const FLOW_SQL = `
with ${SCOPE_CTES},
wk as (select (date_trunc('week', ($4::timestamptz) at time zone '${WEEK_TIME_ZONE}') at time zone '${WEEK_TIME_ZONE}') as start)
select
  (select count(*)::int from evaluation e join need n on n.id = e.need_id where n.owner_member_id in (select id from sb)) as found,
  (select count(*)::int from ldo where kind = 'keep') as kept,
  coalesce((select json_agg(json_build_object('stage', stage, 'needId', need_id, 'memberId', member_id, 'n', n) order by stage, need_id, member_id)
    from (select stage, need_id, member_id, count(*)::int as n from pe group by 1, 2, 3) x), '[]') as cells,
  coalesce((select json_agg(json_build_object('stage', stage, 'median', med))
    from (select stage, percentile_cont(0.5) within group (order by extract(epoch from ($4::timestamptz - (stage_dates->>stage)::timestamptz)) / 86400.0) as med
          from pe where stage_dates ? stage group by stage) x), '[]') as stage_days,
  coalesce((select json_agg(json_build_object(
      'id', n.id, 'title', ${needTitle("n")}, 'status', n.status, 'deadline', n.deadline, 'sample', n.sample,
      'client', case when c.id is null then null else json_build_object('id', c.id, 'name', c.name) end,
      'owner', json_build_object('id', n.owner_member_id, 'name', coalesce(o.name, n.owner_member_id))
    ) order by n.deadline nulls last, n.created_at, n.id)
    from need n left join client c on c.id = n.client_id left join member o on o.id = n.owner_member_id
    where n.status in ('open', 'paused') and (n.owner_member_id in (select id from sb) or n.id in (select need_id from pe))), '[]') as needs,
  coalesce((select json_agg(json_build_object(
      'personId', w.person_id, 'name', coalesce(${personName("p")}, w.person_id), 'headline', p.headline,
      'needId', w.need_id, 'needTitle', ${needTitle("n")}, 'memberId', w.owner_id, 'memberName', coalesce(b.name, w.owner_id),
      'stage', w.stage, 'keptAt', ${iso("w.at")}, 'sample', coalesce(p.sample, true)
    ) order by w.at, w.need_id, w.person_id)
    from waiting w left join person p on p.id = w.person_id left join need n on n.id = w.need_id left join member b on b.id = w.owner_id), '[]') as waiting,
  coalesce((select json_agg(json_build_object('id', b.id, 'name', b.name,
      'target', coalesce((pref.weekly_targets->>'interviews')::int, 5),
      'interviews', (select count(*)::int from pe where pe.member_id = b.id and pe.interview_at >= wk.start and pe.interview_at < wk.start + interval '7 days'),
      'sent', (select count(*)::int from message m join thread t on t.id = m.thread_id
               where t.owner_member_id = b.id and m.direction = 'out' and m.at >= wk.start and m.at < wk.start + interval '7 days')
    ) order by b.name, b.id)
    from member b cross join wk left join preference pref on pref.member_id = b.id where b.id in (select id from sb)), '[]') as members,
  (select json_build_object('seats', count(*)::int, 'left', sum(inmail_credits_left)::int)
    from connection where product = 'LinkedIn Recruiter' and member_id in (select id from sb)) as credits,
  coalesce((select json_agg(json_build_object('id', id, 'owner', owner->>'kind', 'measure', measure, 'split', split, 'chart', chart,
      'position', position, 'mine', owner->>'kind' = 'member', 'sample', sample) order by position, id)
    from dashboard_tile where (owner->>'kind' = 'member' and owner->>'memberId' = $1::text) or (owner->>'kind' = 'team' and owner->>'teamId' = $3::text)), '[]') as tiles`;

/** Run the one statement. @param {Database} db @param {{ me: Me, scope: Scope, now: string }} args @returns {Promise<Facts>} */
export async function readFlowFacts(db, { me, scope, now }) {
  /** @type {import("../../db/database.mjs").Rows<Facts>} */
  const { rows } = await db.query(FLOW_SQL, scopeParams({ me, scope, now }));
  return rows[0];
}
