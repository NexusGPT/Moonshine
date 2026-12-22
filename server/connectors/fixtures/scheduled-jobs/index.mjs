/* The fixture scheduled-jobs connector (invented test connector): a timer that keeps the jobs it was given and
   runs a job only when a test calls tick(name). It never runs anything by itself. */
/** @import { ScheduledJobsConnector } from "../../contracts/scheduled-jobs.mjs" */

/** @type {string[]} */
let jobs = [];
/** @type {((name: string) => Promise<{ ok: boolean, note?: string }>) | null} */
let runner = null;
/** @type {ScheduledJobsConnector & { tick: (name: string) => Promise<unknown> }} */
const connector = {
  label: "Fixture timer",
  connect: { test: async () => ({ state: "connected" }) },
  start: async ({ jobs: list, run }) => {
    jobs = list.map(j => j.name);
    runner = run;
    return { running: jobs };
  },
  stop: async () => {
    jobs = [];
    runner = null;
    return { stopped: true };
  },
  tick: async name => (runner && jobs.includes(name) ? runner(name) : { ok: false, note: "not running" })
};
export default connector;
