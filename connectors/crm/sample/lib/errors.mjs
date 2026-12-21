import { productName } from "../../../../server/settings/load.mjs";
/* The one error the CRM adapter throws. `code` is a code of the contract's error shape
   (docs/CONTRACT.md "Error shape"): `invalid` for a bad input (field set), `not-found` for an
   unknown person or need, `conflict` when another record of the same person was made at the
   same moment, `refused` for an undo after CRM_UNDO_MINUTES, `unavailable` when the store
   does not answer, `internal` for anything else. `message` is safe to show a person; the real
   cause is logged where it happens. The real CRM adapter throws the same class. */

export class CrmAdapterError extends Error {
  /** @param {'invalid'|'not-found'|'conflict'|'refused'|'unavailable'|'internal'} code @param {string} message @param {{ field?: string|null }} [options] */
  constructor(code, message, { field = null } = {}) {
    super(message);
    this.name = "CrmAdapterError";
    this.code = code;
    this.field = field;
  }

  /** The contract's ApiError `{ code, message, field }`, safe to send to a browser. */
  toApiError() {
    return { code: this.code, message: this.message, field: this.field };
  }
}

/** The words a person reads when the store does not answer (JOURNEYS J5.2, J21.9). */
export const UNAVAILABLE_WORDS = "CRM did not answer. Kept here, retry later.";

/**
 * Turns a database failure into a CrmAdapterError after logging its real message.
 * An adapter error passes through unchanged.
 * @param {string} where the function name, for the log line
 * @param {unknown} e
 * @returns {CrmAdapterError}
 */
export function storeFailure(where, e) {
  if (e instanceof CrmAdapterError) return e;
  const err = /** @type {{ code?: string, pgCode?: string, message?: string }} */ (e ?? {});
  console.error(`[crm-sample] ${where} failed: ${err.code ?? "-"} ${err.pgCode ?? ""} ${err.message ?? String(e)}`);
  if (err.code === "unavailable" || err.code === "not-configured")
    return new CrmAdapterError("unavailable", UNAVAILABLE_WORDS);
  return new CrmAdapterError("internal", `CRM answered something ${productName()} cannot read.`);
}
