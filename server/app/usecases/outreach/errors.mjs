/* The error of the outreach use cases: a code of the contract's error shape, a message shown to
   the person as is, and the input field at fault. The route turns it into the action's answer. */

export class OutreachError extends Error {
  /** @param {import("../../router.mjs").ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "OutreachError";
    this.code = code;
    this.field = field;
  }
}

/** Any adapter or use-case error → { code, message, field } of the contract, or null when unknown. */
export function knownError(err) {
  if (!err || typeof err !== "object") return null;
  if (["OutreachError", "NexusAdapterError", "UnipileAdapterError", "ApiError"].includes(err.name)) {
    return { code: err.code, message: err.message, field: err.field ?? null };
  }
  if (err.name === "DatabaseError" && err.code === "unavailable")
    return { code: "unavailable", message: err.message, field: null };
  return null;
}
