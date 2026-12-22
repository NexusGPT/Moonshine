/* GET /api/screens/review-queue?campaignId=: ONE statement. Absent id: among the caller's campaigns, the
   one with the most new people, then the newest; else (none of their own) the same rule over every campaign.
   Out: the campaign, ONLY its new people (shared number `new-people`), best score first, each with marks beside
   the criteria, reason line and sources; reviewed = people of the same intake (taken at or after the last
   run that took people) who already hold a decision; total = new + reviewed. No campaign: campaign null. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-campaigns.mjs").reviewQueueReadSchema>} Data */
import { CAMPAIGN_NAME, NEW_SINCE_CTE, iso } from "./sql-parts.mjs";
import { MARKS_JSON } from "./marks-sql.mjs";
import { CampaignRefusal } from "./refusal.mjs";

const SQL = `with ${NEW_SINCE_CTE},
  the_c as (
    select c.* from campaign c
    where ($2::text is not null and c.id = $2) or ($2::text is null)
    order by exists (select 1 from campaign_member b where b.campaign_id = c.id and b.member_id = $1) desc,
      (select count(*) from new_person np where np.campaign_id = c.id) desc, c.created_at desc, c.id limit 1
  )
  select jsonb_build_object('id', c.id, 'name', (${CAMPAIGN_NAME("c", "n", "cl", "t")}), 'needId', c.need_id) as campaign,
    coalesce((select jsonb_agg(jsonb_build_object('personId', np.person_id, 'firstName', coalesce(p.first_name, ''), 'lastName', coalesce(p.last_name, ''),
        'name', coalesce(p.first_name || ' ' || p.last_name, np.person_id), 'headline', p.headline, 'score', sc.value, 'reasonLine', e.reason_line,
        'marks', ${MARKS_JSON("e", "c.need_id")},
        'sources', coalesce((select jsonb_agg(distinct s.kind) from source s where s.person_id = np.person_id), '[]'::jsonb)
          || case when exists (select 1 from source s where s.person_id = np.person_id and s.kind = np.source_kind) then '[]'::jsonb else jsonb_build_array(np.source_kind) end,
        'at', ${iso("np.at")}, 'sample', coalesce(p.sample, true))
        order by sc.value desc nulls last, np.person_id)
      from new_person np left join person p on p.id = np.person_id
      left join evaluation e on e.person_id = np.person_id and e.need_id = c.need_id
      left join score sc on sc.person_id = np.person_id and sc.need_id = c.need_id
      where np.campaign_id = c.id), '[]'::jsonb) as people,
    (select count(*)::int from campaign_person cp join new_since ns on ns.campaign_id = cp.campaign_id
      where cp.campaign_id = c.id and (ns.since is null or cp.at >= ns.since) and c.need_id is not null
        and exists (select 1 from decision d where d.need_id = c.need_id and d.person_id = cp.person_id)) as reviewed
  from the_c c
  left join need n on n.id = c.need_id left join client cl on cl.id = n.client_id left join team t on t.id = c.team_id`;

/** @param {Database} db @param {{ memberId: string, campaignId: string | null }} args */
export async function readReviewQueue(db, { memberId, campaignId }) {
  /** @type {Rows<{ campaign: Data["campaign"], people: Data["people"], reviewed: number }>} */
  const { rows } = await db.query(SQL, [memberId, campaignId]);
  const r = rows[0];
  if (!r) {
    if (campaignId) throw new CampaignRefusal("not-found", `no campaign has the id "${campaignId}"`, "campaignId");
    return { campaign: null, people: [], reviewed: 0, total: 0 };
  }
  return { campaign: r.campaign, people: r.people, reviewed: r.reviewed, total: r.people.length + r.reviewed };
}
