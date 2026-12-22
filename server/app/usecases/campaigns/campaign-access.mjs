/* Who may change a campaign (signed choice 9): its own members (campaign_member), and the partner of its team
   (a partner passes every member check). Everyone else reads it only. ONE statement. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
import { CampaignRefusal, NOT_YOUR_CAMPAIGN } from "./refusal.mjs";

const SQL = `select c.id, c.need_id, c.team_id, c.schedule, c.state, c.pool_first, c.sample,
    (exists (select 1 from campaign_member b where b.campaign_id = c.id and b.member_id = $1) or coalesce(t.partner_id = $1, false)) as editable,
    (select b.member_id from campaign_member b where b.campaign_id = c.id and b.is_owner limit 1) as owner_member_id
  from campaign c left join team t on t.id = c.team_id where c.id = $2`;

/** The campaign row (with ownerMemberId), when the caller may change it. Else not-found or forbidden.
    @param {Queryable} db @param {string} memberId @param {string} campaignId */
export async function editableCampaign(db, memberId, campaignId) {
  /** @type {Rows<{ id: string, needId: string | null, teamId: string | null, schedule: string, state: string, poolFirst: boolean, sample: boolean, editable: boolean, ownerMemberId: string | null }>} */
  const { rows } = await db.query(SQL, [memberId, campaignId]);
  const c = rows[0];
  if (!c) throw new CampaignRefusal("not-found", `no campaign has the id "${campaignId}"`, "campaignId");
  if (!c.editable) throw new CampaignRefusal("forbidden", NOT_YOUR_CAMPAIGN, null);
  return c;
}
