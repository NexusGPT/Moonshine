/* The error of the sequences use cases: a code of the contract's error shape, a message shown to the
   person as is, and the input field at fault. The route turns it into the action's answer. */

export class SequenceError extends Error {
  /** @param {'invalid'|'unauthenticated'|'forbidden'|'not-found'|'conflict'|'refused'|'unavailable'|'internal'} code */
  constructor(code, message, field = null) {
    super(message);
    this.name = "SequenceError";
    this.code = code;
    this.field = field;
  }
}

/** Any adapter or use-case error → { code, message, field } of the contract, or null when unknown. */
export function knownError(err) {
  if (!err || typeof err !== "object") return null;
  if (["SequenceError", "OutreachError", "NexusAdapterError"].includes(err.name))
    return { code: err.code, message: err.message, field: err.field ?? null };
  if (err.name === "DatabaseError" && err.code === "unavailable")
    return { code: "unavailable", message: err.message, field: null };
  return null;
}
