/* One run of one campaign (the scheduled tick, or "Run now" by one of its members).

   Campaign with a need:
     1. openRun: same-day guard + the campaign_run row (ledger first, before any search).
     2. ONE search through the search part's startSearchJob (as the campaign's owner: writableNeed lets a member of
        the need's campaign start it). It answers at once; the search runs in the background.
     3. When the search ends: takeNeedPeople (the need's evaluated people not yet in the campaign, ruled-out
        people left out) and the run's counts, written once; a failed search writes its reason on the run.
     4. campaign-run.finished to each member of the campaign, after the write.
   Campaign with no need (signed choice 9): the search part's sources (its default steps' findProfiles), then
   poolRun in one transaction; the people land in the pool (person + source + campaign_person rows).
   A send: none. Every step that fails is logged at error level with the real reason and written on the run.
   Out: { created, runId, done } (done resolves when the run's counts are written). */

import { startSearchJob, launchJob } from "../../jobs/search-score/index.mjs";
import { CAMPAIGN_TIME_ZONE } from "../../../../src/contracts/screens/api-campaigns.mjs";
import { dayIn } from "./clock.mjs";
import { openRun, failRun, takeNeedPeople, poolRun, campaignMemberIds } from "./run-store.mjs";

const LOG = "[app:campaigns]";
export const ASKED_NEED = "The need's criteria, on the LinkedIn sample and the CRM sample";
export const ASKED_POOL = "Everyone the LinkedIn sample and the CRM sample hold, for the pool";

async function announce({ db, publish, campaignId, runId }) {
  try {
    const { rows } = await db.query("select new_people, failure_reason from campaign_run where id = $1", [runId]);
    const r = rows[0];
    for (const memberId of await campaignMemberIds(db, campaignId)) {
      publish(memberId, {
        event: "campaign-run.finished",
        payload: { campaignId, runId, newPeople: r.newPeople, failed: r.failureReason !== null }
      });
    }
  } catch (e) {
    console.error(`${LOG} run ${runId}: the finished event was not published: ${e?.message ?? e}`);
  }
}

async function finishNeedRun({ db, campaign, runId, jobId, publish }) {
  try {
    const job = (await db.query("select status, failure_reason from search_job where id = $1", [jobId])).rows[0];
    if (job?.status === "failed") await failRun(db, runId, `The search failed: ${job.failureReason}`);
    await takeNeedPeople(db, { campaignId: campaign.id, needId: campaign.needId, runId });
  } catch (e) {
    console.error(`${LOG} run ${runId}: the people were not taken in: ${e?.stack ?? e}`);
    try {
      await failRun(db, runId, e?.message);
    } catch (e2) {
      console.error(`${LOG} run ${runId}: the failure was not written: ${e2?.message ?? e2}`);
    }
  }
  await announce({ db, publish, campaignId: campaign.id, runId });
}

/**
 * @param {{ db: object, campaign: { id: string, needId: string|null, ownerMemberId: string, ownerUnit?: string|null },
 *   now: Date, manual: boolean, publish: Function, steps: object }} a
 */
export async function runCampaign({ db, campaign, now, manual, publish, steps }) {
  const day = dayIn(now, CAMPAIGN_TIME_ZONE);
  const at = now.toISOString();
  if (!campaign.needId) {
    const profiles = await steps.findProfiles({ db, job: null, ctx: { unit: campaign.ownerUnit ?? null } });
    const out = await poolRun(db, { campaignId: campaign.id, day, at, asked: ASKED_POOL, manual, profiles });
    if (out.created) await announce({ db, publish, campaignId: campaign.id, runId: out.runId });
    return { created: out.created, runId: out.runId, done: Promise.resolve() };
  }
  const opened = await openRun(db, {
    campaignId: campaign.id,
    day,
    at,
    asked: ASKED_NEED,
    manual,
    sample: Boolean(steps.sample)
  });
  if (!opened.created) return { created: false, runId: opened.runId, done: Promise.resolve() };
  const runId = opened.runId;
  let jobId;
  try {
    const result = await startSearchJob({
      db,
      memberId: campaign.ownerMemberId,
      input: { needId: campaign.needId },
      publish,
      steps,
      now: () => now
    });
    jobId = result.changes[0].id;
  } catch (e) {
    console.error(`${LOG} run ${runId}: the search did not start: ${e?.message ?? e}`);
    await failRun(db, runId, `The search did not start: ${e?.message ?? e}`);
    await announce({ db, publish, campaignId: campaign.id, runId });
    return { created: true, runId, done: Promise.resolve() };
  }
  // The job runs in this process now: launchJob hands back its running promise (it never rejects).
  const searching = launchJob({ db, job: { id: jobId }, publish, steps });
  const done = Promise.resolve(searching).then(() => finishNeedRun({ db, campaign, runId, jobId, publish }));
  return { created: true, runId, jobId, done };
}
