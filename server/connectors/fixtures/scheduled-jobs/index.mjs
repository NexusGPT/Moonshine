/* The fixture scheduled-jobs connector (invented test connector): a timer that keeps the jobs it was given and
   runs a job only when a test calls tick(name). It never runs anything by itself. */

let jobs = [],
  runner = null;
export default {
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
