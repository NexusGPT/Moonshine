/* GET /api/screens/campaign-run?runId=: ONE statement. Absent id: the newest run of the caller's
   campaigns, else the newest run of any campaign. None: 404 on runId.
   Out: the run (found, new, known = found - new, asked, missed, failure, its state), its campaign, the people
   that run took (campaign_person rows taken at the run's start or later, before the next run of the campaign),
   and toReview = the campaign's new people (shared number `new-people`). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-campaigns.mjs").campaignRunReadSchema>} Data */
import { RUN_JSON, CAMPAIGN_NAME, NEW_SINCE_CTE, LATEST_DECISION_CTE, iso } from "./sql-parts.mjs";
import { CampaignRefusal } from "./refusal.mjs";

const SQL = `with ${NEW_SINCE_CTE}, ${LATEST_DECISION_CTE},
  the_run as (
    select r.* from campaign_run r
    where ($2::text is not null and r.id = $2) or ($2::text is null)
    order by exists (select 1 from campaign_member b where b.campaign_id = r.campaign_id and b.member_id = $1) desc, r.at desc, r.id limit 1
  ),
  next_run as (
    select min(r.at) as at from campaign_run r, the_run tr where r.campaign_id = tr.campaign_id and r.at > tr.at
  )
  select ${RUN_JSON("tr", "c")} as run,
    jsonb_build_object('id', c.id, 'name', (${CAMPAIGN_NAME("c", "n", "cl", "t")}), 'needId', c.need_id,
      'canEdit', exists (select 1 from campaign_member b where b.campaign_id = c.id and b.member_id = $1) or coalesce(t.partner_id = $1, false)) as campaign,
    coalesce((select jsonb_agg(jsonb_build_object('personId', cp.person_id, 'name', coalesce(p.first_name || ' ' || p.last_name, cp.person_id),
        'headline', p.headline, 'sourceKind', cp.source_kind, 'at', ${iso("cp.at")}, 'score', sc.value, 'decision', ld.kind, 'sample', cp.sample)
        order by sc.value desc nulls last, cp.person_id)
      from campaign_person cp left join person p on p.id = cp.person_id
      left join score sc on sc.person_id = cp.person_id and sc.need_id = c.need_id
      left join latest_decision ld on ld.person_id = cp.person_id and ld.need_id = c.need_id
      where cp.campaign_id = c.id and cp.at >= tr.at and (nr.at is null or cp.at < nr.at)), '[]'::jsonb) as people,
    (select count(*)::int from new_person np where np.campaign_id = c.id) as to_review
  from the_run tr cross join next_run nr
  join campaign c on c.id = tr.campaign_id
  left join need n on n.id = c.need_id left join client cl on cl.id = n.client_id left join team t on t.id = c.team_id`;

/** @param {Database} db @param {{ memberId: string, runId: string | null }} args */
export async function readCampaignRun(db, { memberId, runId }) {
  /** @type {Rows<{ run: Data["run"], campaign: Data["campaign"], people: Data["people"], toReview: number }>} */
  const { rows } = await db.query(SQL, [memberId, runId]);
  const r = rows[0];
  if (!r)
    throw new CampaignRefusal("not-found", runId ? `no run has the id "${runId}"` : "no campaign has run yet", "runId");
  return { run: r.run, campaign: r.campaign, people: r.people, toReview: r.toReview };
}
