/* Screen reads of campaigns: thin. Who calls (any member or partner: everyone reads every team's campaigns,
   signed choice 9), parse the query, ONE use case (one SQL statement), check against the contract, send. */

import { requireRole } from "../../identity/index.mjs";
import {
  campaignsReadSchema,
  campaignReadSchema,
  campaignNewReadSchema,
  campaignRunReadSchema,
  reviewQueueReadSchema,
  compareReadSchema,
  CAMPAIGN_SCOPES
} from "../../../../src/contracts/screens/api-campaigns.mjs";
import { readCampaigns } from "../../usecases/campaigns/read-campaigns.mjs";
import { readCampaign } from "../../usecases/campaigns/read-campaign.mjs";
import { readCampaignNew } from "../../usecases/campaigns/read-campaign-new.mjs";
import { readCampaignRun } from "../../usecases/campaigns/read-campaign-run.mjs";
import { readReviewQueue } from "../../usecases/campaigns/read-review-queue.mjs";
import { readCompare } from "../../usecases/campaigns/read-compare.mjs";
import { CampaignRefusal } from "../../usecases/campaigns/refusal.mjs";
import { nowOf, isoSecond, checked } from "./_http.mjs";

const opt = (ctx, name) => (ctx.query.get(name) ?? "").trim() || null;

function read(screen, schema, run) {
  return {
    method: "GET",
    path: `/api/screens/${screen}`,
    async handler(ctx) {
      const me = await requireRole(ctx, "member");
      if (!me) return;
      const now = nowOf(ctx);
      let data;
      try {
        data = await run(ctx, me.member.id, now);
      } catch (e) {
        if (e instanceof CampaignRefusal) ctx.fail(e.code, e.message, e.field);
        throw e;
      }
      return checked(ctx, schema, { screen, at: isoSecond(now), data });
    }
  };
}

export const routes = [
  read("campaigns", campaignsReadSchema, (ctx, memberId, now) => {
    const scope = opt(ctx, "scope") ?? "me";
    if (!CAMPAIGN_SCOPES.includes(scope))
      ctx.fail("invalid", `scope must be one of ${CAMPAIGN_SCOPES.join(", ")}`, "scope");
    return readCampaigns(ctx.db, { memberId, scope, now: now.toISOString() });
  }),
  read("campaign", campaignReadSchema, (ctx, memberId, now) =>
    readCampaign(ctx.db, { memberId, campaignId: opt(ctx, "campaignId"), now: now.toISOString() })
  ),
  read("campaign-new", campaignNewReadSchema, (ctx, memberId) =>
    readCampaignNew(ctx.db, { memberId, needId: opt(ctx, "needId") })
  ),
  read("campaign-run", campaignRunReadSchema, (ctx, memberId) =>
    readCampaignRun(ctx.db, { memberId, runId: opt(ctx, "runId") })
  ),
  read("review-queue", reviewQueueReadSchema, (ctx, memberId) =>
    readReviewQueue(ctx.db, { memberId, campaignId: opt(ctx, "campaignId") })
  ),
  read("compare", compareReadSchema, (ctx, memberId) => {
    const raw = opt(ctx, "personIds");
    const personIds = raw
      ? [
          ...new Set(
            raw
              .split(",")
              .map(s => s.trim())
              .filter(Boolean)
          )
        ]
      : null;
    return readCompare(ctx.db, { memberId, campaignId: opt(ctx, "campaignId"), personIds });
  })
];
