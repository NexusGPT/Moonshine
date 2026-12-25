/* The CRM copy: start, stop, follow and resume the import of CRM into Moonshine's own tables (server/app/crm-copy/).

     GET  /api/v3/crm-sync        { mode, available, copy, run, last, counts }
            copy   how the copy stands, for a screen to draw: { state: "none" | "copying" | "whole" | "partial" | "stopped" | "refused",
                   people, at } (crm-copy/copy-state.ts). A run that ended "done" with a page not read is "partial", not "whole"
            run    the running run, or null: { id, kind, state, startedAt, endedAt, heartbeatAt, progress }
            last   the last run that ended (done, failed or stopped), same fields, or null
            counts the lines of the copy not marked removed: { company, contact, opportunity, candidate, resource, positioning, action }
     POST /api/v3/crm-sync/start  body { kind: "first" | "manual" }  -> { started: true, id } or { started: false, reason }
            reason "already-running" while a run runs, "not-connected" while the CRM waits for its key (nothing is written then).
            When the last run was stopped, or a restart left it behind, start resumes THAT run at its cursor (same id).
     POST /api/v3/crm-sync/stop   -> { stopped: true } (the run ends its current step and takes the state "stopped"), or
            { stopped: false, reason: "not-running" }
     POST /api/v3/crm-sync/tick   body { nightly?: true } -> { resumed: <run id>|null, started: <run id>|null }
            the scheduler's call: it resumes a run whose heartbeat is older than 60 s; with { nightly: true } it starts a nightly run when no run
            started in the last 20 hours. While the CRM waits for its key it does neither, and writes nothing. Guarded like routes/_tick-guard.ts (the app token + the tick secret; else the router's 404).

   Every route but tick needs a signed-in person or the app's own token (401 otherwise, like routes/v3/crm.ts).
   The engine: with CRM_MODE "real" and a CRM call wired in this server, the built-in copy (crm-copy/run.ts, mode "real"); else the
   copy through the contract of the CRM connector the settings name (crm-copy/contract-copy.ts, mode "connector", the answer of GET
   adds connector: its name; progress.objects = { people, clients, needs: { read, written, failed } }).
   With neither (no connector loads) every route answers { available: false, reason: "no CRM is connected" } (the plain reason of the
   mode answer, routes/v3/crm.ts) and makes no call to CRM and no table.
   Nothing runs at boot: the tables are made, and the CRM calls made, only when a route above is used. The loop of a run lives in this
   process; a server restart leaves the run "running" with an old heartbeat, and start or tick resumes it where its cursor says.
   Log lines: the object, counts and a code (crm-copy/log.ts). Never a name, a mail, a phone or a text of CRM. */

import type { Ctx } from "../../router.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { BUILT_IN, copyStateOf } from "../../crm-copy/copy-state.ts";
import { copySource, engineFor, type Wired } from "../../crm-copy/engine.ts";
import { ensureCrmCopy } from "../../crm-copy/schema.ts";
import { onceWhole } from "../../crm-copy/whole-copy.ts";
import { tickAllowed } from "../_tick-guard.ts";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.ts";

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
async function caller(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  const person = c.via === "session" && Boolean(c.userId);
  if (!person && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the CRM copy");
  if (person && c.inGroup === false)
    ctx.fail("forbidden", "this person is outside the group of the app"); /* the app's own token has no group */
  return c;
}

/** What the engine says of its runs, and how the copy stands. */
async function statusOf(ctx: Ctx, s: Wired) {
  await ensureCrmCopy(
    ctx.db
  ); /* housekeeping on a GET: create-if-not-exists of the copy's tables; no row, no sync, no call */
  const { run, last, counts } = await engineFor(ctx.db, s).status();
  return { copy: copyStateOf({ run, last }, s.crm?.name ?? BUILT_IN, new Date()), run, last, counts };
}
/** How the copy of the CRM in use stands now, and whether it was whole once, for a route that answers it among other things; null
    when no CRM can be copied. */
export async function copyNow(ctx: Ctx) {
  const s = await copySource();
  if (s.stop) return null;
  const { copy } = await statusOf(ctx, s);
  return { now: copy, onceWhole: copy.state === "whole" || (await onceWhole(ctx.db, s.crm?.name ?? BUILT_IN)) };
}

export const routes = [
  {
    method: "GET",
    path: BASE,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const s = await copySource();
      if (s.stop) return s.stop;
      return {
        mode: s.mode,
        available: true,
        ...(s.crm ? { connector: s.crm.name } : {}),
        ...(await statusOf(ctx, s))
      };
    }
  },
  {
    method: "POST",
    path: `${BASE}/start`,
    handler: async (ctx: Ctx) => {
      const c = await caller(ctx);
      const s = await copySource();
      if (s.stop) return s.stop;
      const body = await bodyOf(ctx, syncStartBodySchema);
      if (await s.crm?.refused?.()) return { started: false, reason: "not-connected" };
      /* a copy through the connector names who started it by the session's e-mail */
      return engineFor(ctx.db, s).start({
        kind: body.kind,
        by: (s.crm ? (c.email ?? c.userId) : (c.userId ?? c.email)) ?? "app"
      });
    }
  },
  {
    method: "POST",
    path: `${BASE}/stop`,
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const s = await copySource();
      if (s.stop) return s.stop;
      return engineFor(ctx.db, s).stop();
    }
  },
  {
    method: "POST",
    path: `${BASE}/tick`,
    handler: async (ctx: Ctx) => {
      if (!tickAllowed(ctx.req)) ctx.fail("not-found", `no route for ${ctx.req.method} ${ctx.url.pathname}`);
      const s = await copySource();
      if (s.stop) return s.stop;
      const { nightly } = await bodyOf(ctx, syncTickBodySchema);
      if (await s.crm?.refused?.()) return { resumed: null, started: null };
      return engineFor(ctx.db, s).tick({ nightly });
    }
  }
];
