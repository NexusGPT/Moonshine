/* POST /api/campaigns/run-due: the scheduled run, called by a Nexus workflow with the app token and the
   tick secret (_tick-guard.mjs; else the router's 404). No person: the campaign's owner starts its search.
   Out (200): { weekday, day, runs: [{ campaignId, runId, created }] }. The answer leaves before the searches end. */

/** @import { Ctx } from "../../router.mjs" */
import { publish } from "../../stream/index.mjs";
import { defaultSteps } from "../../jobs/search-score/index.mjs";
import { runDueCampaigns } from "../../usecases/campaigns/run-due.mjs";
import { guard, TICK_PATH } from "./_tick-guard.mjs";
import { nowOf } from "./_http.mjs";

async function runDue(/** @type {Ctx} */ ctx) {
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
