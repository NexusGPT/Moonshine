/* GET /api/screens/campaigns: ONE statement. Every member reads every team's campaigns (signed choice 9);
   `scope` narrows the list: me (the caller is one of its members), team (the caller's team in force), all.
   figures: new to review (sum of new people of the listed campaigns), running, paused, count.
   todayRuns: the runs of the listed campaigns on today's day (Europe/Brussels), newest first. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-campaigns.mjs").campaignsReadSchema>} Data */
import { CARDS_CTES } from "./cards-sql.mjs";
import { RUN_JSON, bxlDay } from "./sql-parts.mjs";

const SQL = `with ${CARDS_CTES},
  listed as (
    select k.* from card k
    where $3 = 'all' or ($3 = 'me' and k.mine) or ($3 = 'team' and k.team_id = (select team_id from my_team))
  )
  select
    coalesce((select jsonb_agg(l.card order by l.mine desc, l.created_at desc, l.id) from listed l), '[]'::jsonb) as campaigns,
    (select coalesce(sum(l.new_count), 0)::int from listed l) as new_to_review,
    (select count(*)::int from listed l where l.state = 'running') as running,
    (select count(*)::int from listed l where l.state = 'paused') as paused,
    (select count(*)::int from listed l) as total,
    coalesce((select jsonb_agg(${RUN_JSON("r", "c")} || jsonb_build_object('campaignName', l.name) order by r.at desc, r.id)
      from campaign_run r join listed l on l.id = r.campaign_id join campaign c on c.id = r.campaign_id
      where ${bxlDay("r.at")} = (select d from today)), '[]'::jsonb) as today_runs,
    (select jsonb_build_object('id', t.id, 'name', t.name) from team t where t.id = (select team_id from my_team)) as my_team`;

/** @param {Database} db @param {{ memberId: string, scope: Data["scope"], now: string }} args */
export async function readCampaigns(db, { memberId, scope, now }) {
  /** @type {Rows<{ campaigns: Data["campaigns"], newToReview: number, running: number, paused: number, total: number, todayRuns: Data["todayRuns"], myTeam: Data["myTeam"] }>} */
  const { rows } = await db.query(SQL, [memberId, now, scope]);
  const r = rows[0];
  return {
    scope,
    figures: { newToReview: r.newToReview, running: r.running, paused: r.paused, campaigns: r.total },
    campaigns: r.campaigns,
    todayRuns: r.todayRuns,
    myTeam: r.myTeam ?? null
  };
}
