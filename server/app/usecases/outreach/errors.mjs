/* The error of the outreach use cases: a code of the contract's error shape, a message shown to
   the person as is, and the input field at fault. The route turns it into the action's answer. */

import { faultOf } from "../../db/database.mjs";

export class OutreachError extends Error {
  /** @param {import("../../router.mjs").ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "OutreachError";
    this.code = code;
    this.field = field;
  }
}

/** An error of one of these names carries a code of the contract's error shape (the classes set it).
    @param {unknown} err @returns {err is { name: string, code: import("../../router.mjs").ErrorCode, message: string, field?: string | null }} */
const isContractError = err =>
  typeof err === "object" &&
  err !== null &&
  "name" in err &&
  typeof err.name === "string" &&
  ["OutreachError", "NexusAdapterError", "UnipileAdapterError", "ApiError"].includes(err.name);

/** Any adapter or use-case error → { code, message, field } of the contract, or null when unknown.
    @param {unknown} err @returns {{ code: import("../../router.mjs").ErrorCode, message: string, field: string | null } | null} */
export function knownError(err) {
  if (isContractError(err)) return { code: err.code, message: err.message, field: err.field ?? null };
  const fault = faultOf(err);
  if (fault.name === "DatabaseError" && fault.code === "unavailable")
    return { code: "unavailable", message: String(fault.message), field: null };
  return null;
}
