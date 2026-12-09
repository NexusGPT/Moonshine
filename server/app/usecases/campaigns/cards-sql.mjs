/* The campaign card, as CTEs of one statement. Parameters: $1 = the caller's member id, $2 = now (ISO). */

import { CAMPAIGN_STRIP_DAYS } from "../../../../src/contracts/screens/api-campaigns.mjs";
import { iso, bxlDay, CAMPAIGN_NAME, NEW_SINCE_CTE, RUN_JSON, MY_TEAM_CTE, LATEST_DECISION_CTE } from "./sql-parts.mjs";

export const CARDS_CTES = `${MY_TEAM_CTE}, ${NEW_SINCE_CTE}, ${LATEST_DECISION_CTE},
  today as (select ${bxlDay("$2::timestamptz")} as d),
  last_run as (
    select distinct on (r.campaign_id) r.* from campaign_run r order by r.campaign_id, r.at desc, r.id desc
  ),
  card as (
    select c.id, c.team_id, c.state, c.need_id, c.created_at,
      (${CAMPAIGN_NAME("c", "n", "cl", "t")}) as name,
      exists (select 1 from campaign_member b where b.campaign_id = c.id and b.member_id = $1) as mine,
      (exists (select 1 from campaign_member b where b.campaign_id = c.id and b.member_id = $1) or t.partner_id = $1) as can_edit,
      (select count(*)::int from new_person np where np.campaign_id = c.id) as new_count,
      lr.id as last_run_id,
      jsonb_build_object(
        'id', c.id, 'name', (${CAMPAIGN_NAME("c", "n", "cl", "t")}), 'needId', c.need_id, 'clientName', cl.name,
        'teamId', c.team_id, 'teamName', t.name, 'schedule', c.schedule, 'state', c.state, 'poolFirst', c.pool_first,
        'createdAt', ${iso("c.created_at")},
        'members', coalesce((select jsonb_agg(jsonb_build_object('memberId', b.member_id, 'name', coalesce(bd.name, b.member_id), 'isOwner', b.is_owner)
            order by b.is_owner desc, bd.name, b.member_id)
          from campaign_member b left join member bd on bd.id = b.member_id where b.campaign_id = c.id), '[]'::jsonb),
        'mine', exists (select 1 from campaign_member b where b.campaign_id = c.id and b.member_id = $1),
        'canEdit', (exists (select 1 from campaign_member b where b.campaign_id = c.id and b.member_id = $1) or coalesce(t.partner_id = $1, false)),
        'found', (select count(*)::int from campaign_person cp where cp.campaign_id = c.id),
        'newPeople', (select count(*)::int from new_person np where np.campaign_id = c.id),
        'kept', (select count(*)::int from campaign_person cp join latest_decision ld on ld.person_id = cp.person_id and ld.need_id = c.need_id
          where cp.campaign_id = c.id and ld.kind = 'keep'),
        'running', coalesce(lr.id is not null and (${RUN_JSON("lr", "c")})->>'state' = 'running', false),
        'lastRun', case when lr.id is null then null else ${RUN_JSON("lr", "c")} end,
        'days', (select jsonb_agg(jsonb_build_object('day', to_char(g.d, 'YYYY-MM-DD'),
            'newPeople', coalesce((select sum(r.new_people)::int from campaign_run r where r.campaign_id = c.id and ${bxlDay("r.at")} = g.d), 0))
            order by g.d)
          from (select (today.d - k)::date as d from today, generate_series(${CAMPAIGN_STRIP_DAYS - 1}, 0, -1) k) g),
        'sample', c.sample
      ) as card
    from campaign c
    left join need n on n.id = c.need_id
    left join client cl on cl.id = n.client_id
    left join team t on t.id = c.team_id
    left join last_run lr on lr.campaign_id = c.id
  )`;
