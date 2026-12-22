/* GET /api/screens/campaign-new?needId=: ONE statement. Absent id: the caller's newest open need.
   Out: the need (title, client, number of people it holds = evaluation rows, the campaign already standing for
   it), the default name (= the need's title, or "Pool, <team>" with no need) and schedule, the caller's team
   in force and its members (the caller marked), the need's criteria (must-have first). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-campaigns.mjs").campaignNewReadSchema>} Data */
import { DEFAULT_CAMPAIGN_SCHEDULE } from "../../../../src/contracts/screens/api-campaigns.mjs";
import { MY_TEAM_CTE, NEED_TITLE } from "./sql-parts.mjs";
import { CampaignRefusal } from "./refusal.mjs";

const SQL = `with ${MY_TEAM_CTE},
  the_need as (
    select n.id, (${NEED_TITLE("n", "cl")}) as title, cl.name as client_name
    from need n left join client cl on cl.id = n.client_id
    where ($2::text is not null and n.id = $2) or ($2::text is null and n.owner_member_id = $1 and n.status = 'open')
    order by n.created_at desc, n.id limit 1
  )
  select
    (select jsonb_build_object('id', tn.id, 'title', tn.title, 'clientName', tn.client_name,
        'peopleCount', (select count(*)::int from evaluation e where e.need_id = tn.id),
        'campaignId', (select c.id from campaign c where c.need_id = tn.id order by c.created_at desc, c.id limit 1))
      from the_need tn) as need,
    (select jsonb_build_object('id', t.id, 'name', t.name) from team t where t.id = (select team_id from my_team)) as team,
    coalesce((select jsonb_agg(jsonb_build_object('memberId', b.id, 'name', b.name, 'you', b.id = $1) order by (b.id = $1) desc, b.name)
      from member b where b.id in (
        select distinct on (m.member_id) m.member_id from membership m where m.effective_from <= current_date
        order by m.member_id, m.effective_from desc, m.id desc
      ) and (select team_id from my_team) = (
        select m2.team_id from membership m2 where m2.member_id = b.id and m2.effective_from <= current_date
        order by m2.effective_from desc, m2.id desc limit 1)), '[]'::jsonb) as team_members,
    coalesce((select jsonb_agg(jsonb_build_object('id', cr.id, 'text', cr.text, 'priority', cr.priority)
      order by (cr.priority = 'must-have') desc, cr.id) from criterion cr where cr.need_id = (select id from the_need)), '[]'::jsonb) as criteria`;

/** @param {Database} db @param {{ memberId: string, needId: string | null }} args */
export async function readCampaignNew(db, { memberId, needId }) {
  /** @type {Rows<{ need: Data["need"], team: Data["team"], teamMembers: Data["teamMembers"], criteria: Data["criteria"] }>} */
  const { rows } = await db.query(SQL, [memberId, needId]);
  const r = rows[0];
  if (needId && !r.need) throw new CampaignRefusal("not-found", `no need has the id "${needId}"`, "needId");
  const defaultName = r.need ? r.need.title : `Pool, ${r.team?.name ?? "my team"}`;
  return {
    need: r.need ?? null,
    defaultName,
    defaultSchedule: DEFAULT_CAMPAIGN_SCHEDULE,
    team: r.team ?? null,
    teamMembers: r.teamMembers,
    criteria: r.criteria
  };
}
