/* The server's test opening (journey runner parts L7 and L9). OFF unless the process starts with
   MOONSHINE_TEST_HOOKS=1 AND NODE_ENV is not "production"; only the journey runner sets the switch
   (journeys/run.mjs, journeys/lib/parts.mjs). Never on in a real installation.
   When off: the routes of server/app/routes/test-hooks/ declare nothing (404, the body of any unknown address),
   journaled() returns the connector unwrapped, record() keeps nothing, now() is the real time.
   When on: one loud line at start; the routes answer only a request whose socket comes from this machine
   (mayAnswer: 127.0.0.1 or ::1; a header never opens; a forwarding header closes); the journal lives in memory only, at most JOURNAL_CAP calls,
   never written to the database or to a file.

     now()                    the server's "now": the real time, moved by the test clock when one is set.
     setNow(iso | null)       the test clock: from that moment on now() runs from `iso`; null puts it back
     registerJob(name, fn)    a scheduled job a test can run at once; fn() -> { ok, note? }
     runJob(name)             runs one registered job now; throws NoSuchJob naming the jobs there are
     record(kind, name, fn, args)   one call the server made to a connector (in memory; seq goes up by one)
     journalCalls({ kind, since, outsideOnly })   the calls after seq `since`
     journaled(kind, name, connector)  the connector with each function recorded when called (registry.mjs) */

export const hooksOn = () => process.env.MOONSHINE_TEST_HOOKS === "1" && process.env.NODE_ENV !== "production";
export const JOURNAL_CAP = 1000;

if (hooksOn()) {
  console.log(
    "[server] TEST OPENINGS ARE ON (MOONSHINE_TEST_HOOKS=1): the test clock, jobs run on request and the journal of connector calls answer requests from this machine. Never on a real installation."
  );
}

/** @import { JsonValue } from "../../../src/contracts/types.ts" */

const LOCAL = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
/** True when the request's socket comes from this machine's loopback. A header never opens. */
/** @param {{ socket?: { remoteAddress?: string } } | null | undefined} req */
export const fromThisMachine = req => LOCAL.has(String(req?.socket?.remoteAddress ?? ""));
/* A header may close: a proxy on this machine makes every outside request arrive from 127.0.0.1, and says so in one
   of these headers. A request that carries one is refused, whatever its socket. */
export const FORWARDING_HEADERS = ["x-forwarded-for", "forwarded", "x-real-ip"];
/** @param {{ headers?: import("node:http").IncomingHttpHeaders }} req */
export const forwarded = req => FORWARDING_HEADERS.some(h => req?.headers?.[h] !== undefined);
/** The opening answers this request: from this machine's loopback, and not forwarded. */
/** @param {{ socket?: { remoteAddress?: string }, headers?: import("node:http").IncomingHttpHeaders }} req */
export const mayAnswer = req => fromThisMachine(req) && !forwarded(req);

let offsetMs = 0;
export const now = () => new Date(Date.now() + offsetMs);
/** @param {string | null | undefined} iso */
export function setNow(iso) {
  if (iso == null) {
    offsetMs = 0;
    return now();
  }
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new Error(`the test clock: ${iso} is not a time`);
  offsetMs = t - Date.now();
  return new Date(t);
}

const jobs = new Map();
export class NoSuchJob extends Error {}
export function registerJob(/** @type {string} */ name, /** @type {() => Promise<unknown>} */ fn) {
  jobs.set(name, fn);
}
export const jobNames = () => [...jobs.keys()].sort();
export async function runJob(/** @type {string} */ name) {
  const fn = jobs.get(name);
  if (!fn) throw new NoSuchJob(`no job named ${name}; jobs the server has: ${jobNames().join(", ") || "(none)"}`);
  return fn();
}

/* The functions that only describe a connector (the channels it sends on, whether its sends go for real, the CRM's views,
   the people search's cost per call) reach no outside service: outside: false. Every other function is an outside call. */
export const DESCRIBING = new Set(["channels", "live", "views", "cost"]);
/** One call of a connector, as the journal keeps it.
    @typedef {{ seq: number, kind: string, name: string, fn: string, outside: boolean, argCount?: number, args?: JsonValue, at: string }} Call */
/** @type {Call[]} */
const journal = [];
let seq = 0;
/* No secret in the journal. The sign-in kind: the function's name and the count of its arguments, never their
   values. Every other kind: a field whose name holds one of SECRET_WORDS (any case, any depth) becomes "(hidden)". */
/* Hardening round 2: a one-time code too, by its names (code, setupCode, invitationCode, otp); a name that only ends in
   "code" for another meaning (statusCode, countryCode) stays visible. */
export const SECRET_WORDS = /password|secret|token|key|authorization|cookie|^code$|setupcode|invitationcode|^otp$/i;
export const NO_VALUES_KINDS = new Set(["sign-in"]);
/** @param {JsonValue} v @param {number} [depth] @returns {JsonValue} */
function hide(v, depth = 0) {
  if (depth > 20) return "(too deep)";
  if (Array.isArray(v)) return v.map(x => hide(x, depth + 1));
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, SECRET_WORDS.test(k) ? "(hidden)" : hide(x, depth + 1)])
    );
  return v;
}
const copyArgs = (/** @type {unknown[]} */ args) => {
  try {
    return hide(JSON.parse(JSON.stringify(args)));
  } catch {
    return ["(arguments not copyable)"];
  }
};
/** @param {string} kind @param {string} name @param {string} fn @param {unknown[]} [args] */
export function record(kind, name, fn, args = []) {
  if (!hooksOn()) return;
  seq += 1;
  const what = NO_VALUES_KINDS.has(kind) ? { argCount: args.length } : { args: copyArgs(args) };
  journal.push({ seq, kind, name, fn, outside: !DESCRIBING.has(fn), ...what, at: now().toISOString() });
  if (journal.length > JOURNAL_CAP) journal.shift();
}
export const journalSeq = () => seq;
/** @param {{ kind?: string | null, since?: number, outsideOnly?: boolean }} [o] */
export const journalCalls = ({ kind = null, since = 0, outsideOnly = false } = {}) =>
  journal.filter(c => c.seq > since && (!kind || c.kind === kind) && (!outsideOnly || c.outside));

/* The whole connector, through a Proxy: every function it has (own or on its prototype, a class's methods included)
   is recorded when called; every other property, getter and the prototype answer as before. */
/** @template T @param {string} kind @param {string} name @param {T} connector @returns {T} */
export function journaled(kind, name, connector) {
  if (!hooksOn() || !connector || typeof connector !== "object") return connector;
  const wrappers = new Map();
  return new Proxy(connector, {
    get(target, prop) {
      const v = Reflect.get(target, prop, target);
      if (typeof v !== "function" || typeof prop === "symbol") return v;
      if (!wrappers.has(prop))
        wrappers.set(prop, function journaledCall(/** @type {unknown[]} */ ...args) {
          record(kind, name, prop, args);
          return v.apply(target, args);
        });
      return wrappers.get(prop);
    }
  });
}
