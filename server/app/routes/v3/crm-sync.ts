/* The CRM copy: start, stop, follow and resume the import of CRM into Moonshine's own tables (server/app/crm-copy/).

     GET  /api/v3/crm-sync        { mode, available, copy, run, last, history, counts }
            copy   how the copy stands, for a screen to draw: { state: "none" | "copying" | "whole" | "partial" | "stopped" | "waiting"
                   | "refused" | "group-gone", people, at, lines?, why?, missing?, group?, whole?, late?, hold?, empty? } (src/contracts/setup.ts, CopyState). A run that ended "done" with a page not read is "partial", not "whole"
            run    the running run, or null: { id, kind, state, startedAt, endedAt, heartbeatAt, progress }
            last   the last run that ended (done, failed or stopped), same fields, or null
            history the last ten copies that ended, the newest first: { at, state, missing?, objects: { people, clients, requests:
                   { read, gone, failed, cut? } } }, figures only (CopyEnded)
            counts the lines of the copy not marked removed: { company, contact, opportunity, candidate, resource, positioning, action }
     POST /api/v3/crm-sync/start  body { kind: "first" | "manual" }  -> { started: true, id } or { started: false, reason }
            first: an administrator read that the sample leaves with this copy (from anyone else it is a manual one)
            reason "already-running" while a run runs, "not-connected" while the CRM waits for its key (nothing is written then).
            When the last run was stopped, or a restart left it behind, start resumes THAT run at its cursor (same id).
     POST /api/v3/crm-sync/stop   -> { stopped: true } (the run ends its current step and takes the state "stopped"), or
            { stopped: false, reason: "not-running" }. The night's copy is the agency's: only an administrator stops it (403)
     GET  /api/v3/crm-sync/held   -> { people, clients, names, token }: who a much shorter list left on hold (crm-copy/hold.ts), the
            names three at most. An administrator's, like the next one: 403 otherwise
     POST /api/v3/crm-sync/held/remove  body { token } -> { removed: { people, clients } }; 409 with the answer of GET held when the
            token stands for others than those on hold now, and nobody is removed
     POST /api/v3/crm-sync/tick   body { nightly?: true } -> { resumed: <run id>|null, started: <run id>|null }
            the scheduler's call: it resumes a run whose heartbeat is older than 60 s, and a paused one whose time came; with
            { nightly: true } the copy of the night starts when it is due: a connector's from 05:00 of the agency's time, once a day; the
            built-in one when none started in the last 20 hours. While the CRM waits for its key it does neither, and writes nothing. Guarded like routes/_tick-guard.ts (the app token + the tick secret; else the router's 404).

   Every route but tick needs a signed-in person or the app's own token (401 otherwise, like routes/v3/crm.ts).
   The engine is chosen in crm-copy/engine.ts. Mode "real": the built-in copy. Mode "connector": the copy through the contract of the
   CRM connector the settings name; the answer of GET adds connector: its name, and progress.objects is
   { people, clients, needs: { read, written, failed } }.
   With neither (no connector loads) every route answers { available: false, reason: "no CRM is connected" } (the plain reason of the
   mode answer, routes/v3/crm.ts) and makes no call to CRM and no table.
   Nothing runs at boot: the tables are made, and the CRM calls made, only when a route above is used. The loop of a run lives in this
   process; a server restart leaves the run "running" with an old heartbeat, and start or tick resumes it where its cursor says.
   Log lines: the object, counts and a code (crm-copy/log.ts). Never a name, a mail, a phone or a text of CRM. */

import type { Ctx } from "../../router.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { isObject } from "../../crm-copy/common.ts";
import { BUILT_IN, copyForMember } from "../../crm-copy/copy-state.ts";
import { engineFor, source, statusOf } from "../../crm-copy/engine.ts";
import { heldNames, removeHeld } from "../../crm-copy/hold.ts";
import { ensureCrmCopy } from "../../crm-copy/schema.ts";
import { lastCopies } from "../../crm-copy/whole-copy.ts";
import { tickAllowed } from "../_tick-guard.ts";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.ts";
import { adminOf, writer } from "./connections.ts";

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

