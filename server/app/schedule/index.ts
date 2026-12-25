/* The job registry: the six jobs both the timer and the outside caller run.

     crm-copy   copies the CRM once a day from 05:00 of the agency's time, and goes on with a copy that a restart or an outage left at
                its place (crm-copy.ts)
     searches   the scheduled searches of x.searches start their runs (searches.ts)
     sequences  the due steps of x.sequences go through the messaging connector, or wait with a reason (sequences.ts)
     connections-hourly-check   each connected own account of x.connections is tested; a failed one is written down (connections-check.ts)
     messaging-events   what happened at the messaging service since the last tick: replies to the Inbox, accounts' states
                (messaging-events.ts); nothing to do with a messaging connector that has no events
     opt-outs   each person said no here reaches the team's own do-not-contact list at the messaging service (opt-outs.ts);
                nothing to do with a messaging connector that keeps no such list

   createRunner({ db, connectors, settings, now?, crm? }) -> run(name) -> Promise<{ ok, note? }>, the job function of
     docs/CONTRACT.md "Job function". It never throws: a failure is { ok: false, note }. While the people search or the messaging
     service is not connected (refused() of server/connectors/gate.ts), the jobs that use it change nothing: { ok: true, note }.
   startSchedule(deps) starts the scheduled-jobs connector of the settings with the six jobs, each every
     settings.timer.every_minutes (connections-hourly-check every 60 minutes), on the server's clock (test-hooks now: the real time unless a test clock is set), and under
     the test opening (MOONSHINE_TEST_HOOKS=1) registers each job so a test can run it at once; stopSchedule() stops it. The outside caller's address is
     routes/schedule/jobs.ts (POST /api/schedule/<job>). */

import { runCrmCopy } from "./crm-copy.ts";
import { copyJobRan, jobsStarted } from "./daily.ts";
import { runSearches } from "./searches.ts";
import { pauseLeft, runSequences } from "./sequences.ts";
import { runConnectionsCheck } from "./connections-check.ts";
import { runMessagingEvents } from "./messaging-events.ts";
import { runOptOuts } from "./opt-outs.ts";
import { hooksOn, registerJob, now as hooksNow } from "../test-hooks/hooks.ts";
import { loadConnector } from "../../connectors/registry.ts";
import { mayRunAlone, readDoc } from "../usecases/connections/connector-keys.ts";

export const JOB_NAMES = Object.freeze([
  "crm-copy",
  "searches",
  "sequences",
  "connections-hourly-check",
  "messaging-events",
  "opt-outs"
]);
/* a job that runs at its own period, in minutes; the others run every timer period */
export const JOB_MINUTES: Readonly<{ [job: string]: number | undefined }> = Object.freeze({
  "connections-hourly-check": 60
});
const LOG = "[app:schedule]";

import type { LoadedMap } from "../../connectors/registry.ts";
/** The connectors the jobs use: a part of the loaded ones. */
export type JobConnectors = Partial<Pick<LoadedMap, "people-search" | "messaging" | "scheduled-jobs">>;
import type { Settings } from "../../settings/schema.ts";
import type { PeopleSearchConnector } from "../../connectors/contracts/people-search.ts";
import type { MessagingConnector } from "../../connectors/contracts/messaging.ts";
import type { ScheduledJobsConnector } from "../../connectors/contracts/scheduled-jobs.ts";
function connectorOf(connectors: JobConnectors | null | undefined, kind: "people-search"): PeopleSearchConnector;
function connectorOf(connectors: JobConnectors | null | undefined, kind: "messaging"): MessagingConnector;
function connectorOf(connectors: JobConnectors | null | undefined, kind: "scheduled-jobs"): ScheduledJobsConnector;
function connectorOf(
  connectors: JobConnectors | null | undefined,
  kind: "people-search" | "messaging" | "scheduled-jobs"
) {
  const c = connectors?.[kind]?.connector;
  if (!c) throw new Error(`no ${kind} connector is loaded`);
  return c;
}

export function createRunner({
  db,
  connectors,
  settings,
  now = () => new Date(),
  crm,
  log = l => console.log(l)
}: {
  db: import("../db/database.ts").Database;
  connectors?: JobConnectors | null;
  settings?: Settings | null;
  now?: () => Date;
  crm?: Parameters<typeof runCrmCopy>[0]["crm"];
  log?: (line: string) => void;
}) {
  const periodMinutes = settings?.timer?.every_minutes ?? 5;
  /* asked before a job plans: a send refused in the middle of it would stand as failed on a person's record, never tried again */
  const idle = async (kind: "people-search" | "messaging", note: string) =>
    (await connectors?.[kind]?.refused?.()) ? { ok: true, note } : null;
  const unsent = () => idle("messaging", "messaging is not connected: nothing sent");
  const JOBS: { [name: string]: () => Promise<{ ok: boolean; note?: string }> } = {
    "crm-copy": () => {
      copyJobRan(now());
      return runCrmCopy({ db, crm, now: now() });
    },
    searches: async () => {
      const no = await idle("people-search", "no people search is connected: nothing searched");
      if (no) return no;
      const peopleSearch = connectorOf(connectors, "people-search"),
        name = connectors?.["people-search"]?.name ?? "";
      if (!mayRunAlone(name, (await readDoc(db))[`people-search/${name}`]))
        return { ok: true, note: "searches wait: an administrator connects the people search on Connections first" };
      return runSearches({ db, peopleSearch, now: now(), periodMinutes });
    },
    sequences: async () => {
      const name = connectors?.messaging?.name ?? null,
        load = (left: string) => loadConnector("messaging", left, { settings, db });
      const no = await unsent();
      if (no) {
        /* nothing goes from here, but a service left on Connections runs its campaigns by itself until it is told to pause */
        await pauseLeft(db, now(), name, load);
        return no;
      }
      return runSequences({
        db,
        messaging: connectorOf(connectors, "messaging"),
        now: now(),
        clock: now,
        name,
        hours: settings?.sending_hours,
        load
      });
    },
    "connections-hourly-check": () => runConnectionsCheck({ db, connectors, now: now() }),
    "messaging-events": async () =>
      (await unsent()) ??
      runMessagingEvents({
        db,
        messaging: connectorOf(connectors, "messaging"),
        now: now(),
        hours: settings?.sending_hours
      }),
    "opt-outs": async () =>
      (await unsent()) ?? runOptOuts({ db, messaging: connectorOf(connectors, "messaging"), crm, now: now() })
  };
  /* the reason in one line, as the timer keeps it with the job (its note names no person) */
  const said = (name: string, outcome: string, note?: string) =>
    log(`${LOG} ${name} ${outcome}${note ? `: ${note}` : ""}`);
  return async function run(name: string) {
    if (!Object.hasOwn(JOBS, name)) return { ok: false, note: `no job named ${name}` };
    try {
      const out = await JOBS[name]();
      said(name, `ok=${out.ok}`, out.ok ? undefined : out.note);
      return out.note ? { ok: out.ok, note: out.note } : { ok: out.ok };
    } catch (e) {
      const note = String(e instanceof Error ? e.message : e).split("\n")[0];
      said(name, "failed", note);
      return { ok: false, note };
    }
  };
}

let started: { stop: (input: Record<string, never>) => Promise<unknown> } | null = null;
export async function startSchedule(deps: Parameters<typeof createRunner>[0]) {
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
  jobsStarted(deps.connectors?.["scheduled-jobs"]?.name ?? null);
  return out;
}

export async function stopSchedule() {
  if (!started) return;
  const t = started;
  started = null;
  jobsStarted(null);
  await t.stop({});
}
