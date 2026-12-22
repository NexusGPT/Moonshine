/* The three error codes of the LinkdAPI adapter (the engine's contract, server/app/similar/levels.mjs): "payment" (no credit:
   the run stops), "busy" (a rate limit or a 5xx: asked again once, then the run stops), "error" (anything else: that one ask is
   skipped). A LinkdapiError carries the code, the action and a status number; its message is fixed text: never a person's name,
   handle, headline or the vendor's own words (they can echo the person asked for).

   Two ways a call fails, both read here:
   - the firm's tool call throws (executeFirmTool, adapters/nexus/firm-tool.mjs): the tool endpoint's status is in `toolStatus`
     (402 payment; 429 busy, also `rateLimited: true`; 5xx busy); a Nexus 5xx without a tool status names it in its message
     "(http-error <status>)" (busy); every other throw is "error".
   - the call answers, and the vendor's own answer { success, statusCode, message, errors, data } says no: statusCode 402, or a
     message about payment or credits, is "payment"; 429 or 5xx is "busy"; any other refusal, or no `data`, is "error". */

import { isRecord } from "../../../_lib/outside.mjs";

/** @typedef {"payment" | "busy" | "error"} Code */
/** @type {readonly Code[]} */
export const CODES = Object.freeze(["payment", "busy", "error"]);
const PAYMENT_RE =
  /payment required|insufficient (credit|balance|fund)|no (credit|credits) left|out of credits|not enough credits/i;

export class LinkdapiError extends Error {
  /** @param {"payment"|"busy"|"error"} code  @param {string} action  @param {number|null} status */
  constructor(code, action, status = null) {
    super(`LinkdAPI ${action}: ${code}${Number.isInteger(status) ? ` (status ${status})` : ""}`);
    this.name = "LinkdapiError";
    this.code = CODES.includes(code) ? code : "error";
    this.action = action;
    this.status = Number.isInteger(status) ? status : null;
  }
}

/** @param {number} s @returns {Code} */
const codeOfStatus = s => (s === 402 ? "payment" : s === 429 || (s >= 500 && s <= 599) ? "busy" : "error");

/** The code of an error thrown by the firm's tool call: { code, status }.
    @param {unknown} err @returns {{ code: Code, status: number | null }} */
export function codeOfThrow(err) {
  const e = isRecord(err) ? err : {},
    ts = e.toolStatus;
  if (typeof ts === "number" && Number.isInteger(ts)) return { code: codeOfStatus(ts), status: ts };
  if (e.rateLimited === true) return { code: "busy", status: 429 };
  const m = /\(http-error (\d{3})\)/.exec(String(e.message ?? ""));
  if (m) {
    const s = Number(m[1]);
    return { code: s >= 500 ? "busy" : "error", status: s };
  }
  return { code: "error", status: null };
}

/** The code of a vendor answer that says no, or null when it carries data: { code, status } | null.
    @param {unknown} result @returns {{ code: Code, status: number | null } | null} */
export function codeOfResult(result) {
  const r = isRecord(result) ? result : {};
  const status = typeof r.statusCode === "number" && Number.isInteger(r.statusCode) ? r.statusCode : null;
  const said = typeof r.message === "string" ? r.message : "";
  const refused = r.success === false || (status !== null && status >= 400);
  if (refused) {
    if (status === 402 || PAYMENT_RE.test(said)) return { code: "payment", status: status ?? 402 };
    return { code: status !== null ? codeOfStatus(status) : "error", status };
  }
  if (r.data === undefined || r.data === null) return { code: "error", status };
  return null;
}