/** The body of a removal: the token of the question that was read. */
export const removeHeldBodySchema = z.preprocess(
  objectOf,
  z.strictObject({ token: z.string().length(32) }, { error: "send { token }, and nothing else" })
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

type Status = Awaited<ReturnType<typeof statusOf>>;
/** A member reads how the copy stands, without the name of the group the agency chose. */
function statusForMember(status: Status) {
  const unnamed = (run: Status["run"]) =>
    isObject(run?.progress) && run.progress.group ? { ...run, progress: { ...run.progress, group: undefined } } : run;
  return { ...status, copy: copyForMember(status.copy), run: unnamed(status.run), last: unnamed(status.last) };
}

export const routes = [
  {
    method: "GET",
    path: BASE,
    handler: async (ctx: Ctx) => {
      const { admin } = adminOf(await caller(ctx));
      const s = await source();
      if (s.stop) return s.stop;
      const status = await statusOf(ctx.db, s);
      return {
        mode: s.mode,
        available: true,
        ...(s.crm ? { connector: s.crm.name } : {}),
        ...(admin ? status : statusForMember(status)),
        history: await lastCopies(ctx.db, s.crm?.name ?? BUILT_IN)
      };
    }
  },
  {
    method: "POST",
    path: `${BASE}/start`,
    handler: async (ctx: Ctx) => {
      const c = await caller(ctx);
      const s = await source();
      if (s.stop) return s.stop;
      const body = await bodyOf(ctx, syncStartBodySchema);
      if (await s.crm?.refused?.()) return { started: false, reason: "not-connected" };
      /* "first" says that who started it read what leaves, and an administrator's window alone says it: the sample is deleted after it
         (crm-copy/engine.ts), so anyone else starts a copy like any other */
      const kind = s.crm && body.kind === "first" && !adminOf(c).admin ? "manual" : body.kind;
      /* a copy through the connector names who started it by the session's e-mail */
      return engineFor(ctx.db, s).start({
        kind,
        by: (s.crm ? (c.email ?? c.userId) : (c.userId ?? c.email)) ?? "app"
      });
    }
  },
  {
    method: "POST",
    path: `${BASE}/stop`,
    handler: async (ctx: Ctx) => {
      const c = await caller(ctx);
      const s = await source();
      if (s.stop) return s.stop;
      const { run } = await statusOf(ctx.db, s);
      /* one the schedule started may be of the kind "first" (crm-copy/contract-copy.ts, start) */
      const ofTheNight = run?.kind === "nightly" || (isObject(run?.progress) && run.progress.scheduled === true);
      if (ofTheNight && c.via === "session" && !adminOf(c).admin)
        ctx.fail("forbidden", "only an administrator can stop the copy of the night");
      return engineFor(ctx.db, s).stop();
    }
  },
  {
    method: "GET",
    path: `${BASE}/held`,
    handler: async (ctx: Ctx) => {
      await writer(ctx);
      const s = await source();
      if (s.stop) return s.stop;
      await ensureCrmCopy(ctx.db);
      return heldNames(ctx.db, s.crm?.name ?? BUILT_IN);
    }
  },
  {
    method: "POST",
    path: `${BASE}/held/remove`,
    handler: async (ctx: Ctx) => {
      const who = await writer(ctx);
      const s = await source();
      if (s.stop) return s.stop;
      const { token } = await bodyOf(ctx, removeHeldBodySchema);
      await ensureCrmCopy(ctx.db);
      const done = await removeHeld(ctx.db, s.crm?.name ?? BUILT_IN, token);
      if ("now" in done) {
        ctx.json(409, done.now);
        return null;
      }
      const { people, clients } = done.removed;
      console.log(
        `[crm-copy] req=${ctx.requestId} user=${who} removed who was on hold: people=${people} clients=${clients}`
      );
      return done;
    }
  },
  {
    method: "POST",
    path: `${BASE}/tick`,
    handler: async (ctx: Ctx) => {
      if (!tickAllowed(ctx.req)) ctx.fail("not-found", `no route for ${ctx.req.method} ${ctx.url.pathname}`);
      const s = await source();
      if (s.stop) return s.stop;
      const { nightly } = await bodyOf(ctx, syncTickBodySchema);
      if (await s.crm?.refused?.()) return { resumed: null, started: null };
      return engineFor(ctx.db, s).tick({ nightly });
    }
  }
];
