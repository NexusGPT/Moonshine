/* GET /api/screens/campaign?campaignId=: ONE statement. Absent id: the caller's newest campaign
   (one of its members), else the newest campaign of any team. None: 404 on campaignId.
   Out: the card, every run (newest first), the funnel over the campaign's people for its need (found, new,
   kept = latest decision keep, contacted / replied / interview = pipeline stage dates holding that stage),
   the need's criteria (must-have first), the campaign's people newest first (at most 50). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-campaigns.mjs").campaignReadSchema>} Data */
import { CARDS_CTES } from "./cards-sql.mjs";
import { RUN_JSON, iso } from "./sql-parts.mjs";
import { CampaignRefusal } from "./refusal.mjs";

export const CAMPAIGN_PEOPLE_MAX = 50;

const SQL = `with ${CARDS_CTES},
  the_c as (
    select k.* from card k
    where ($3::text is not null and k.id = $3) or ($3::text is null)
    order by (k.id = $3) desc nulls last, k.mine desc, k.created_at desc, k.id limit 1
  ),
  stage_of as (
    select pe.person_id, pe.stage_dates from pipeline_entry pe join the_c on pe.need_id = the_c.need_id
  )
  select the_c.card,
    coalesce((select jsonb_agg(${RUN_JSON("r", "c")} order by r.at desc, r.id) from campaign_run r join campaign c on c.id = r.campaign_id
      where r.campaign_id = the_c.id), '[]'::jsonb) as runs,
    (select count(*)::int from campaign_person cp join stage_of s on s.person_id = cp.person_id where cp.campaign_id = the_c.id and s.stage_dates ? 'Contacted') as contacted,
    (select count(*)::int from campaign_person cp join stage_of s on s.person_id = cp.person_id where cp.campaign_id = the_c.id and s.stage_dates ? 'Replied') as replied,
    (select count(*)::int from campaign_person cp join stage_of s on s.person_id = cp.person_id where cp.campaign_id = the_c.id and s.stage_dates ? 'Interview') as interview,
    coalesce((select jsonb_agg(jsonb_build_object('id', cr.id, 'text', cr.text, 'priority', cr.priority)
      order by (cr.priority = 'must-have') desc, cr.id) from criterion cr where cr.need_id = the_c.need_id), '[]'::jsonb) as criteria,
    coalesce((select jsonb_agg(x.j order by x.at desc, x.pid) from (
      select cp.at, cp.person_id as pid, jsonb_build_object('personId', cp.person_id, 'name', coalesce(p.first_name || ' ' || p.last_name, cp.person_id),
        'headline', p.headline, 'sourceKind', cp.source_kind, 'at', ${iso("cp.at")}, 'score', sc.value, 'decision', ld.kind, 'sample', cp.sample) as j
      from campaign_person cp left join person p on p.id = cp.person_id
      left join score sc on sc.person_id = cp.person_id and sc.need_id = the_c.need_id
      left join latest_decision ld on ld.person_id = cp.person_id and ld.need_id = the_c.need_id
      where cp.campaign_id = the_c.id order by cp.at desc, cp.person_id limit ${CAMPAIGN_PEOPLE_MAX}) x), '[]'::jsonb) as people
  from the_c`;

/** @param {Database} db @param {{ memberId: string, campaignId: string | null, now: string }} args */
export async function readCampaign(db, { memberId, campaignId, now }) {
  /** @type {Rows<{ card: Data["campaign"], runs: Data["runs"], contacted: number, replied: number, interview: number, criteria: Data["criteria"], people: Data["people"] }>} */
  const { rows } = await db.query(SQL, [memberId, now, campaignId]);
  const r = rows[0];
  if (!r || (campaignId && r.card.id !== campaignId)) {
    throw new CampaignRefusal(
      "not-found",
      campaignId ? `no campaign has the id "${campaignId}"` : "there is no campaign yet",
      "campaignId"
    );
  }
  const card = r.card;
  return {
    campaign: card,
    runs: r.runs,
    funnel: {
      found: card.found,
      newPeople: card.newPeople,
      kept: card.kept,
      contacted: r.contacted,
      replied: r.replied,
      interview: r.interview
    },
    criteria: r.criteria,
    people: r.people
  };
}
