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
   The engine: with CRM_MODE "real" and a CRM call wired in this server, the built-in copy (crm-copy/run.mjs, mode "real"); else the
   copy through the contract of the CRM connector the settings name (crm-copy/contract-copy.mjs, mode "connector", the answer of GET
   adds connector: its name; progress.objects = { people, clients, needs: { read, written, failed } }).
   With neither (no connector loads) every route answers { available: false, reason: "no CRM is connected" } (the plain reason of the
   mode answer, routes/v3/crm.mjs) and makes no call to CRM and no table.
   Nothing runs at boot: the tables are made, and the CRM calls made, only when a route above is used. The loop of a run lives in this
   process; a server restart leaves the run "running" with an old heartbeat, and tick resumes it where its cursor says.
   Log lines: the object, counts and a code (crm-copy/log.mjs). Never a name, a mail, a phone or a text of CRM. */

/** @import { Ctx } from "../../router.mjs" */
/** The CRM connector the copy reads, with its name. @typedef {{ name: string, connector: () => Promise<CrmConnector> }} CrmSource */
/** @import { CrmConnector } from "../../../connectors/contracts/crm.mjs" */
/** The engine's clock, as a test gives it. @typedef {{ now: () => number, sleep: (ms: number) => Promise<unknown> }} Clock */
import { resolveCaller } from "../../identity/caller.mjs";
import { crmMode, wiredCrmExecute } from "../../../../src/contracts/crm-connector.mjs";
import { createSyncEngine } from "../../crm-copy/run.mjs";
import { createContractCopy } from "../../crm-copy/contract-copy.mjs";
import { ensureCrmCopy } from "../../crm-copy/schema.mjs";
import { currentConnectors } from "../../../connectors/registry.mjs";
import { loadSettings } from "../../../settings/load.mjs";
import { tickAllowed } from "../campaigns/_tick-guard.mjs";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.mjs";

/** The body of a copy started by hand: the first copy, or a manual one. */
export const syncStartBodySchema = z.preprocess(
  objectOf,
  z.object({ kind: z.enum(["first", "manual"], { error: 'kind is "first" or "manual"' }) })
);
/** The body of the scheduler's tick: nightly: true runs the night's copy. */
export const syncTickBodySchema = z.preprocess(
  objectOf,
  z.object({
    nightly: z
      .unknown()
      .optional()
      .transform(n => n === true)
  })
);

const BASE = "/api/v3/crm-sync";
export const REASONS = Object.freeze({
  noCrm: "no CRM is connected"
});
const engines = new WeakMap(); /* database -> { execute, engine } */
/** The clock of the import engines: null in the server (the real clock); a test gives a virtualClock so the pace waits no real time. */
/** @type {Clock | null} */
let syncClock = null;
export const setSyncClockForTests = (/** @type {Clock | null} */ clock) => {
  syncClock = clock;
};

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  const person = c.via === "session" && Boolean(c.userId);
  if (!person && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the CRM copy");
  if (person && c.inGroup === false)
    ctx.fail("forbidden", "this person is outside the group of the app"); /* the app's own token has no group */
  return c;
}

/** The CRM connector the settings name, as the registry loaded it (a key typed on Connections reaches it there): { name, connector }. */
const fromSettings = async () => {
  const c = (await currentConnectors(loadSettings())).crm;
  return { name: c.name, connector: () => currentConnectors(loadSettings()).then(m => m.crm.connector) };
};
/** @type {() => Promise<CrmSource | null>} */
let settingsCrm = fromSettings;
/** Tests: the CRM connector of the copy (a function answering { name, connector } or null); no argument puts back the settings'. */
export const wireCrmSyncConnector = (/** @type {(() => Promise<CrmSource | null>) | null | undefined} */ fn) => {
  settingsCrm = typeof fn === "function" ? fn : fromSettings;
};

/** The engine to use: the older built-in wiring when CRM_MODE is "real" and a CRM call is wired ({ mode: "real", execute }); else the
    CRM connector the settings name, read through the contract ({ mode: "connector", crm }); else { stop: the not-available answer }. */
async function source() {
  const mode = crmMode();
  const execute = mode === "real" ? wiredCrmExecute() : null;
  if (execute) return { mode, execute };
  let crm = null;
  try {
    crm = await settingsCrm();
  } catch (e) {
    console.log(`[crm-copy] run: not-wired`);
  }
  if (crm && crm.name) return { mode: "connector", crm };
  return { stop: { available: false, reason: REASONS.noCrm } };
}

/** The engine of this server's database (one a process; made again only if the wired CRM call or the connector's name changed). */
function engineFor(
  /** @type {Ctx} */ ctx,
  /** @type {{ execute: NonNullable<Parameters<typeof createSyncEngine>[0]["execute"]>, crm?: undefined } | { execute?: undefined, crm: CrmSource }} */ s
) {
  const held = engines.get(ctx.db),
    with_ = s.execute ?? `connector:${s.crm.name}`;
  if (held && held.with === with_) return held.engine;
  const engine = s.execute
    ? createSyncEngine({
        db: ctx.db,
        execute: s.execute,
        env: process.env,
        ...(syncClock ? { now: syncClock.now, sleep: syncClock.sleep } : {})
      })
    : createContractCopy({ db: ctx.db, name: s.crm.name, connector: s.crm.connector });
  engines.set(ctx.db, { with: with_, engine });
  return engine;
}

export const routes = [
  {
    method: "GET",
    path: BASE,
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const s = await source();
      if (s.stop) return s.stop;
      await ensureCrmCopy(
        ctx.db
      ); /* housekeeping on a GET: create-if-not-exists of the copy's tables; no row, no sync, no call */
      const { run, last, counts } = await engineFor(ctx, s).status();
      return { mode: s.mode, available: true, ...(s.crm ? { connector: s.crm.name } : {}), run, last, counts };
    }
  },
  {
    method: "POST",
    path: `${BASE}/start`,
    handler: async (/** @type {Ctx} */ ctx) => {
      const c = await caller(ctx);
      const s = await source();
      if (s.stop) return s.stop;
      const body = await bodyOf(ctx, syncStartBodySchema);
      /* a copy through the connector names who started it by the session's e-mail */
      return engineFor(ctx, s).start({
        kind: body.kind,
        by: (s.crm ? (c.email ?? c.userId) : (c.userId ?? c.email)) ?? "app"
      });
    }
  },
  {
    method: "POST",
    path: `${BASE}/stop`,
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const s = await source();
      if (s.stop) return s.stop;
      return engineFor(ctx, s).stop();
    }
  },
  {
    method: "POST",
    path: `${BASE}/tick`,
    handler: async (/** @type {Ctx} */ ctx) => {
      if (!tickAllowed(ctx.req)) ctx.fail("not-found", `no route for ${ctx.req.method} ${ctx.url.pathname}`);
      const s = await source();
      if (s.stop) return s.stop;
      const { nightly } = await bodyOf(ctx, syncTickBodySchema);
      return engineFor(ctx, s).tick({ nightly });
    }
  }
];
