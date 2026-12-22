/* Test kit of the AI routes (ai-*.test.mjs). Not a route: the router skips a file that starts with "_".
   A FAKE step runner answers every AI step inside the test process (_ai-map.mjs useStepRunner), so the real routes
   run and no step folder, runner or outside service is used. Every answer is invented test data.
   AI_ROUTE_FILE=<absolute path> loads another copy of ai.mjs (a broken copy must fail the tests).

   fake.reply(seen) answers one call; seen = { step, input, body: { input } }. It returns one of:
     { output, sample?, delayMs? }               the runner's answer (sample false unless given)
     { status, body, sample?, delayMs? }         the older form: body { data: { output } } (envelope) answers its output;
                                                 status 400 to 499 a refusal, 500 and over an unreachable runner,
                                                 a body that is not JSON an unreadable answer
     { throws: <error> }                         the runner throws that error (a StepError of server/ai/step.mjs) */

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ApiError, ERROR_STATUS } from "../../router.mjs";
import { useStepRunner } from "./_ai-map.mjs";

/** @import { Route } from "../../router.mjs" */
/** One call the fake saw. @typedef {{ step: string, input: { [key: string]: unknown }, body: { input: { [key: string]: unknown } } }} Seen */
/** What a test makes the fake answer. @typedef {{ delayMs?: number, throws?: unknown, output?: unknown, sample?: boolean, status?: number,
      body?: string | { data?: { output?: unknown }, output?: unknown, sample?: boolean, error?: { message?: string } } }} Reply */
/** @typedef {{ seen: Seen[], reply: (seen: Seen) => Reply | null | undefined | Promise<Reply | null | undefined>, close?: () => Promise<void> }} Fake */

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The step each route of ai.mjs runs. */
export const STEPS = { "read-need": "read-need", "score-person": "judge-profile", "write-message": "write-message" };
export const SEARCH_STEP = "write-keywords";
export const CORE_CHECK_STEP = "check-keywords";

// a held timer: the test waits on this answer, and askStep's own time limit is unref'd, so nothing else keeps node running
const wait = (/** @type {number} */ ms) => new Promise(ok => setTimeout(ok, ms));

async function answer(/** @type {Fake} */ fake, /** @type {string} */ step, /** @type {Seen["input"]} */ input) {
  /** @type {Seen} */
  const seen = { step, input, body: { input } };
  fake.seen.push(seen);
  const r = (await fake.reply(seen)) ?? {};
  if (r.delayMs) await wait(r.delayMs);
  if (r.throws) throw r.throws;
  if ("output" in r) return { output: r.output, sample: r.sample === true };
  const status = r.status ?? 200;
  if (status >= 400 && status < 500) throw Object.assign(new Error(`refused (${status})`), { code: "refused" });
  if (status >= 500) throw Object.assign(new Error(`unreachable (${status})`), { code: "unavailable" });
  let body = r.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      throw Object.assign(new Error("not JSON"), { code: "internal" });
    }
  }
  let out = body?.data?.output ?? body?.output;
  if (typeof out === "string") {
    try {
      out = JSON.parse(out);
    } catch {
      out = undefined;
    }
  }
  return { output: out, sample: r.sample === true || body?.sample === true };
}

/** Start the fake and put it in place of the step runner. Every call is kept in `seen`. */
export async function startFake() {
  /** @type {Fake} */
  const fake = {
    seen: [],
    reply: () => ({ throws: Object.assign(new Error("no reply set"), { code: "unavailable" }) })
  };
  fake.close = async () => {
    useStepRunner(null);
  };
  useFake(fake);
  return fake;
}

/** Put the fake in place of the step runner (again). */
export function useFake(/** @type {Fake} */ fake) {
  useStepRunner((step, input) => answer(fake, step, input));
}

/** The calls of one step. */
export const callsOf = (/** @type {Fake} */ fake, /** @type {string} */ step) => fake.seen.filter(s => s.step === step);

export async function loadRoutes(file = process.env.AI_ROUTE_FILE || path.join(HERE, "ai.mjs")) {
  const { routes } = await import(pathToFileURL(file).href);
  return routes;
}

/** One call of a route's handler the way the router makes it; { status, body, logs }. */
export async function call(
  /** @type {Route[]} */ routes,
  /** @type {string} */ name,
  /** @type {unknown} */ body,
  { signedIn = true } = {}
) {
  const route = routes.find(r => r.method === "POST" && r.path === `/api/v3/ai/${name}`);
  if (!route) return { status: 404, body: { error: { code: "not-found", message: `no route ${name}` } }, logs: [] };
  const ctx = {
    requestId: "test-req",
    twin: false,
    params: {},
    req: { headers: signedIn ? { "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" } : {} },
    readJson: async () => body,
    fail: (/** @type {import("../../router.mjs").ErrorCode} */ code, /** @type {string} */ message, field = null) => {
      throw new ApiError(code, message, field);
    }
  };
  /** @type {string[]} */
  const logs = [];
  const keep = { error: console.error, log: console.log, warn: console.warn, info: console.info };
  for (const k of Object.keys(keep))
    console[k] = (...a) => {
      logs.push(a.map(String).join(" "));
    };
  try {
    const out = await route.handler(ctx);
    return { status: 200, body: out, logs };
  } catch (e) {
    if (!(e instanceof ApiError))
      return { status: 500, body: { error: { code: "internal", message: String(e?.message ?? e) } }, logs };
    return {
      status: ERROR_STATUS[e.code],
      body: { error: { code: e.code, message: e.message, field: e.field } },
      logs
    };
  } finally {
    Object.assign(console, keep);
  }
}

/** The step's answer in the older form of the fake. */
export const envelope = (/** @type {unknown} */ output) => ({ data: { output } });

/** True when `text` shows anywhere in the answer or the log lines (an echo of the request). */
export const echoes = (r, /** @type {string} */ text) =>
  JSON.stringify(r.body).includes(text) || r.logs.some(l => l.includes(text));
