/* The outside caller's address: POST /api/schedule/<job>, job one of crm-copy, searches, sequences, connections-hourly-check, messaging-events, opt-outs (the job registry,
   server/app/schedule/index.mjs). It runs the same job function as the timer and answers { job, ok, note? }.

   Accepted only when the header x-app-tick-secret equals the environment variable APP_TICK_SECRET, compared in
   constant time, read at call time, never logged or answered. Unset: 503 unavailable naming the variable; missing or
   wrong: 401 unauthenticated. An unknown job: 404 not-found. */

/** @import { Ctx } from "../../router.mjs" */
import { createHash, timingSafeEqual } from "node:crypto";
import { TICK_SECRET_HEADER, TICK_SECRET_VAR } from "../campaigns/_tick-guard.mjs";
import { loadSettings } from "../../../settings/load.mjs";
import { currentConnectors } from "../../../connectors/registry.mjs";
import { JOB_NAMES, createRunner } from "../../schedule/index.mjs";

const digest = (/** @type {string} */ v) => createHash("sha256").update(String(v)).digest();
const matches = (/** @type {unknown} */ given, /** @type {string} */ expected) =>
  typeof given === "string" && given.trim() !== "" && timingSafeEqual(digest(given.trim()), digest(expected));

/** The clock of the jobs: null in the server (the real clock); a test gives one. */
/** @type {(() => Date) | null} */
let clock = null;
export const setScheduleClockForTests = (/** @type {(() => Date) | null} */ now) => {
  clock = now;
};

async function handler(/** @type {Ctx} */ ctx) {
  const expected = typeof process.env[TICK_SECRET_VAR] === "string" ? process.env[TICK_SECRET_VAR].trim() : "";
  if (!expected)
    ctx.fail("unavailable", `the outside caller is not set up: the environment variable ${TICK_SECRET_VAR} is not set`);
  if (!matches(ctx.req.headers[TICK_SECRET_HEADER], expected))
    ctx.fail("unauthenticated", `a job runs only with the header ${TICK_SECRET_HEADER} holding the shared secret`);
  const job = String(ctx.params.job || "");
  if (!JOB_NAMES.includes(job)) ctx.fail("not-found", `no job named ${job}: the jobs are ${JOB_NAMES.join(", ")}`);
  const settings = loadSettings();
  const connectors = await currentConnectors(settings);
  const out = await createRunner({ db: ctx.db, connectors, settings, ...(clock ? { now: clock } : {}) })(job);
  return { job, ...out };
}

export const routes = [{ method: "POST", path: "/api/schedule/:job", handler }];
