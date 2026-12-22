/* Runs one search job in the background: find the profiles, score at most MAX_PARALLEL at a time, write and
   publish each one as soon as it is scored, keep a failed profile with its reason, then close the job.

   The steps are injected (`steps`), so the order of work is testable without an AI runner:
     steps.prepare({ db, job })                       -> ctx (what every later step needs, read once per job)
     steps.findProfiles({ db, job, ctx })             -> profiles [{ key, ... }] in a stable order
     steps.alreadyWritten({ db, job, ctx, profiles }) -> Set of profile keys this need already holds (resume)
     steps.processProfile({ db, job, ctx, profile, publish }) -> { outcome: 'scored'|'ruled-out'|'failed', ... }
   A profile key already written is skipped, so a resumed job writes no person twice. */

/** @import { Database } from "../../db/database.mjs" */
/** @import { SearchJob } from "../../../../src/contracts/types.ts" */
/** @import { Steps } from "./steps.mjs" */
/** @import { Publish } from "../../usecases/types.ts" */
import { markRunning, setProfilesDone, markDone, markFailed } from "./job-store.mjs";
import { MAX_PARALLEL } from "./constants.mjs";

const LOG = "[app:search-job]";

/** The jobs running in THIS process, by id: a second start returns the running one, a resume skips it. */
/** @type {Map<string, Promise<void>>} */
const running = new Map();

export const isRunningHere = (/** @type {string} */ jobId) => running.has(jobId);
export const runningJobs = () => [...running.keys()];
/** Resolves when the job no longer runs in this process (at once when it does not). It never rejects. */
export const jobEnded = (/** @type {string} */ jobId) => Promise.resolve(running.get(jobId));

/** @param {Publish} publish @param {SearchJob} job @param {number} profilesDone @param {string} status */
function progress(publish, job, profilesDone, status) {
  try {
    publish(job.startedBy, {
      event: "search-job.progress",
      payload: { jobId: job.id, needId: job.needId, profilesDone, status }
    });
  } catch (e) {
    console.error(`${LOG} job ${job.id}: the progress event was not published: ${e instanceof Error ? e.message : e}`);
  }
}

/** Run `fn` over `items`, at most `limit` at the same time, each as soon as a slot frees.
    @template T @param {T[]} items @param {number} limit @param {(item: T, i: number) => Promise<void>} fn */
async function pool(items, limit, fn) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/** @param {{ db: Database, job: SearchJob, publish: Publish, steps: Steps, limit: number }} args */
async function execute({ db, job, publish, steps, limit }) {
  await markRunning(db, job.id);
  const ctx = await steps.prepare({ db, job });
  const profiles = await steps.findProfiles({ db, job, ctx });
  const written = await steps.alreadyWritten({ db, job, ctx, profiles });
  const todo = profiles.filter(p => !written.has(p.key));
  let done = profiles.length - todo.length;
  await setProfilesDone(db, job.id, done);
  progress(publish, job, done, "running");
  await pool(todo, limit, async profile => {
    try {
      await steps.processProfile({ db, job, ctx, profile, publish });
    } catch (e) {
      // A profile whose write itself failed: logged with the real reason; the others continue.
      console.error(
        `${LOG} job ${job.id}: profile ${profile.key} was not written: ${e instanceof Error ? e.stack : e}`
      );
    }
    done += 1;
    await setProfilesDone(db, job.id, done);
    progress(publish, job, done, "running");
  });
  await markDone(db, job.id, done);
  progress(publish, job, done, "done");
}

/**
 * Start the job in the background unless it already runs in this process. Returns at once.
 * A crash of the whole job marks it failed with the real reason and publishes it.
 * @param {{ db: Database, job: SearchJob, publish: Publish, steps: Steps, limit?: number }} args
 */
export function launchJob({ db, job, publish, steps, limit = MAX_PARALLEL }) {
  const started = running.get(job.id);
  if (started) return started;
  const p = (async () => {
    await new Promise(r => setImmediate(r));
    try {
      await execute({ db, job, publish, steps, limit });
    } catch (e) {
      console.error(`${LOG} job ${job.id} failed: ${e instanceof Error ? e.stack : e}`);
      try {
        await markFailed(db, job.id, e instanceof Error ? e.message : undefined);
      } catch (e2) {
        console.error(
          `${LOG} job ${job.id}: the failure could not be written: ${e2 instanceof Error ? e2.message : e2}`
        );
      }
      progress(publish, job, job.profilesDone ?? 0, "failed");
    } finally {
      running.delete(job.id);
    }
  })();
  running.set(job.id, p);
  return p;
}
