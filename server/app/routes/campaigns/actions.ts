/* Action routes of campaigns: wiring only (envelope in _action.ts, work in usecases/campaigns).
   start-campaign · pause-campaign · resume-campaign · start-campaign-run ("Run now": a member of the campaign;
   the same-day guard holds, except after a run of that day that failed). add-campaign-person is the pool part's. */

import type { Rows } from "../../db/database.ts";
import { actionRoute } from "./_action.ts";
import { publish } from "../../stream/index.ts";
import { defaultSteps } from "../../jobs/search-score/index.ts";
import { startCampaign } from "../../usecases/campaigns/start-campaign.ts";
import { setCampaignState } from "../../usecases/campaigns/set-campaign-state.ts";
import { editableCampaign } from "../../usecases/campaigns/campaign-access.ts";
import { runCampaign } from "../../usecases/campaigns/run-campaign.ts";
import { CampaignRefusal } from "../../usecases/campaigns/refusal.ts";

export const routes = [
  actionRoute("start-campaign", async (tx, args) => {
    const out = await startCampaign(tx, args);
    return { changes: out.changes, event: { record: "campaign", id: out.campaignId } };
  }),
  actionRoute("pause-campaign", async (tx, args) => {
    const out = await setCampaignState(tx, { ...args, state: "paused" });
    return { changes: out.changes, event: { record: "campaign", id: args.input.campaignId } };
  }),
  actionRoute("resume-campaign", async (tx, args) => {
    const out = await setCampaignState(tx, { ...args, state: "running" });
    return { changes: out.changes, event: { record: "campaign", id: args.input.campaignId } };
  }),
  actionRoute(
    "start-campaign-run",
    async (db, args) => {
      const c = await editableCampaign(db, args.memberId, args.input.campaignId);
      const unitAnswer: Rows<{ unit: string | null }> = await db.query("select unit from member where id = $1", [
        c.ownerMemberId ?? args.memberId
      ]);
      const { rows } = unitAnswer;
      const out = await runCampaign({
        db: args.db,
        campaign: {
          id: c.id,
          needId: c.needId,
          ownerMemberId: c.ownerMemberId ?? args.memberId,
          ownerUnit: rows[0]?.unit ?? null
        },
        now: args.nowDate,
        manual: true,
        publish,
        steps: defaultSteps
      });
      if (!out.created) throw new CampaignRefusal("conflict", "This campaign already ran today.", "campaignId");
      out.done.catch(e => console.error(`[app:campaigns] run ${out.runId} did not finish: ${e?.stack ?? e}`));
      return {
        changes: [{ record: "campaign-run", id: out.runId, field: "id", before: null, after: out.runId }],
        event: { record: "campaign-run", id: out.runId }
      };
    },
    { tx: false }
  )
];
