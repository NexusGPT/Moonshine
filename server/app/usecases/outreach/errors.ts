/* The error of the outreach use cases: a code of the contract's error shape, a message shown to
   the person as is, and the input field at fault. The route turns it into the action's answer. */

import { faultOf } from "../../db/database.ts";

export class OutreachError extends Error {
  code: import("../../router.ts").ErrorCode;
  field: string | null;
  constructor(code: import("../../router.ts").ErrorCode, message: string, field: string | null = null) {
    super(message);
    this.name = "OutreachError";
    this.code = code;
    this.field = field;
  }
}

/** An error of one of these names carries a code of the contract's error shape (the classes set it). */
const isContractError = (
  err: unknown
): err is { name: string; code: import("../../router.ts").ErrorCode; message: string; field?: string | null } =>
  typeof err === "object" &&
  err !== null &&
  "name" in err &&
  typeof err.name === "string" &&
  ["OutreachError", "NexusAdapterError", "UnipileAdapterError", "ApiError"].includes(err.name);

/** Any adapter or use-case error → { code, message, field } of the contract, or null when unknown. */
export function knownError(
  err: unknown
): { code: import("../../router.ts").ErrorCode; message: string; field: string | null } | null {
  if (isContractError(err)) return { code: err.code, message: err.message, field: err.field ?? null };
  const fault = faultOf(err);
  if (fault.name === "DatabaseError" && fault.code === "unavailable")
    return { code: "unavailable", message: String(fault.message), field: null };
  return null;
}
