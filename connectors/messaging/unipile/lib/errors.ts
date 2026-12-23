/* The one error the Unipile adapter throws. `code` is a code of the contract's error shape
   (docs/CONTRACT.md "Error shape"): `unavailable` (Unipile unreachable or a setting missing),
   `refused` (a rule of Moonshine or Unipile said no), `forbidden` (an account of another member),
   `invalid` (bad input), `internal` (an answer the adapter cannot read).
   `message` carries the real reason and never a key, a DSN or a sign-in link. */

export class UnipileAdapterError extends Error {
  code: "unavailable" | "refused" | "forbidden" | "invalid" | "internal";
  field: string | null;
  vendorStatus: number | null;
  vendorType: string | null;
  constructor(
    code: "unavailable" | "refused" | "forbidden" | "invalid" | "internal",
    message: string,
    { vendorStatus = null, vendorType = null }: { vendorStatus?: number | null; vendorType?: string | null } = {}
  ) {
    super(message);
    this.name = "UnipileAdapterError";
    this.code = code;
    this.field = null;
    this.vendorStatus = vendorStatus;
    this.vendorType = vendorType;
  }

  /** The contract's ApiError `{ code, message, field }`. */
  toApiError() {
    return { code: this.code, message: this.message, field: this.field };
  }
}

/** The reason in a Unipile error body (`{ title, detail, type, status }`, documented for 400/401/422), or null. */
export function vendorReason(body: Record<string, unknown> | string) {
  if (typeof body === "string") return body.trim() || null;
  if (!body || typeof body !== "object") return null;
  const parts = [body.type, body.title, body.detail].filter(p => typeof p === "string" && p.trim() !== "");
  return parts.length > 0 ? parts.join(": ") : null;
}
