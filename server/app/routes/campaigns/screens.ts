/* Screen reads of campaigns: thin. Who calls (any member or partner: everyone reads every team's campaigns,
   signed choice 9), parse the query, ONE use case (one SQL statement), check against the contract, send. */

import type { Ctx } from "../../router.ts";
import { requireRole } from "../../identity/index.ts";
import {
  campaignsReadSchema,
  campaignReadSchema,
  campaignNewReadSchema,
  campaignRunReadSchema,
  reviewQueueReadSchema,
  compareReadSchema,
  CAMPAIGN_SCOPES
} from "../../../../src/contracts/screens/api-campaigns.ts";
import { readCampaigns } from "../../usecases/campaigns/read-campaigns.ts";
import { readCampaign } from "../../usecases/campaigns/read-campaign.ts";
import { readCampaignNew } from "../../usecases/campaigns/read-campaign-new.ts";
import { readCampaignRun } from "../../usecases/campaigns/read-campaign-run.ts";
import { readReviewQueue } from "../../usecases/campaigns/read-review-queue.ts";
import { readCompare } from "../../usecases/campaigns/read-compare.ts";
import { CampaignRefusal } from "../../usecases/campaigns/refusal.ts";
import { nowOf, isoSecond, checked } from "./_http.ts";

const opt = (ctx: Ctx, name: string) => (ctx.query.get(name) ?? "").trim() || null;

function read(screen: string, schema: import("zod").ZodType, run: (ctx: Ctx, memberId: string, now: Date) => unknown) {
  return {
    method: "GET",
    path: `/api/screens/${screen}`,
    async handler(ctx: Ctx) {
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
  read("campaigns", campaignsReadSchema, (ctx: Ctx, memberId, now) => {
    const asked = opt(ctx, "scope") ?? "me";
    const scope = CAMPAIGN_SCOPES.find(s => s === asked);
    if (!scope) ctx.fail("invalid", `scope must be one of ${CAMPAIGN_SCOPES.join(", ")}`, "scope");
    return readCampaigns(ctx.db, { memberId, scope, now: now.toISOString() });
  }),
  read("campaign", campaignReadSchema, (ctx: Ctx, memberId, now) =>
    readCampaign(ctx.db, { memberId, campaignId: opt(ctx, "campaignId"), now: now.toISOString() })
  ),
  read("campaign-new", campaignNewReadSchema, (ctx: Ctx, memberId) =>
    readCampaignNew(ctx.db, { memberId, needId: opt(ctx, "needId") })
  ),
  read("campaign-run", campaignRunReadSchema, (ctx: Ctx, memberId) =>
    readCampaignRun(ctx.db, { memberId, runId: opt(ctx, "runId") })
  ),
  read("review-queue", reviewQueueReadSchema, (ctx: Ctx, memberId) =>
    readReviewQueue(ctx.db, { memberId, campaignId: opt(ctx, "campaignId") })
  ),
  read("compare", compareReadSchema, (ctx: Ctx, memberId) => {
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
