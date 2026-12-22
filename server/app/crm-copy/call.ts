/* One call to CRM for the import, through the injected `execute(action, input)` (the app's CRM tool call).
   Same error rules as adapters/crm/call.mjs, with its OWN page size: a search asks up to 500 lines a page (the app's caller cuts to 50).
     - no `execute` (the server is not wired): `unavailable`, no call.
     - `execute` throws: code "not-found" -> `not-found`; an error marked `rateLimited` or with `toolStatus` 429 (the firm tool:
       the tool endpoint answered 429) -> `rate-limited`; `toolStatus` 422 (CRM refuses the call, e.g. its monthly quota) ->
       `refused`; anything else, a "refused" (401, 403) included -> `unavailable`.
     - the answer must be an object with `data`; an `errors` list: 404 `not-found`; 429 `rate-limited`; 401, 403, 5xx `unavailable`;
       409, 422 `refused`; else `internal`.
   With a pace (pace.ts), every call takes a slot of the pace first. A call refused for pace tells the pace (which pauses every call)
   and is asked again after the pause: the caller never answers `rate-limited` then, and the retries of the readers never see it.
   When the pace halts (too many pauses in a row, or the run is stopped) the call throws the pace's PaceHalt.
   With a guard (pace.ts createCallGuard), every call is counted (made, refused, failed) and checked against the budgets before it
   starts; a budget reached or ten different calls in a row failing with one code throw a PaceHalt, and the pace is halted with it
   so that every other call of the run stops too.
   A log line names the action and a code, never an input, an answer or an error text (they hold people). */

import { makeLog, codeOf } from "./log.ts";
import { PaceHalt } from "./pace.ts";
import { at } from "./common.ts";
import { faultOf } from "../db/database.ts";

export const MAX_PAGE_SIZE = 500;
const SEARCH = /^search/;

export class CopyError extends Error {
  code: string;
  /** @param code a code of log.ts */
  constructor(code: string) {
    super(code);
    this.name = "CopyError";
    this.code = code;
  }
}

const statusOf = (errors: unknown) => {
  const s = Array.isArray(errors) ? (at(errors[0], "status") ?? at(errors[0], "code")) : null;
  return /^\d{3}$/.test(String(s)) ? String(s) : "other";
};

/** The code of a thrown error of `execute`. */
const thrownCode = (e: unknown) =>
  faultOf(e).code === "not-found"
    ? "not-found"
    : at(e, "rateLimited") === true || at(e, "toolStatus") === 429
      ? "rate-limited"
      : at(e, "toolStatus") === 422
        ? "refused"
        : "unavailable";

/** The code of an answer of `execute`, or null when it is a good answer. */
function answerCode(result: unknown) {
  if (!result || typeof result !== "object") return "internal";
  const errors = at(result, "errors");
  if (Array.isArray(errors) && errors.length) {
    const s = statusOf(errors);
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
  if (at(result, "data") === undefined) return "internal";
  return null;
}

/** The app's CRM tool call, handed over by the server: an action of the CRM and its input. Its answer is outside data. */
export type CallInput = { id?: string; page?: number; maxResults?: number };
export type Execute = (action: string, input: CallInput) => Promise<unknown>;
export type CallAnswer = { data: unknown; included: unknown[]; meta: unknown };
export type CopyCaller = { call: (action: string, input?: CallInput) => Promise<CallAnswer> };
export function createCopyCaller({
  execute,
  log: sink,
  pace = null,
  guard = null
}: {
  execute?: Execute | null;
  log?: import("./log.ts").Sink;
  pace?: Pick<import("./pace.ts").Pace, "slot" | "refused" | "good" | "halt"> | null;
  guard?: Pick<import("./pace.ts").CallGuard, "before" | "after"> | null;
}): CopyCaller {
  const log = makeLog(sink);
  const fail: (action: string, code: string) => never = (action, code) => {
    log(action, code);
    throw new CopyError(codeOf(code));
  };
  /** Runs a step of the guard; a PaceHalt it throws halts the pace too (every other call of the run stops). */
  const guarded = async (fn: () => void | Promise<void>) => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof PaceHalt && pace) pace.halt(e.reason, e.code);
      throw e;
    }
  };
  return {
    async call(action, input = {}) {
      if (typeof execute !== "function") return fail(action, "unavailable");
      const sent =
        SEARCH.test(action) && input.maxResults !== undefined
          ? { ...input, maxResults: Math.max(1, Math.min(Number(input.maxResults) || MAX_PAGE_SIZE, MAX_PAGE_SIZE)) }
          : input;
      const key = `${action}#${sent?.id ?? sent?.page ?? ""}`;
      for (;;) {
        const ticket = pace ? await pace.slot() : null;
        if (guard) await guarded(() => guard.before());
        let result: unknown;
        let code: string | null;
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
        const included = at(result, "included");
        return {
          data: at(result, "data"),
          included: Array.isArray(included) ? included : [],
          meta: at(result, "meta") ?? null
        };
      }
    }
  };
}
