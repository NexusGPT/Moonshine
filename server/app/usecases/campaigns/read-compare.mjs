/* GET /api/screens/compare?campaignId=&personIds=a,b,c : ONE statement. At most COMPARE_MAX people
   (a fourth: 422 on personIds, drawing compare state limit). Without personIds: the people of the campaign's
   current intake (taken at or after its last run that took people) whose latest decision is keep, best score
   first, at most COMPARE_MAX. The need = the campaign's need. Each person: marks beside the criteria, score,
   reason line, latest decision, stage. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-campaigns.mjs").compareReadSchema>} Data */
import { COMPARE_MAX } from "../../../../src/contracts/screens/api-campaigns.mjs";
import { NEED_TITLE, NEW_SINCE_CTE, LATEST_DECISION_CTE } from "./sql-parts.mjs";
import { MARKS_JSON } from "./marks-sql.mjs";
import { CampaignRefusal } from "./refusal.mjs";

const SQL = `with ${NEW_SINCE_CTE}, ${LATEST_DECISION_CTE},
  the_c as (
    select c.* from campaign c
    where ($2::text is not null and c.id = $2) or ($2::text is null)
    order by exists (select 1 from campaign_member b where b.campaign_id = c.id and b.member_id = $1) desc, c.created_at desc, c.id limit 1
  ),
  picked as (
    select x.pid, x.ord from unnest($3::text[]) with ordinality as x(pid, ord) where $3::text[] is not null
    union all
    select q.person_id, row_number() over (order by q.value desc nulls last, q.person_id) from (
      select cp.person_id, sc.value from campaign_person cp
      join the_c c on c.id = cp.campaign_id
      join new_since ns on ns.campaign_id = c.id
      join latest_decision ld on ld.person_id = cp.person_id and ld.need_id = c.need_id and ld.kind = 'keep'
      left join score sc on sc.person_id = cp.person_id and sc.need_id = c.need_id
      where $3::text[] is null and (ns.since is null or cp.at >= ns.since)
      order by sc.value desc nulls last, cp.person_id limit ${COMPARE_MAX}) q
  )
  select
    (select jsonb_build_object('id', n.id, 'title', ${NEED_TITLE("n", "cl")}) from need n left join client cl on cl.id = n.client_id where n.id = c.need_id) as need,
    coalesce((select jsonb_agg(jsonb_build_object('id', cr.id, 'text', cr.text, 'priority', cr.priority)
      order by (cr.priority = 'must-have') desc, cr.id) from criterion cr where cr.need_id = c.need_id), '[]'::jsonb) as criteria,
    coalesce((select jsonb_agg(jsonb_build_object('personId', pk.pid, 'name', coalesce(p.first_name || ' ' || p.last_name, pk.pid),
        'headline', p.headline, 'score', sc.value, 'reasonLine', e.reason_line, 'marks', ${MARKS_JSON("e", "c.need_id")},
        'decision', ld.kind, 'stage', pe.stage, 'sample', coalesce(p.sample, true)) order by pk.ord)
      from picked pk join person p on p.id = pk.pid
      left join evaluation e on e.person_id = pk.pid and e.need_id = c.need_id
      left join score sc on sc.person_id = pk.pid and sc.need_id = c.need_id
      left join latest_decision ld on ld.person_id = pk.pid and ld.need_id = c.need_id
      left join pipeline_entry pe on pe.person_id = pk.pid and pe.need_id = c.need_id), '[]'::jsonb) as people
  from the_c c`;

/** @param {Database} db @param {{ memberId: string, campaignId: string | null, personIds: string[] | null }} args */
export async function readCompare(db, { memberId, campaignId, personIds }) {
  if (personIds && personIds.length > COMPARE_MAX) {
    throw new CampaignRefusal("refused", `${COMPARE_MAX} people at most side by side`, "personIds");
  }
  /** @type {Rows<{ need: Data["need"], criteria: Data["criteria"], people: Data["people"] }>} */
  const { rows } = await db.query(SQL, [memberId, campaignId, personIds]);
  const r = rows[0];
  if (!r) {
    if (campaignId) throw new CampaignRefusal("not-found", `no campaign has the id "${campaignId}"`, "campaignId");
    return { need: null, criteria: [], people: [], max: COMPARE_MAX };
  }
  return { need: r.need ?? null, criteria: r.criteria, people: r.people, max: COMPARE_MAX };
}
