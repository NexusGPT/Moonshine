/* The outside caller (kind "scheduled-jobs", name "caller"): this app keeps no timer of its own; a scheduler outside
   it starts each job with POST /api/schedule/<job> and the secret in the header x-schedule-secret. Every job route
   checks the secret: the seed's people-search tick had none. Contract: server/connectors/contracts/scheduled-jobs.mjs,
   guide docs/connectors/scheduled-jobs.md.

   create({ env }) answers the connector:
     start({ jobs, run })   keeps the jobs a call may start and the job function run(name) -> { running: [names] }
     stop()                 no job starts any more (a call answers 503) -> { stopped: true }
     connect.test({ key? }) { state: "connected" } when the secret (the key typed, else SCHEDULE_SECRET) has 16
                            characters or more, else { state: "failed", reason }
     useKey(key)            the secret typed on the Connections screen, handed over by the core; it wins over the
                            environment's (server/connectors/keys.mjs keyFor); kept in memory only
     handler(req, res)      answers every request under PATH_PREFIX:
       405 a method other than POST (Allow: POST): a GET changes nothing
       403 forbidden        an Origin header: a page in a browser never starts a job, only an outside scheduler
       401 unauthenticated  no secret set on the server, a secret under 16 characters, a missing or wrong header;
                            checked before the job's name, so a caller without the secret learns no job name
       503 unavailable      not started, or stopped
       404 not-found        no job of that name was started
       409 conflict         the same job still runs from an earlier call
       500 internal         run(name) threw (its message goes to the server's log, never to the caller)
       200 { job, ok, note? }  the answer of run(name)
   The secret check follows server/app/routes/campaigns/_tick-guard.mjs (tickAllowed): trimmed, an empty setting
   refuses, compared in constant time. The secret is never logged and never in an answer. */

import { timingSafeEqual, createHash } from "node:crypto";
import { keyFor } from "../../../server/connectors/keys.mjs";
import { codeOf } from "../../../server/connectors/errors.mjs";

/** @import { Given } from "../../../server/connectors/contracts/_shapes.mjs" */
/** @typedef {(name: string) => Promise<import("../../../server/connectors/contracts/scheduled-jobs.mjs").JobResult>} JobFn */

export const SECRET_VAR = "SCHEDULE_SECRET";
export const SECRET_HEADER = "x-schedule-secret";
export const PATH_PREFIX = "/api/schedule/";
export const SECRET_MIN = 16;
const LOG = "[scheduled-jobs/caller]";
const JOB_NAME = /^[a-z0-9-]{1,40}$/;

export const NO_SECRET = `no secret yet: set ${SECRET_VAR} on the server or type one here (${SECRET_MIN} characters or more); the scheduler sends it in the header ${SECRET_HEADER}`;
export const SHORT_SECRET = `the secret is shorter than ${SECRET_MIN} characters: choose a longer one`;

/** Same answer for every refusal of the secret, so a caller learns nothing from which one it was. */
const UNAUTHENTICATED = {
  error: "unauthenticated",
  reason: `send the secret of this app in the header ${SECRET_HEADER}`
};

function sendJson(
  /** @type {import("node:http").ServerResponse} */ res,
  /** @type {number} */ status,
  /** @type {unknown} */ body,
  headers = {}
) {
  if (res.headersSent) return;
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

/** Constant time on the content: both sides are hashed first, so their lengths never differ. */
function sameSecret(/** @type {string} */ got, /** @type {string} */ want) {
  const a = createHash("sha256").update(got, "utf8").digest();
  const b = createHash("sha256").update(want, "utf8").digest();
  return timingSafeEqual(a, b);
}

/** @param {Given} [given] */
export default function create({ env = process.env } = {}) {
  /** @type {string | null} */
  let typed = null;
  /** @type {Set<string> | null} */
  let jobs = null; /* null: not started or stopped */
  /** @type {JobFn | null} */
  let run = null;
  const running = new Set();

  /** @param {string} [key] */
  const secret = key => keyFor({ typed: key ?? typed, env: env?.[SECRET_VAR] }).key;

  function allowed(/** @type {import("node:http").IncomingMessage} */ req) {
    const want = secret();
    if (!want || want.length < SECRET_MIN) return false;
    const got = req.headers[SECRET_HEADER];
    if (typeof got !== "string") return false;
    return sameSecret(got.trim(), want);
  }

  async function handler(
    /** @type {import("node:http").IncomingMessage} */ req,
    /** @type {import("node:http").ServerResponse} */ res
  ) {
    /* the body is not used: drain it so the connection is left clean */
    req.resume();
    const pathname = String(req.url || "").split("?")[0];
    if (req.method !== "POST")
      return sendJson(res, 405, { error: "invalid", reason: "a job starts with a POST" }, { allow: "POST" });
    if (typeof req.headers.origin === "string" && req.headers.origin !== "")
      return sendJson(res, 403, { error: "forbidden", reason: "a job is started by the scheduler, not from a page" });
    if (!allowed(req)) return sendJson(res, 401, UNAUTHENTICATED);
    if (!jobs)
      return sendJson(res, 503, { error: "unavailable", reason: "the scheduled jobs are not started on this server" });
    const name = pathname.startsWith(PATH_PREFIX) ? pathname.slice(PATH_PREFIX.length) : "";
    if (!JOB_NAME.test(name) || !jobs.has(name))
      return sendJson(res, 404, { error: "not-found", reason: "no job of this name" });
    if (running.has(name))
      return sendJson(res, 409, { error: "conflict", reason: "this job still runs from an earlier call" });
    running.add(name);
    try {
      const out = await run?.(name);
      /** @type {{ job: string, ok: boolean, note?: string }} */
      const answer = { job: name, ok: out?.ok === true };
      if (typeof out?.note === "string") answer.note = out.note;
      return sendJson(res, 200, answer);
    } catch (e) {
      console.error(`${LOG} job ${name} failed: ${codeOf(e) ?? (e instanceof Error ? e.name : undefined) ?? "error"}`);
      return sendJson(res, 500, { error: "internal", reason: "the job failed: see the server's log" });
    } finally {
      running.delete(name);
    }
  }

  return {
    label: "Scheduled jobs called from outside",
    connect: {
      test: async (/** @type {{ key?: string }} */ { key } = {}) => {
        const s = secret(typeof key === "string" && key.trim() ? key : undefined);
        if (!s) return { state: "failed", reason: NO_SECRET };
        if (s.length < SECRET_MIN) return { state: "failed", reason: SHORT_SECRET };
        return { state: "connected" };
      }
    },
    start: async (
      /** @type {{ jobs: { name: string, everyMinutes?: number }[], run: JobFn }} */ { jobs: list, run: fn }
    ) => {
      jobs = new Set(list.map(j => j.name));
      run = fn;
      return { running: [...jobs] };
    },
    stop: async () => {
      jobs = null;
      run = null;
      return { stopped: true };
    },
    useKey(/** @type {unknown} */ key) {
      typed = typeof key === "string" && key.trim() ? key.trim() : null;
    },
    handler,
    pathPrefix: PATH_PREFIX
  };
}
