/* The scheduled tick (a Nexus workflow calls it on weekday mornings): every RUNNING campaign that has no run on
   today's Brussels day and whose schedule time (the HH:MM in its schedule text; none = all day) has come.
   On a Saturday or a Sunday (Brussels) it starts nothing (signed choice 9). Out: { weekday, day, runs }. */

import type { Database, Rows } from "../../db/database.ts";
import type { Publish } from "../types.ts";
import type { Steps } from "../../jobs/search-score/steps.ts";
import { dayIn, minutesIn, isWeekday, scheduleMinutes } from "./clock.ts";
import { runCampaign } from "./run-campaign.ts";
import { CAMPAIGN_TIME_ZONE } from "../../../../src/contracts/screens/api-campaigns.ts";

const DUE_SQL = `select c.id, c.need_id, c.schedule,
    (select b.member_id from campaign_member b where b.campaign_id = c.id and b.is_owner limit 1) as owner_member_id,
    (select bd.unit from campaign_member b join member bd on bd.id = b.member_id where b.campaign_id = c.id and b.is_owner limit 1) as owner_unit
  from campaign c
  where c.state = 'running'
    and not exists (select 1 from campaign_run r where r.campaign_id = c.id and (r.at at time zone '${CAMPAIGN_TIME_ZONE}')::date = $1::date)
  order by c.created_at, c.id`;

export async function runDueCampaigns({
  db,
  now,
  publish,
  steps
}: {
  db: Database;
  now: Date;
  publish: Publish;
  steps: Steps;
}) {
  const day = dayIn(now, CAMPAIGN_TIME_ZONE);
  if (!isWeekday(now, CAMPAIGN_TIME_ZONE)) return { weekday: false, day, runs: [] };
  const minutes = minutesIn(now, CAMPAIGN_TIME_ZONE);
  const {
    rows
  }: Rows<{
    id: string;
    needId: string | null;
    schedule: string;
    ownerMemberId: string | null;
    ownerUnit: string | null;
  }> = await db.query(DUE_SQL, [day]);
  const runs: { campaignId: string; runId: string; created: boolean; done: Promise<unknown> }[] = [];
  for (const c of rows) {
    if (scheduleMinutes(c.schedule) > minutes) continue;
    if (!c.ownerMemberId) {
      console.error(`[app:campaigns] campaign ${c.id} has no owner: not run`);
      continue;
    }
    const out = await runCampaign({
      db,
      campaign: { id: c.id, needId: c.needId, ownerMemberId: c.ownerMemberId, ownerUnit: c.ownerUnit },
      now,
      manual: false,
      publish,
      steps
    });
    runs.push({ campaignId: c.id, runId: out.runId, created: out.created, done: out.done });
  }
  return { weekday: true, day, runs };
}
