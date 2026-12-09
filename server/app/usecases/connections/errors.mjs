/* The error the connections use cases throw: a code of the contract's error shape and a message
   a person can read. The route turns it into `{ error: { code, message, field } }`. */

export class ConnectionsError extends Error {
  /** @param {'invalid'|'forbidden'|'not-found'|'refused'|'unavailable'|'internal'} code */
  constructor(code, message, field = null) {
    super(message);
    this.name = "ConnectionsError";
    this.code = code;
    this.field = field;
  }
}

/** A use-case error or an adapter error, as `{ code, message, field }`; anything else is null. */
export function apiErrorOf(err) {
  if (err?.name === "ConnectionsError" || err?.name === "UnipileAdapterError") {
    return { code: err.code, message: err.message, field: err.field ?? null };
  }
  return null;
}
