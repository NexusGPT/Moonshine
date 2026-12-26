/* One call to Prism, on its own: no core file, no log. The people search and the messaging connectors "prism" both call
   through it; `who` names the service in every sentence ("the people search" unless the caller names another).
   <method> <base><route>, the key in the header Authorization (Bearer) only, a JSON body when one is given, and the
   Idempotency-Key header when one is given (every request that uses credits sends one). A redirect is refused: the request
   is made with redirect "manual" and any 3xx answer throws, so the key is never sent to the address a redirect names.
   prismCall({ base, key, method, route, body, idem, fetch, timeoutMs, who }) -> the parsed answer, or throws ConnectorError.

   Every error of the service is { error: { code, message, request_id, param?, details? } }: the code is read, never the
   message (CODES below). A code the page does not name is read by its HTTP status. A search that answers status "failed" is an
   error too ("unavailable"), with its failure. The error keeps what the service's support asks for: requestId (the Request-Id
   header, else the error's request_id), param, details and failure, on the ConnectorError. Only the request id is also named in
   its sentence: the core reads a refusal's sentence for the word "credit" (server/app/found/people-connector.ts failOf), and
   the service's own words or numbers must never decide that.
   A brief outage is sent once more with the same Idempotency-Key (the service never charges twice for one key, and frees the
   key of a failed search): a 500, 502, 503 or 504, a connection dropped before any answer came, and a search that failed with
   failure.code search_unavailable. An answer whose body is cut off keeps its status. A time-out is not sent again (the search
   may still run at the service); a 402 never.
   says: a caller's own sentence for a code, in place of the one of CODES (the messaging connector: lib/why.ts); the word stays.
   No error text holds the key, the body or a person. */

import { z } from "zod";
import { maybe, raw, str } from "../outside.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";

export const TIMEOUT_MS = 25000;
/** The answers of a brief outage, sent once more with the same key. */
export const AGAIN = Object.freeze([500, 502, 503, 504]);

/** Retry-After in whole seconds, or null. */
export function retryAfter(res: Response) {
  const v = res?.headers?.get?.("retry-after");
  const n = Number(v);
  return v != null && v !== "" && Number.isFinite(n) && n >= 0 ? Math.ceil(n) : null;
}
const waitWords = (s: number | null) =>
  s == null ? "wait a moment and try again" : `wait ${s} second${s === 1 ? "" : "s"} and try again`;

export type ErrorCode = import("../../../server/connectors/errors.ts").ErrorCode;
/**
 * The service's error codes (its developer page, "Errors and retries") -> the contract's error word and a plain sentence.
 * Only insufficient_credits names credits: the core shows its out-of-credits sentence for a refusal that does
 * (server/app/found/people-connector.ts failOf), and the two monthly limits are not fixed by adding credits.
 */
export const CODES: Readonly<
  Record<string, [word: ErrorCode, says: (wait: number | null, who: string) => string, status?: number]>
> = Object.freeze({
  invalid_json: ["refused", (s, who) => `${who} could not read this request`],
  invalid_request: ["refused", (s, who) => `${who} refused this search: a field of it is missing or invalid`],
  unauthorized: ["refused", (s, who) => `${who} refused the key: it is wrong or revoked`],
  insufficient_credits: [
    "refused",
    (s, who) => `${who} has no credits left for this: ask for fewer people, or add credits`
  ],
  spending_limit_reached: [
    "refused",
    (s, who) =>
      `this search could pass the account's monthly spending limit at ${who}: ask for fewer people, or wait for the next month`
  ],
  monthly_cap_reached: [
    "refused",
    (s, who) =>
      `the account's monthly cap at ${who} is reached: paid searches open again on the 1st of the month (UTC), or contact ${who} to raise it`
  ],
  account_disabled: ["refused", (s, who) => `the account at ${who} is switched off: contact ${who}`],
  not_found: ["not-found", (s, who) => `no person or search with this id at ${who}`],
  account_disconnected: ["not-found", (_, who) => `this LinkedIn account was deleted at ${who}: sign it in again`],
  method_not_allowed: ["unavailable", (s, who) => `${who} does not take this request`],
  idempotency_key_reused: ["refused", (s, who) => `${who} refused a repeated request key`],
  /* busy, only with the status the service gives these codes (a third entry: the status a code needs): nothing was started or
     charged, so a run waits and asks the same page again (server/connectors/errors.ts); another status is read by its status */
  rate_limited: ["busy", (s, who) => `too many requests to ${who}: ${waitWords(s)}`, 429],
  search_running: [
    "busy",
    (s, who) => `a search of this chain is still running at ${who}: ${waitWords(s)} once it is done`,
    409
  ],
  too_many_running: [
    "busy",
    (s, who) => `too many searches are running on the account: ${waitWords(s)} once one is done`,
    429
  ],
  internal_error: ["unavailable", (s, who) => `${who} failed on its side: try again later`]
});

function byStatus(status: number): ErrorCode {
  if (status === 401 || status === 403 || status === 402 || status === 400 || status === 409) return "refused";
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  return "unavailable";
}

/** The parts of an answer this file reads; the caller reads the rest. */
const Failure = z.object({ code: raw, message: raw });
const Parts = z
  .object({
    status: raw,
    failure: maybe(Failure),
    error: maybe(
      z.object({
        code: str,
        message: str,
        request_id: raw,
        param: raw,
        details: maybe(z.record(z.string(), z.unknown()))
      })
    )
  })
  .catch({});
