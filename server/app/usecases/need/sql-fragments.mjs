/* SQL pieces shared by the need reads. Each read stays ONE statement; these are text, not queries.
   - ISO(x): a timestamptz inside json as ISO UTC with Z (top-level columns are converted by server/app/db).
   - TEAM_OF(member): the team in force of a member (latest membership on or before today, ties by id), as identity reads it.
   - NEED_FROM: need n + client c + owner member b + owner's team t (lateral). NEED_HEAD_COLUMNS: what needHeadOf maps. */

import { VISIBLE_NEEDS_CTE } from "../search/sql.mjs";

export const ISO = (/** @type {string} */ x) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

export const TEAM_OF = (
  /** @type {string} */ member
) => `(select m.team_id from membership m where m.member_id = ${member} and m.effective_from <= current_date
  order by m.effective_from desc, m.id desc limit 1)`;

export const NEED_FROM = `need n
  left join client c on c.id = n.client_id
  left join member b on b.id = n.owner_member_id
  left join lateral (select tm.id as team_id, tm.name from team tm where tm.id = ${TEAM_OF("n.owner_member_id")}) t on true`;

/** The need a one-need read is about. $1 = the caller's member id, $2 = the need id asked for, or null.
    Present: that need, unchanged. Absent: the rule of the people part's `the_need` (server/app/usecases/people/sql.mjs):
    among the needs the caller may see (VISIBLE_NEEDS_CTE: own, own team in force, team they partner), the open ones,
    the caller's own first, then newest, ties by id. The statement opens with `with ${VISIBLE_NEEDS}`. */
export const VISIBLE_NEEDS = VISIBLE_NEEDS_CTE.trim();
export const TARGET_NEED = `n.id = case when $2::text is null then (select v.id from vis_need v where v.status = 'open'
  order by (v.owner_member_id = $1) desc, v.created_at desc, v.id limit 1) else $2::text end`;

export const NEED_HEAD_COLUMNS = `n.id, n.client_text, n.client_id, c.name as client_name, c.unit as client_unit, n.unit,
  n.owner_member_id, b.name as owner_name, t.name as team_name, n.deadline, n.status, n.decider, n.created_at, n.sample`;

/** A need is in the caller's team scope: own need, owner in the caller's team, or caller runs its campaign. $1 = caller member id. */
export const IN_TEAM_SCOPE = `(n.owner_member_id = $1 or t.team_id = ${TEAM_OF("$1")}
  or exists (select 1 from campaign cp join campaign_member cb on cb.campaign_id = cp.id where cp.need_id = n.id and cb.member_id = $1))`;

export const COUNTS = (/** @type {string} */ n) => `
  (select count(*)::int from evaluation e where e.need_id = ${n}.id) as found,
  (select count(*)::int from (select distinct on (d.person_id) d.kind from decision d where d.need_id = ${n}.id
     order by d.person_id, d.at desc, d.id desc) k where k.kind = 'keep') as kept,
  (select coalesce(json_object_agg(s.stage, s.c), '{}'::json) from (select p.stage, count(*)::int as c from pipeline_entry p
     where p.need_id = ${n}.id group by p.stage) s) as stage_counts,
  (select json_build_object('id', cp.id, 'state', cp.state, 'lastRunAt',
     (select ${ISO("max(r.at)")} from campaign_run r where r.campaign_id = cp.id))
     from campaign cp where cp.need_id = ${n}.id order by cp.created_at desc, cp.id desc limit 1) as campaign,
  (select coalesce(json_agg(json_build_object('id', o.id, 'name', o.name) order by o.ord, o.name), '[]'::json) from (
     select b2.id, b2.name, min(case when b2.id = ${n}.owner_member_id then 0 else 1 end) as ord from member b2
     where b2.id = ${n}.owner_member_id or b2.id in (select cb.member_id from campaign_member cb join campaign cp on cp.id = cb.campaign_id
       where cp.need_id = ${n}.id)
     group by b2.id, b2.name) o) as owners`;
