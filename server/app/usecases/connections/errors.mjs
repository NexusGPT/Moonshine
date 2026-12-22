/* The error the connections use cases throw: a code of the contract's error shape and a message
   a person can read. The route turns it into `{ error: { code, message, field } }`. */

import { ERROR_CODES, codeOf } from "../../../connectors/errors.mjs";

export class ConnectionsError extends Error {
  /** @param {import("../../router.mjs").ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "ConnectionsError";
    this.code = code;
    this.field = field;
  }
}

/** The words of the error codes, looked up by a code of unknown value. @type {{ [code: string]: string | undefined }} */
const WORDS = ERROR_CODES;

/** An error that carries a code of the contract's error shape: ConnectionsError, or the messaging adapter's own (its codes are a subset). */
/** @param {unknown} err @returns {err is { code: import("../../router.mjs").ErrorCode, message: string, field?: string | null }} */
const carriesContractCode = err =>
  typeof err === "object" &&
  err !== null &&
  "name" in err &&
  (err.name === "ConnectionsError" || err.name === "UnipileAdapterError");

/** A use-case error or an adapter error, as `{ code, message, field }`; anything else is null. A connector's error keeps
    its code where the contract's error shape has it, else unavailable, with the kind's own words, never its message. */
/** @param {unknown} err @returns {{ code: import("../../router.mjs").ErrorCode, message: string, field: string | null } | null} */
export function apiErrorOf(err) {
  if (carriesContractCode(err)) {
    return { code: err.code, message: err.message, field: err.field ?? null };
  }
  if (typeof err === "object" && err !== null && "name" in err && err.name === "ConnectorError") {
    const code = codeOf(err);
    return {
      code: code === "invalid" || code === "refused" || code === "not-found" ? code : "unavailable",
      message: (typeof code === "string" ? WORDS[code] : undefined) ?? ERROR_CODES.unavailable,
      field: null
    };
  }
  return null;
}
