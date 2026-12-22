/* The one error the Unipile adapter throws. `code` is a code of the contract's error shape
   (docs/CONTRACT.md "Error shape"): `unavailable` (Unipile unreachable or a setting missing),
   `refused` (a rule of Moonshine or Unipile said no), `forbidden` (an account of another member),
   `invalid` (bad input), `internal` (an answer the adapter cannot read).
   `message` carries the real reason and never a key, a DSN or a sign-in link. */

export class UnipileAdapterError extends Error {
  /** @param {'unavailable'|'refused'|'forbidden'|'invalid'|'internal'} code @param {string} message
      @param {{ vendorStatus?: number | null, vendorType?: string | null }} [vendor] */
  constructor(code, message, { vendorStatus = null, vendorType = null } = {}) {
    super(message);
    this.name = "UnipileAdapterError";
    this.code = code;
    /** @type {string | null} */
    this.field = null;
    this.vendorStatus = vendorStatus;
    this.vendorType = vendorType;
  }

  /** The contract's ApiError `{ code, message, field }`. */
  toApiError() {
    return { code: this.code, message: this.message, field: this.field };
  }
}

/** The reason in a Unipile error body (`{ title, detail, type, status }`, documented for 400/401/422), or null.
    @param {Record<string, unknown> | string} body */
export function vendorReason(body) {
  if (typeof body === "string") return body.trim() || null;
  if (!body || typeof body !== "object") return null;
  const parts = [body.type, body.title, body.detail].filter(p => typeof p === "string" && p.trim() !== "");
  return parts.length > 0 ? parts.join(": ") : null;
}
