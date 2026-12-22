/* Resume: every search_job row left queued or running whose job does not run in this process is launched
   again. The job skips the profiles its need already holds, so no person is written twice. */

import { listOpenJobs } from "./job-store.mjs";
import { launchJob, isRunningHere } from "./run-job.mjs";

const LOG = "[app:search-job]";

/** Out: the ids of the jobs launched again.
    @param {{ db: import("../../db/database.mjs").Database, publish: import("../../usecases/types.ts").Publish, steps: import("./steps.mjs").Steps }} args */
export async function resumeOpenJobs({ db, publish, steps }) {
  const open = await listOpenJobs(db);
  const launched = [];
  for (const job of open) {
    if (isRunningHere(job.id)) continue;
    launchJob({ db, job, publish, steps });
    launched.push(job.id);
  }
  if (launched.length) console.log(`${LOG} resumed ${launched.length} open job(s): ${launched.join(", ")}`);
  return launched;
}
