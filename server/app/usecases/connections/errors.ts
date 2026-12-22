/* The error the connections use cases throw: a code of the contract's error shape and a message
   a person can read. The route turns it into `{ error: { code, message, field } }`. */

import { ERROR_CODES, codeOf } from "../../../connectors/errors.ts";

export class ConnectionsError extends Error {
  code: import("../../router.ts").ErrorCode;
  field: string | null;
  constructor(code: import("../../router.ts").ErrorCode, message: string, field: string | null = null) {
    super(message);
    this.name = "ConnectionsError";
    this.code = code;
    this.field = field;
  }
}

/** The words of the error codes, looked up by a code of unknown value. */
const WORDS: { [code: string]: string | undefined } = ERROR_CODES;

/** An error that carries a code of the contract's error shape: ConnectionsError, or the messaging adapter's own (its codes are a subset). */
const carriesContractCode = (
  err: unknown
): err is { code: import("../../router.ts").ErrorCode; message: string; field?: string | null } =>
  typeof err === "object" &&
  err !== null &&
  "name" in err &&
  (err.name === "ConnectionsError" || err.name === "UnipileAdapterError");

/** A use-case error or an adapter error, as `{ code, message, field }`; anything else is null. A connector's error keeps
    its code where the contract's error shape has it, else unavailable, with the kind's own words, never its message. */
export function apiErrorOf(
  err: unknown
): { code: import("../../router.ts").ErrorCode; message: string; field: string | null } | null {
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
