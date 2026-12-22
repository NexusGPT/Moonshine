/* POST /api/actions/start-search-job { needId }: answers at once with the job's id, the search runs after.

   1. Scope: the need must exist and be in the caller's team scope (writableNeed: owner, owner's team in force,
      or a member of its campaign), read from the authenticated member id, never from the body.
   2. ONE transaction under a per-need lock: the open job of the need (queued or running), or a new `queued` row.
   3. Launch the job in the background (setImmediate: the answer is sent before the search starts). An open job
      that does not run in this process (the process that ran it ended) is resumed here.
   4. Publish `search-job.progress` to the caller AFTER the write committed; answer the ActionResult. */

import type { Database } from "../../db/database.ts";
import type { Steps } from "./steps.ts";
import type { Publish } from "../../usecases/types.ts";
import { ACTIONS } from "../../../../src/contracts/index.ts";
import { writableNeed } from "../../usecases/need/need-access.ts";
import { openOrCreateJob } from "./job-store.ts";
import { launchJob } from "./run-job.ts";

const LOG = "[app:search-job]";
const ACTION = "start-search-job";

const isoSecond = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

export async function startSearchJob({
  db,
  memberId,
  input,
  publish,
  steps,
  now = () => new Date()
}: {
  db: Database;
  memberId: string;
  input: { needId: string };
  publish: Publish;
  steps: Steps;
  now?: () => Date;
}) {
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
