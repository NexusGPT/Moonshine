/* The error the connections use cases throw: a code of the contract's error shape and a message
   a person can read. The route turns it into `{ error: { code, message, field } }`. */

import { ERROR_CODES } from "../../../connectors/errors.mjs";

export class ConnectionsError extends Error {
  /** @param {import("../../router.mjs").ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "ConnectionsError";
    this.code = code;
    this.field = field;
  }
}

/** A use-case error or an adapter error, as `{ code, message, field }`; anything else is null. A connector's error keeps
    its code where the contract's error shape has it, else unavailable, with the kind's own words, never its message. */
export function apiErrorOf(err) {
  if (err?.name === "ConnectionsError" || err?.name === "UnipileAdapterError") {
    return { code: err.code, message: err.message, field: err.field ?? null };
  }
  if (err?.name === "ConnectorError") {
    return {
      code: ["invalid", "refused", "not-found"].includes(err.code) ? err.code : "unavailable",
      message: ERROR_CODES[err.code] ?? ERROR_CODES.unavailable,
      field: null
    };
  }
  return null;
}
