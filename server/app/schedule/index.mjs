/* The job registry: the six jobs both the timer and the outside caller run.

     crm-copy   the CRM copy's tick (crm-copy.mjs)
     searches   the scheduled searches of x.searches start their runs (searches.mjs)
     sequences  the due steps of x.sequences go through the messaging connector, or wait with a reason (sequences.mjs)
     connections-hourly-check   each connected own account of x.connections is tested; a failed one is written down (connections-check.mjs)
     messaging-events   what happened at the messaging service since the last tick: replies to the Inbox, accounts' states
                (messaging-events.mjs); nothing to do with a messaging connector that has no events
     opt-outs   each person said no here reaches the team's own do-not-contact list at the messaging service (opt-outs.mjs);
                nothing to do with a messaging connector that keeps no such list

   createRunner({ db, connectors, settings, now?, crm? }) -> run(name) -> Promise<{ ok, note? }>, the job function of
     docs/CONTRACT.md "Job function". It never throws: a failure is { ok: false, note }.
   startSchedule(deps) starts the scheduled-jobs connector of the settings with the six jobs, each every
     settings.timer.every_minutes (connections-hourly-check every 60 minutes), on the server's clock (test-hooks now: the real time unless a test clock is set), and under
     the test opening (MOONSHINE_TEST_HOOKS=1) registers each job so a test can run it at once; stopSchedule() stops it. The outside caller's address is
     routes/schedule/jobs.mjs (POST /api/schedule/<job>). */

import { runCrmCopy } from "./crm-copy.mjs";
import { runSearches } from "./searches.mjs";
import { runSequences } from "./sequences.mjs";
import { runConnectionsCheck } from "./connections-check.mjs";
import { runMessagingEvents } from "./messaging-events.mjs";
import { runOptOuts } from "./opt-outs.mjs";
import { hooksOn, registerJob, now as hooksNow } from "../test-hooks/hooks.mjs";
import { loadConnector } from "../../connectors/registry.mjs";

export const JOB_NAMES = Object.freeze([
  "crm-copy",
  "searches",
  "sequences",
  "connections-hourly-check",
  "messaging-events",
  "opt-outs"
]);
/* a job that runs at its own period, in minutes; the others run every timer period */
/** @type {Readonly<{ [job: string]: number | undefined }>} */
export const JOB_MINUTES = Object.freeze({ "connections-hourly-check": 60 });
const LOG = "[app:schedule]";

/** @import { LoadedMap } from "../../connectors/registry.mjs" */
/** The connectors the jobs use: a part of the loaded ones. @typedef {Partial<Pick<LoadedMap, "people-search" | "messaging" | "scheduled-jobs">>} JobConnectors */
/** @import { Settings } from "../../settings/schema.mjs" */
/** @import { PeopleSearchConnector } from "../../connectors/contracts/people-search.mjs" */
/** @import { MessagingConnector } from "../../connectors/contracts/messaging.mjs" */
/** @import { ScheduledJobsConnector } from "../../connectors/contracts/scheduled-jobs.mjs" */
/**
 * @overload
 * @param {JobConnectors | null | undefined} connectors
 * @param {"people-search"} kind
 * @returns {PeopleSearchConnector}
 */
/**
 * @overload
 * @param {JobConnectors | null | undefined} connectors
 * @param {"messaging"} kind
 * @returns {MessagingConnector}
 */
/**
 * @overload
 * @param {JobConnectors | null | undefined} connectors
 * @param {"scheduled-jobs"} kind
 * @returns {ScheduledJobsConnector}
 */
/**
 * @param {JobConnectors | null | undefined} connectors
 * @param {"people-search" | "messaging" | "scheduled-jobs"} kind
 */
function connectorOf(connectors, kind) {
  const c = connectors?.[kind]?.connector;
  if (!c) throw new Error(`no ${kind} connector is loaded`);
  return c;
}

/** @param {{ db: import("../db/database.mjs").Database, connectors?: JobConnectors | null, settings?: Settings | null, now?: () => Date, crm?: Parameters<typeof runCrmCopy>[0]["crm"], log?: (line: string) => void }} deps */
export function createRunner({ db, connectors, settings, now = () => new Date(), crm, log = l => console.log(l) }) {
  const periodMinutes = settings?.timer?.every_minutes ?? 5;
  /** @type {{ [name: string]: () => Promise<{ ok: boolean, note?: string }> }} */
  const JOBS = {
    "crm-copy": () => runCrmCopy({ db, crm }),
    searches: () =>
      runSearches({ db, peopleSearch: connectorOf(connectors, "people-search"), now: now(), periodMinutes }),
    sequences: () =>
      runSequences({
        db,
        messaging: connectorOf(connectors, "messaging"),
        now: now(),
        clock: now,
        name: connectors?.messaging?.name ?? null,
        hours: settings?.sending_hours,
        load: (/** @type {string} */ name) => loadConnector("messaging", name, { settings, db })
      }),
    "connections-hourly-check": () => runConnectionsCheck({ db, connectors, now: now() }),
    "messaging-events": () =>
      runMessagingEvents({
        db,
        messaging: connectorOf(connectors, "messaging"),
        now: now(),
        hours: settings?.sending_hours
      }),
    "opt-outs": () => runOptOuts({ db, messaging: connectorOf(connectors, "messaging"), crm, now: now() })
  };
  /** @param {string} name */
  return async function run(name) {
    if (!Object.hasOwn(JOBS, name)) return { ok: false, note: `no job named ${name}` };
    try {
      const out = await JOBS[name]();
      log(`${LOG} ${name} ok=${out.ok}`);
      return out.note ? { ok: out.ok, note: out.note } : { ok: out.ok };
    } catch (e) {
      log(`${LOG} ${name} failed`);
      return { ok: false, note: String(e instanceof Error ? e.message : e).split("\n")[0] };
    }
  };
}

/** @type {{ stop: (input: {}) => Promise<unknown> } | null} */
let started = null;
/** @param {Parameters<typeof createRunner>[0]} deps */
export async function startSchedule(deps) {
  await stopSchedule();
  const timer = connectorOf(deps.connectors, "scheduled-jobs");
  const everyMinutes = deps.settings?.timer?.every_minutes ?? 5;
  const run = createRunner({ now: hooksNow, ...deps });
  /* under the test opening a test can run each job at once (test-hooks runJob), the same run the timer calls */
  if (hooksOn()) for (const name of JOB_NAMES) registerJob(name, () => run(name));
  const out = await timer.start({
    jobs: JOB_NAMES.map(name => ({ name, everyMinutes: JOB_MINUTES[name] ?? everyMinutes })),
    run
  });
  started = timer;
  return out;
}

export async function stopSchedule() {
  if (!started) return;
  const t = started;
  started = null;
  await t.stop({});
}
