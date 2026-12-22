/* POST /api/actions/start-campaign { needId|null, teamId, schedule, poolFirst, memberIds }, in ONE transaction.
   1. A need, when given, must exist (404 on needId). A need that already has a campaign keeps that ONE standing
      search: no second campaign is written; the caller joins its members when not one yet, and the answer names it
      (J3.1 "Save as a campaign" on a need whose campaign the state already holds still reads "Campaign started").
   2. The team must exist and be the caller's team in force, or a team the caller partners: else 403 on teamId.
   3. Every member id must be a member row (400 on memberIds). The caller is always a member of the campaign and its owner;
      the others are members (is_owner false); repeats count once.
   4. Writes the campaign (state running, created now) and one campaign_member row per member.
   Out: changes (the campaign's state, then each campaign-member row). */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { ActionInput } from "../types.ts" */
/** @import { Change } from "../../../../src/contracts/types.ts" */
import { randomUUID } from "node:crypto";
import { CampaignRefusal } from "./refusal.mjs";

const NEED_SQL = `select n.id, c.id as campaign_id, c.state as campaign_state from need n
  left join lateral (select c.id, c.state from campaign c where c.need_id = n.id order by c.created_at, c.id limit 1) c on true where n.id = $1`;
const TEAM_SQL = `select t.id,
    (t.id = (select m.team_id from membership m where m.member_id = $1 and m.effective_from <= current_date
      order by m.effective_from desc, m.id desc limit 1) or coalesce(t.partner_id = $1, false)) as mine
  from team t where t.id = $2`;
const MEMBERS_SQL = `select id from member where id = any($1::text[])`;
const CAMPAIGN_SQL = `insert into campaign (id, need_id, team_id, schedule, state, pool_first, created_at, sample)
  values ($1, $2, $3, $4, 'running', $5, $6, false)`;
const MEMBER_ROW_SQL = `insert into campaign_member (id, campaign_id, member_id, is_owner, sample) values ($1, $2, $3, $4, false)`;

/** @param {Queryable} tx @param {string} memberId @param {string} campaignId @param {string} state */
async function joinCampaign(tx, memberId, campaignId, state) {
  const rowId = `${campaignId}-member-${memberId}`;
  const ins = await tx.query(
    `insert into campaign_member (id, campaign_id, member_id, is_owner, sample) values ($1, $2, $3, false, false)
    on conflict (campaign_id, member_id) do nothing`,
    [rowId, campaignId, memberId]
  );
  /** @type {Change[]} */
  const changes = [{ record: "campaign", id: campaignId, field: "state", before: state, after: state }];
  if (ins.rowCount)
    changes.push({ record: "campaign-member", id: rowId, field: "memberId", before: null, after: memberId });
  return { campaignId, changes };
}

/** @param {Queryable} tx @param {{ memberId: string, input: ActionInput<"start-campaign">, now: string }} args */
export async function startCampaign(tx, { memberId, input, now }) {
  if (input.needId) {
    /** @type {Rows<{ id: string, campaignId: string | null, campaignState: string }>} */
    const needs = await tx.query(NEED_SQL, [input.needId]);
    const need = needs.rows[0];
    if (!need) throw new CampaignRefusal("not-found", `no need has the id "${input.needId}"`, "needId");
    if (need.campaignId) return joinCampaign(tx, memberId, need.campaignId, need.campaignState);
  }
  /** @type {Rows<{ id: string, mine: boolean }>} */
  const teams = await tx.query(TEAM_SQL, [memberId, input.teamId]);
  const team = teams.rows[0];
  if (!team) throw new CampaignRefusal("not-found", `no team has the id "${input.teamId}"`, "teamId");
  if (!team.mine) throw new CampaignRefusal("forbidden", "a campaign is started for your own team", "teamId");
  const others = [...new Set(input.memberIds)].filter(id => id !== memberId);
  /** @type {Rows<{ id: string }>} */
  const found = await tx.query(MEMBERS_SQL, [others]);
  const known = new Set(found.rows.map(r => r.id));
  const unknown = others.filter(id => !known.has(id));
  if (unknown.length) throw new CampaignRefusal("invalid", `unknown member: ${unknown.join(", ")}`, "memberIds");
  const id = `camp-${randomUUID()}`;
  await tx.query(CAMPAIGN_SQL, [id, input.needId, input.teamId, input.schedule.trim(), input.poolFirst, now]);
  /** @type {Change[]} */
  const changes = [{ record: "campaign", id, field: "state", before: null, after: "running" }];
  for (const [i, b] of [memberId, ...others].entries()) {
    const rowId = `${id}-member-${b}`;
    await tx.query(MEMBER_ROW_SQL, [rowId, id, b, i === 0]);
    changes.push({ record: "campaign-member", id: rowId, field: "memberId", before: null, after: b });
  }
  return { campaignId: id, changes };
}
