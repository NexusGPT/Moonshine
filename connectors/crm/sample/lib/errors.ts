import { productName } from "../../../../server/settings/load.ts";
/* The one error the CRM adapter throws. `code` is a code of the contract's error shape
   (docs/CONTRACT.md "Error shape"): `invalid` for a bad input (field set), `not-found` for an
   unknown person or need, `conflict` when another record of the same person was made at the
   same moment, `refused` for an undo after CRM_UNDO_MINUTES, `unavailable` when the store
   does not answer, `internal` for anything else. `message` is safe to show a person; the real
   cause is logged where it happens. The real CRM adapter throws the same class. */

export class CrmAdapterError extends Error {
  code: "invalid" | "not-found" | "conflict" | "refused" | "unavailable" | "internal";
  field: string | null;
  constructor(
    code: "invalid" | "not-found" | "conflict" | "refused" | "unavailable" | "internal",
    message: string,
    { field = null }: { field?: string | null } = {}
  ) {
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
 * @param where the function name, for the log line
 */
export function storeFailure(where: string, e: unknown): CrmAdapterError {
  if (e instanceof CrmAdapterError) return e;
  const err = e !== null && typeof e === "object" ? e : {};
  const code = "code" in err ? err.code : null;
  const pgCode = "pgCode" in err ? err.pgCode : null;
  const message = "message" in err ? err.message : null;
  console.error(`[crm-sample] ${where} failed: ${code ?? "-"} ${pgCode ?? ""} ${message ?? String(e)}`);
  if (code === "unavailable" || code === "not-configured") return new CrmAdapterError("unavailable", UNAVAILABLE_WORDS);
  return new CrmAdapterError("internal", `CRM answered something ${productName()} cannot read.`);
}
