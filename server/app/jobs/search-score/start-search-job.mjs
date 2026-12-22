/* POST /api/actions/start-search-job { needId }: answers at once with the job's id, the search runs after.

   1. Scope: the need must exist and be in the caller's team scope (writableNeed: owner, owner's team in force,
      or a member of its campaign), read from the authenticated member id, never from the body.
   2. ONE transaction under a per-need lock: the open job of the need (queued or running), or a new `queued` row.
   3. Launch the job in the background (setImmediate: the answer is sent before the search starts). An open job
      that does not run in this process (the process that ran it ended) is resumed here.
   4. Publish `search-job.progress` to the caller AFTER the write committed; answer the ActionResult. */

/** @import { Database } from "../../db/database.mjs" */
/** @import { Steps } from "./steps.mjs" */
/** @import { Publish } from "../../usecases/types.ts" */
import { ACTIONS } from "../../../../src/contracts/index.mjs";
import { writableNeed } from "../../usecases/need/need-access.mjs";
import { openOrCreateJob } from "./job-store.mjs";
import { launchJob } from "./run-job.mjs";

const LOG = "[app:search-job]";
const ACTION = "start-search-job";

const isoSecond = (/** @type {Date} */ d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * @param {{ db: Database, memberId: string, input: { needId: string }, publish: Publish, steps: Steps, now?: () => Date }} a
 */
export async function startSearchJob({ db, memberId, input, publish, steps, now = () => new Date() }) {
  const need = await writableNeed(db, memberId, input.needId);
  const at = now();
  const { job, created } = await openOrCreateJob(db, {
    needId: need.id,
    memberId,
    now: at,
    sample: Boolean(steps.sample)
  });
  launchJob({ db, job, publish, steps });
  if (created) {
    try {
      publish(memberId, {
        event: "search-job.progress",
        payload: { jobId: job.id, needId: job.needId, profilesDone: 0, status: "queued" }
      });
    } catch (e) {
      console.error(`${LOG} job ${job.id}: the queued event was not published: ${e instanceof Error ? e.message : e}`);
    }
  }
  return {
    ok: true,
    action: ACTION,
    at: isoSecond(at),
    changes: [
      { record: "search-job", id: job.id, field: "status", before: created ? null : job.status, after: job.status }
    ],
    undoId: null,
    screens: [...ACTIONS[ACTION].screens]
  };
}
