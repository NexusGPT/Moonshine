/* One call to the CRM tool, through the injected `execute(action, input)`.
   - No `execute` (the server is not wired yet): `unavailable`, no call.
   - A search asks one page (the caller's page, 1 to MAX_PAGE, else 1) of at most MAX_ROWS rows, whatever the caller asked.
   - `execute` throws: code "not-found" (the tool endpoint said 404: an id CRM does not hold) → `not-found`;
     code "unavailable" whose message starts "The firm's CRM tool is not set up" or "The firm's Nexus is not set up"
     → `unavailable` with that message (it names variables only); anything else, "refused" (a 401 or 403 of the tool
     endpoint) included → `unavailable` with the fixed words "CRM did not answer. Kept here, retry later.".
   - The answer must be an object with `data`. An `errors` list or a missing `data` is an error of the
     adapter, never a half-read answer. A 404 is reported as `not-found` so a get can answer null.
   Log lines name the action and the codes only, never an input or an answer body (they hold people). */

import { CrmAdapterError, UNAVAILABLE_WORDS } from "../../sample/lib/errors.mjs";
import { MAX_ROWS, MAX_PAGE } from "./constants.mjs";
import { isRecord } from "../../../_lib/outside.mjs";
import { codeOf } from "../../../../server/connectors/errors.mjs";
import { productName } from "../../../../server/settings/load.mjs";

const LOG = "[crm]";
const UNREADABLE = `CRM answered something ${productName()} cannot read.`;
const SEARCH_RE = /^search/;
/** A missing setting of the firm's tool client: its message names variables only, so it is passed on as it is. */
const NOT_SET_UP_RE = /^The firm's (CRM tool|Nexus) is not set up/;
/** Error codes a log line may name; any other code text could carry a body and is logged as "other". */
/** @type {Set<unknown>} */
const SAFE_CODES = new Set([
  "unavailable",
  "refused",
  "not-found",
  "invalid",
  "internal",
  "forbidden",
  "conflict",
  "unauthenticated",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN"
]);

/** The CRM's tool, as the server or a test wires it; null: none. @typedef {((action: string, input: { [name: string]: unknown }) => Promise<unknown>) | null} Execute */

/** The status of the first upstream error, as text, or null. @param {unknown} errors */
const upstreamStatus = errors => {
  const first = Array.isArray(errors) ? errors[0] : null;
  const s = first && (first.status ?? first.code);
  return /^\d{3}$/.test(String(s)) ? String(s) : "other";
};

/**
 * @param {{ execute: Execute }} deps
 * @param {string} action
 * @param {Record<string, unknown>} input
 * @returns {Promise<{ data: any, included: any[], meta: any }>}
 */
export async function callCrm({ execute }, action, input) {
  if (typeof execute !== "function") {
    console.error(`${LOG} ${action}: no CRM connection is wired in this server`);
    throw new CrmAdapterError("unavailable", UNAVAILABLE_WORDS);
  }
  const page =
    typeof input.page === "number" && Number.isInteger(input.page) && input.page >= 1
      ? Math.min(input.page, MAX_PAGE)
      : 1;
  const sent = SEARCH_RE.test(action)
    ? { ...input, page, maxResults: Math.min(Number(input.maxResults) || MAX_ROWS, MAX_ROWS) }
    : input;
  let result;
  try {
    result = await execute(action, sent);
  } catch (e) {
    const code = codeOf(e);
    console.error(`${LOG} ${action}: the tool call failed, code ${SAFE_CODES.has(code) ? code : "other"}`);
    // The firm's tool client throws "not-found" for an HTTP 404 of the tool endpoint (an id CRM does not hold) and
    // "refused" for a 401 or 403 of that endpoint, which the person cannot fix: it reads as CRM not answering.
    if (code === "not-found") throw new CrmAdapterError("not-found", "CRM does not hold this record.");
    const message = isRecord(e) ? String(e.message ?? "") : "";
    if (code === "unavailable" && NOT_SET_UP_RE.test(message))
      throw new CrmAdapterError("unavailable", message.slice(0, 300));
    throw new CrmAdapterError("unavailable", UNAVAILABLE_WORDS);
  }
  if (!isRecord(result)) {
    console.error(`${LOG} ${action}: the answer is not an object`);
    throw new CrmAdapterError("internal", UNREADABLE);
  }
  if (Array.isArray(result.errors) && result.errors.length) {
    const status = upstreamStatus(result.errors);
    console.error(`${LOG} ${action}: CRM answered an error, status ${status}`);
    if (status === "404") throw new CrmAdapterError("not-found", "CRM does not hold this record.");
    if (status === "401" || status === "403" || status.startsWith("5"))
      throw new CrmAdapterError("unavailable", UNAVAILABLE_WORDS);
    if (status === "422" || status === "409") throw new CrmAdapterError("refused", "CRM refused this change.");
    throw new CrmAdapterError("internal", UNREADABLE);
  }
  if (!("data" in result) || result.data === undefined) {
    console.error(`${LOG} ${action}: the answer has no data`);
    throw new CrmAdapterError("internal", UNREADABLE);
  }
  return {
    data: result.data,
    included: Array.isArray(result.included) ? result.included : [],
    meta: result.meta ?? null
  };
}

/** A get that answers null for a record CRM does not hold.
    @param {{ execute: Execute }} deps @param {string} action @param {Record<string, unknown>} input */
export async function getOrNull(deps, action, input) {
  try {
    return await callCrm(deps, action, input);
  } catch (e) {
    if (e instanceof CrmAdapterError && e.code === "not-found") return null;
    throw e;
  }
}
