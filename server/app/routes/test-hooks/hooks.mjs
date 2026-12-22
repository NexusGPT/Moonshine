/* The routes of the server's test opening (server/app/test-hooks/hooks.mjs). Declared only when the opening is on
   (MOONSHINE_TEST_HOOKS=1 and not production); otherwise this file declares no route and every path below answers
   404 not-found, as any unknown address. When on, each answers only a request whose socket comes from this machine
   (403 forbidden otherwise; a header never opens, and a forwarding header x-forwarded-for, forwarded or x-real-ip closes).
     GET  /api/test-hooks                    { clock: true, journal: true, now, jobs, seq }
     POST /api/test-hooks/clock              { now: iso | null } -> { now }
     POST /api/test-hooks/jobs/:name/run     -> the job's { ok, note? }; 404 naming the jobs there are
     GET  /api/test-hooks/journal?kind=&since=&outside=1   -> { seq, calls: [{ seq, kind, name, fn, outside, args, at }] }
                                             (outside=1: only the calls that reach an outside service) */

/** @import { Ctx } from "../../router.mjs" */
import {
  hooksOn,
  mayAnswer,
  now,
  setNow,
  jobNames,
  runJob,
  NoSuchJob,
  journalSeq,
  journalCalls
} from "../../test-hooks/hooks.mjs";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.mjs";

/** The body of the clock: now, a time Date.parse reads, or null (or none) to go back to the real time. */
export const clockBodySchema = z.preprocess(
  objectOf,
  z.object({
    now: z
      .unknown()
      .optional()
      .refine(v => v == null || !Number.isNaN(Date.parse(String(v))), {
        error: iss => `the test clock: ${iss.input} is not a time`
      })
  })
);

const local = (/** @type {(ctx: Ctx) => unknown} */ handler) => async (/** @type {Ctx} */ ctx) => {
  if (!mayAnswer(ctx.req))
    return ctx.fail("forbidden", "the test opening answers only this machine, never a forwarded request");
  return handler(ctx);
};

export const routes = hooksOn()
  ? [
      {
        method: "GET",
        path: "/api/test-hooks",
        handler: local(async () => ({
          clock: true,
          journal: true,
          now: now().toISOString(),
          jobs: jobNames(),
          seq: journalSeq()
        }))
      },
      {
        method: "POST",
        path: "/api/test-hooks/clock",
        handler: local(async (/** @type {Ctx} */ ctx) => {
          const body = await bodyOf(ctx, clockBodySchema);
          return { now: setNow(body.now == null ? null : String(body.now)).toISOString() };
        })
      },
      {
        method: "POST",
        path: "/api/test-hooks/jobs/:name/run",
        handler: local(async (/** @type {Ctx} */ ctx) => {
          try {
            return await runJob(ctx.params.name);
          } catch (e) {
            if (e instanceof NoSuchJob) return ctx.fail("not-found", e.message, "name");
            throw e;
          }
        })
      },
      {
        method: "GET",
        path: "/api/test-hooks/journal",
        handler: local(async (/** @type {Ctx} */ ctx) => ({
          seq: journalSeq(),
          calls: journalCalls({
            kind: ctx.query.get("kind"),
            since: Number(ctx.query.get("since") ?? 0),
            outsideOnly: ctx.query.get("outside") === "1"
          })
        }))
      }
    ]
  : [];