export type AnswerParts = z.infer<typeof Parts>;

const parse = (text: string | null): unknown => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};
const plain = (v: unknown, n: number) =>
  typeof v === "string" && v.trim()
    ? v
        .replace(/[^\x20-\x7e]/g, "")
        .trim()
        .slice(0, n) || null
    : null;

/** The id the service gave this answer: its Request-Id header, else the error's request_id; null when neither. */
export function requestIdOf(res: Response, parts: AnswerParts) {
  const v = res?.headers?.get?.("request-id") || parts.error?.request_id;
  return typeof v === "string" && /^[\w-]{1,100}$/.test(v) ? v : null;
}

/** A ConnectorError that keeps the service's own references (only those the answer gave); only the request id is named in its sentence. */
function errorOf(
  word: ErrorCode,
  sentence: string,
  {
    requestId,
    param,
    details,
    failure,
    wait
  }: {
    requestId: string | null;
    param?: unknown;
    details?: Record<string, unknown>;
    failure?: AnswerParts["failure"];
    wait?: number | null;
  }
) {
  const keep: {
    failure?: { code: string | null; message: string | null };
    param?: string | null;
    details?: Record<string, unknown>;
    requestId?: string;
    retryAfter?: number;
  } = {};
  if (failure && plain(failure.code, 40))
    keep.failure = { code: plain(failure.code, 40), message: plain(failure.message, 300) };
  if (plain(param, 200)) keep.param = plain(param, 200);
  const nums = details
    ? Object.entries(details)
        .filter(([k, v]) => /^[a-z_]{1,40}$/.test(k) && Number.isFinite(v))
        .slice(0, 10)
    : [];
  if (nums.length) keep.details = Object.fromEntries(nums);
  if (requestId) keep.requestId = requestId;
  if (word === "busy" && wait != null)
    keep.retryAfter = wait; /* the contract's: the seconds the service asks to wait */
  return Object.assign(new ConnectorError(word, requestId ? `${sentence} (request ${requestId})` : sentence), keep);
}

/** @returns the parsed answer: the caller reads it with its own schema */
export async function prismCall({
  base,
  key,
  method = "GET",
  route,
  body,
  idem,
  fetch: f = globalThis.fetch,
  timeoutMs = TIMEOUT_MS,
  who = "the people search",
  says = () => undefined
}: {
  base: string;
  key: string | null | undefined;
  method?: string;
  route: string;
  body?: unknown;
  idem?: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
  who?: string;
  says?: (code: string, error: { message: string | null; param: string | null }) => string | undefined;
}): Promise<object> {
  if (!key) throw new ConnectorError("not-connected");
  let url;
  try {
    url = new URL(String(base).replace(/\/+$/, "") + route);
  } catch {
    throw new ConnectorError("unavailable", `the address of ${who} on this server is not a web address`);
  }
  const headers: Record<string, string> = { authorization: `Bearer ${key}`, accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (idem) headers["idempotency-key"] = idem;
  /* the answer, or null when the connection ended before any status came */
  const once = async () => {
    const ctrl = new AbortController(),
      timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      let res;
      try {
        res = await f(url, {
          method,
          redirect: "manual",
          signal: ctrl.signal,
          headers,
          ...(body !== undefined ? { body: JSON.stringify(body) } : {})
        });
      } catch {
        if (ctrl.signal.aborted)
          throw new ConnectorError("unavailable", `${who} did not answer within ${timeoutMs / 1000} seconds`);
        return null;
      }
      if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
        throw new ConnectorError(
          "refused",
          `${who} answered with a redirect: the key is never sent to another address`
        );
      }
      /* a body cut off after its status keeps that status (a 402 is never sent again) */
      let text = null;
      try {
        text = await res.text();
      } catch {
        text = null;
      }
      const parsed = parse(text);
      return { res, parsed, parts: Parts.parse(parsed) };
    } finally {
      clearTimeout(timer);
    }
  };
  const brief = (g: Awaited<ReturnType<typeof once>>) =>
    !g || AGAIN.includes(g.res.status) || (g.res.ok && g.parts.failure?.code === "search_unavailable");
  let got = await once();
  if (brief(got)) got = await once();
  if (!got) throw new ConnectorError("unavailable", `${who} could not be reached`);
  const { res, parsed, parts } = got,
    requestId = requestIdOf(res, parts);
  if (res.ok) {
    if (!parsed || typeof parsed !== "object")
      throw errorOf("unavailable", `${who} answered something that is not JSON`, { requestId });
    /* a search's failure only: the messaging connector's sends answer their own status, read by that connector */
    if (parts.status === "failed" && route.startsWith("/searches"))
      throw errorOf("unavailable", `the search failed at ${who}`, { requestId, failure: parts.failure });
    return parsed;
  }
  const { code, message, param, details } = parts.error ?? {};
  const known =
    code && Object.hasOwn(CODES, code) && (!CODES[code][2] || CODES[code][2] === res.status) ? CODES[code] : null;
  const word = known ? known[0] : byStatus(res.status);
  const own = code ? says(code, { message: plain(message, 300), param: plain(param, 200) }) : undefined;
  const sentence = own
    ? own
    : known
      ? known[1](retryAfter(res), who)
      : word === "rate-limited"
        ? `${who} asks to ${waitWords(retryAfter(res))}`
        : `${who} answered ${res.status}`;
  throw errorOf(word, sentence, { requestId, param, details, wait: retryAfter(res) });
}
