/* The CRM copy: start, stop, follow and resume the import of CRM into Moonshine's own tables (server/app/crm-copy/).

     GET  /api/v3/crm-sync        { mode, available, run, last, counts }
            run    the running run, or null: { id, kind, state, startedAt, endedAt, heartbeatAt, progress }
            last   the last run that ended (done, failed or stopped), same fields, or null
            counts the lines of the copy not marked removed: { company, contact, opportunity, candidate, resource, positioning, action }
     POST /api/v3/crm-sync/start  body { kind: "first" | "manual" }  -> { started: true, id } or { started: false, reason }
            reason "already-running" while a run runs. When the last run was stopped, start resumes THAT run at its cursor (same id).
     POST /api/v3/crm-sync/stop   -> { stopped: true } (the run ends its current step and takes the state "stopped"), or
            { stopped: false, reason: "not-running" }
     POST /api/v3/crm-sync/tick   body { nightly?: true } -> { resumed: <run id>|null, started: <run id>|null }
            the scheduler's call: it resumes a run whose heartbeat is older than 60 s; with { nightly: true } it starts a nightly run when no run
            started in the last 20 hours. Guarded like routes/campaigns/_tick-guard.mjs (the app token + the tick secret; else the router's 404).

   Every route but tick needs a signed-in person or the app's own token (401 otherwise, like routes/v3/crm.mjs).
   With no live CRM (CRM_MODE not "real", or no CRM call wired in this server) every route answers { available: false, reason:
   "no CRM is connected" } (the plain reason of the mode answer, routes/v3/crm.mjs) and makes no call to CRM and no table.
   Nothing runs at boot: the tables are made, and the CRM calls made, only when a route above is used. The loop of a run lives in this
   process; a server restart leaves the run "running" with an old heartbeat, and tick resumes it where its cursor says.
   Log lines: the object, counts and a code (crm-copy/log.mjs). Never a name, a mail, a phone or a text of CRM. */

import { resolveCaller } from "../../identity/caller.mjs";
import { crmMode, wiredCrmExecute } from "../../../../src/contracts/crm-connector.mjs";
import { createSyncEngine } from "../../crm-copy/run.mjs";
import { ensureCrmCopy } from "../../crm-copy/schema.mjs";
import { tickAllowed } from "../campaigns/_tick-guard.mjs";

const BASE = "/api/v3/crm-sync";
export const REASONS = Object.freeze({
  noCrm: "no CRM is connected",
});
const engines = new WeakMap(); /* database -> { execute, engine } */
/** The clock of the import engines: null in the server (the real clock); a test gives a virtualClock so the pace waits no real time. */
let syncClock = null;
export const setSyncClockForTests = (clock) => { syncClock = clock; };

async function caller(ctx) {
  const c = await resolveCaller(ctx);
  const person = c.via === "session" && Boolean(c.userId);
  if (!person && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the CRM copy");
  if (person && c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app"); /* the app's own token has no group */
  return c;
}

/** { mode, execute } when CRM is real and wired, else { stop: the not-available answer }. */
function source() {
  const mode = crmMode();
  if (mode !== "real") return { stop: { available: false, reason: REASONS.noCrm } };
  const execute = wiredCrmExecute();
  if (!execute) return { stop: { available: false, reason: REASONS.noCrm } };
  return { mode, execute };
}

/** The engine of this server's database (one a process; made again only if the wired CRM call changed). */
function engineFor(ctx, execute) {
  const held = engines.get(ctx.db);
  if (held && held.execute === execute) return held.engine;
  const engine = createSyncEngine({ db: ctx.db, execute, env: process.env, ...(syncClock ? { now: syncClock.now, sleep: syncClock.sleep } : {}) });
  engines.set(ctx.db, { execute, engine });
  return engine;
}

export const routes = [
  {
    method: "GET",
    path: BASE,
    handler: async (ctx) => {
      await caller(ctx);
      const s = source();
      if (s.stop) return s.stop;
      await ensureCrmCopy(ctx.db); /* housekeeping on a GET: create-if-not-exists of the copy's tables; no row, no sync, no call */
      const { run, last, counts } = await engineFor(ctx, s.execute).status();
      return { mode: s.mode, available: true, run, last, counts };
    },
  },
  {
    method: "POST",
    path: `${BASE}/start`,
    handler: async (ctx) => {
      const c = await caller(ctx);
      const s = source();
      if (s.stop) return s.stop;
      const body = await ctx.readJson();
      if (!body || typeof body !== "object" || !["first", "manual"].includes(body.kind)) ctx.fail("invalid", 'kind is "first" or "manual"', "kind");
      return engineFor(ctx, s.execute).start({ kind: body.kind, by: c.userId ?? c.email ?? "app" });
    },
  },
  {
    method: "POST",
    path: `${BASE}/stop`,
    handler: async (ctx) => {
      await caller(ctx);
      const s = source();
      if (s.stop) return s.stop;
      return engineFor(ctx, s.execute).stop();
    },
  },
  {
    method: "POST",
    path: `${BASE}/tick`,
    handler: async (ctx) => {
      if (!tickAllowed(ctx.req)) ctx.fail("not-found", `no route for ${ctx.req.method} ${ctx.url.pathname}`);
      const s = source();
      if (s.stop) return s.stop;
      const body = await ctx.readJson();
      return engineFor(ctx, s.execute).tick({ nightly: Boolean(body && body.nightly === true) });
    },
  },
];
