/* POST /api/campaigns/run-due: the scheduled run, called by a Nexus workflow with the app token and the
   tick secret (_tick-guard.ts; else the router's 404). No person: the campaign's owner starts its search.
   Out (200): { weekday, day, runs: [{ campaignId, runId, created }] }. The answer leaves before the searches end. */

import type { Ctx } from "../../router.ts";
import { publish } from "../../stream/index.ts";
import { defaultSteps } from "../../jobs/search-score/index.ts";
import { runDueCampaigns } from "../../usecases/campaigns/run-due.ts";
import { guard, TICK_PATH } from "./_tick-guard.ts";
import { nowOf } from "./_http.ts";

async function runDue(ctx: Ctx) {
  guard(ctx);
  const now = nowOf(ctx);
  const out = await runDueCampaigns({ db: ctx.db, now, publish, steps: defaultSteps });
  for (const r of out.runs)
    r.done.catch(e => console.error(`[app:campaigns] run ${r.runId} did not finish: ${e?.stack ?? e}`));
  return {
    weekday: out.weekday,
    day: out.day,
    runs: out.runs.map(({ campaignId, runId, created }) => ({ campaignId, runId, created }))
  };
}

export const routes = [{ method: "POST", path: TICK_PATH, handler: runDue }];
