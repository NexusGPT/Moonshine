/* One call to CRM for the import, through the injected `execute(action, input)` (the app's CRM tool call).
   Same error rules as adapters/crm/call.mjs, with its OWN page size: a search asks up to 500 lines a page (the app's caller cuts to 50).
     - no `execute` (the server is not wired): `unavailable`, no call.
     - `execute` throws: code "not-found" -> `not-found`; an error marked `rateLimited` or with `toolStatus` 429 (the firm tool:
       the tool endpoint answered 429) -> `rate-limited`; `toolStatus` 422 (CRM refuses the call, e.g. its monthly quota) ->
       `refused`; anything else, a "refused" (401, 403) included -> `unavailable`.
     - the answer must be an object with `data`; an `errors` list: 404 `not-found`; 429 `rate-limited`; 401, 403, 5xx `unavailable`;
       409, 422 `refused`; else `internal`.
   With a pace (pace.mjs), every call takes a slot of the pace first. A call refused for pace tells the pace (which pauses every call)
   and is asked again after the pause: the caller never answers `rate-limited` then, and the retries of the readers never see it.
   When the pace halts (too many pauses in a row, or the run is stopped) the call throws the pace's PaceHalt.
   With a guard (pace.mjs createCallGuard), every call is counted (made, refused, failed) and checked against the budgets before it
   starts; a budget reached or ten different calls in a row failing with one code throw a PaceHalt, and the pace is halted with it
   so that every other call of the run stops too.
   A log line names the action and a code, never an input, an answer or an error text (they hold people). */

import { makeLog, codeOf } from "./log.mjs";
import { PaceHalt } from "./pace.mjs";

export const MAX_PAGE_SIZE = 500;
const SEARCH = /^search/;

export class CopyError extends Error {
  /** @param {string} code a code of log.mjs */
  constructor(code) {
    super(code);
    this.name = "CopyError";
    this.code = code;
  }
}

const statusOf = errors => {
  const s = Array.isArray(errors) ? (errors[0]?.status ?? errors[0]?.code) : null;
  return /^\d{3}$/.test(String(s)) ? String(s) : "other";
};

/** The code of a thrown error of `execute`. */
const thrownCode = e =>
  e && e.code === "not-found"
    ? "not-found"
    : e && (e.rateLimited === true || e.toolStatus === 429)
      ? "rate-limited"
      : e && e.toolStatus === 422
        ? "refused"
        : "unavailable";

/** The code of an answer of `execute`, or null when it is a good answer. */
function answerCode(result) {
  if (!result || typeof result !== "object") return "internal";
  if (Array.isArray(result.errors) && result.errors.length) {
    const s = statusOf(result.errors);
    return s === "404"
      ? "not-found"
      : s === "429"
        ? "rate-limited"
        : s === "401" || s === "403" || s.startsWith("5")
          ? "unavailable"
          : s === "409" || s === "422"
            ? "refused"
            : "internal";
  }
  if (!("data" in result) || result.data === undefined) return "internal";
  return null;
}

/** @param {{ execute: Function, log?: Function, pace?: { slot: Function, refused: Function, good: Function, halt: Function } | null, guard?: { before: Function, after: Function } | null }} deps */
export function createCopyCaller({ execute, log: sink, pace = null, guard = null }) {
  const log = makeLog(sink);
  const fail = (action, code) => {
    log(action, code);
    throw new CopyError(codeOf(code));
  };
  /** Runs a step of the guard; a PaceHalt it throws halts the pace too (every other call of the run stops). */
  const guarded = async fn => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof PaceHalt && pace) pace.halt(e.reason, e.code);
      throw e;
    }
  };
  return {
    /** @returns {Promise<{ data: any, included: any[], meta: any }>} */
    async call(action, input = {}) {
      if (typeof execute !== "function") fail(action, "unavailable");
      const sent =
        SEARCH.test(action) && input.maxResults !== undefined
          ? { ...input, maxResults: Math.max(1, Math.min(Number(input.maxResults) || MAX_PAGE_SIZE, MAX_PAGE_SIZE)) }
          : input;
      const key = `${action}#${sent?.id ?? sent?.page ?? ""}`;
      for (;;) {
        const ticket = pace ? await pace.slot() : null;
        if (guard) await guarded(() => guard.before());
        let result, code;
        try {
          result = await execute(action, sent);
          code = answerCode(result);
        } catch (e) {
          code = thrownCode(e);
        }
        if (guard)
          await guarded(() => {
            if (code) log(action, code);
            guard.after(key, code);
          });
        if (code === "rate-limited" && pace) {
          if (!guard) log(action, "rate-limited");
          pace.refused(ticket);
          continue;
        }
        if (pace) pace.good(ticket);
        if (code) {
          if (guard) throw new CopyError(codeOf(code));
          return fail(action, code);
        }
        return {
          data: result.data,
          included: Array.isArray(result.included) ? result.included : [],
          meta: result.meta ?? null
        };
      }
    }
  };
}
