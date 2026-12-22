/* Test kit of the AI routes (ai-*.test.mjs). Not a route: the router skips a file that starts with "_".
   A FAKE step runner answers every AI step inside the test process (_ai-map.ts useStepRunner), so the real routes
   run and no step folder, runner or outside service is used. Every answer is invented test data.
   AI_ROUTE_FILE=<absolute path> loads another copy of ai.ts (a broken copy must fail the tests).

   fake.reply(seen) answers one call; seen = { step, input, body: { input } }. It returns one of:
     { output, sample?, delayMs? }               the runner's answer (sample false unless given)
     { status, body, sample?, delayMs? }         the older form: body { data: { output } } (envelope) answers its output;
                                                 status 400 to 499 a refusal, 500 and over an unreachable runner,
                                                 a body that is not JSON an unreadable answer
     { throws: <error> }                         the runner throws that error (a StepError of server/ai/step.ts) */

import path from "node:path";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ApiError, ERROR_STATUS } from "../../router.ts";
import { faultOf } from "../../db/database.ts";
import { useStepRunner } from "./_ai-map.ts";

import type { Route } from "../../router.ts";
/** One call the fake saw. */
export type Seen = { step: string; input: { [key: string]: unknown }; body: { input: { [key: string]: unknown } } };
/** What a test makes the fake answer. */
export type Reply = {
  delayMs?: number;
  throws?: unknown;
  output?: unknown;
  sample?: boolean;
  status?: number;
  body?: string | { data?: { output?: unknown }; output?: unknown; sample?: boolean; error?: { message?: string } };
};
export type Fake = {
  seen: Seen[];
  reply: (seen: Seen) => Reply | null | undefined | Promise<Reply | null | undefined>;
  close: () => Promise<void>;
};

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The step each route of ai.ts runs. */
export const STEPS = { "read-need": "read-need", "score-person": "judge-profile", "write-message": "write-message" };
export const SEARCH_STEP = "write-keywords";
export const CORE_CHECK_STEP = "check-keywords";

// a held timer: the test waits on this answer, and askStep's own time limit is unref'd, so nothing else keeps node running
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms));

async function answer(fake: Fake, step: string, input: Seen["input"]) {
  const seen: Seen = { step, input, body: { input } };
  fake.seen.push(seen);
  const r = (await fake.reply(seen)) ?? {};
  if (r.delayMs) await wait(r.delayMs);
  if (r.throws) throw r.throws;
  if ("output" in r) return { output: r.output, sample: r.sample === true };
  const status = r.status ?? 200;
  if (status >= 400 && status < 500) throw Object.assign(new Error(`refused (${status})`), { code: "refused" });
  if (status >= 500) throw Object.assign(new Error(`unreachable (${status})`), { code: "unavailable" });
  let body: Exclude<Reply["body"], string>;
  if (typeof r.body === "string") {
    try {
      body = JSON.parse(r.body);
    } catch {
      throw Object.assign(new Error("not JSON"), { code: "internal" });
    }
  } else body = r.body;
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
  const fake: Fake = {
    seen: [],
    reply: () => ({ throws: Object.assign(new Error("no reply set"), { code: "unavailable" }) }),
    close: async () => {
      useStepRunner(null);
    }
  };
  useFake(fake);
  return fake;
}

/** Put the fake in place of the step runner (again). */
export function useFake(fake: Fake) {
  useStepRunner((step, input) => answer(fake, step, input));
}

/** The calls of one step. */
export const callsOf = (fake: Fake, step: string) => fake.seen.filter(s => s.step === step);

export async function loadRoutes(file = process.env.AI_ROUTE_FILE || path.join(HERE, "ai.ts")) {
  const { routes } = await import(pathToFileURL(file).href);
  return routes;
}

/** One call of a route's handler the way the router makes it; { status, body, logs }. */
export async function call(routes: Route[], name: string, body: unknown, { signedIn = true } = {}) {
  const route = routes.find(r => r.method === "POST" && r.path === `/api/v3/ai/${name}`);
  if (!route) return { status: 404, body: { error: { code: "not-found", message: `no route ${name}` } }, logs: [] };
  const req = Object.assign(new IncomingMessage(new Socket()), {
    headers: signedIn ? { "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" } : {}
  });
  const refuseDb = async () => {
    throw new Error("an AI route reads no database");
  };
  const ctx: Parameters<Route["handler"]>[0] = {
    req,
    res: new ServerResponse(req),
    url: new URL(`http://x/api/v3/ai/${name}`),
    requestId: "test-req",
    twin: false,
    params: {},
    query: new URLSearchParams(),
    db: { configured: false, query: refuseDb, transaction: refuseDb, close: refuseDb },
    readJson: async () => body,
    json: () => {},
    fail: (code, message, field = null) => {
      throw new ApiError(code, message, field);
    }
  };
  const logs: string[] = [];
  const keep = { error: console.error, log: console.log, warn: console.warn, info: console.info };
  const log = (...a: unknown[]) => {
    logs.push(a.map(String).join(" "));
  };
  Object.assign(console, { error: log, log, warn: log, info: log });
  try {
    const out = await route.handler(ctx);
    // the answer as a client reads it off the wire (what the router sends is JSON), so its fields are readable
    return { status: 200, body: out === undefined ? undefined : JSON.parse(JSON.stringify(out)), logs };
  } catch (e) {
    if (!(e instanceof ApiError))
      return { status: 500, body: { error: { code: "internal", message: String(faultOf(e).message ?? e) } }, logs };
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
export const envelope = (output: unknown) => ({ data: { output } });

/** True when `text` shows anywhere in the answer or the log lines (an echo of the request). */
export const echoes = (r: { body: unknown; logs: string[] }, text: string) =>
  JSON.stringify(r.body).includes(text) || r.logs.some(l => l.includes(text));
