/* The one error the Nexus adapter throws. Its `code` is a code of the contract's error
   shape (docs/CONTRACT.md "Error shape"): `unavailable` when Nexus cannot be reached or
   a setting is missing, `refused` when Nexus or the tool behind it said no, `internal`
   when Nexus answered something the adapter cannot read. `message` carries the REAL
   reason Nexus gave, never a bare status text. `nexusStatus` and `nexusBody` keep the
   status and the parsed body Nexus sent, for the server log. */

import { isRecord } from "../outside.ts";

export class NexusAdapterError extends Error {
  code: "unavailable" | "refused" | "internal" | "invalid" | "not-found";
  field: string | null;
  nexusStatus: number | null;
  nexusBody: unknown;
  constructor(
    code: "unavailable" | "refused" | "internal" | "invalid" | "not-found",
    message: string,
    { nexusStatus = null, nexusBody = null }: { nexusStatus?: number | null; nexusBody?: unknown } = {}
  ) {
    super(message);
    this.name = "NexusAdapterError";
    this.code = code;
    this.field = null;
    this.nexusStatus = nexusStatus;
    this.nexusBody = nexusBody;
  }

  /** The contract's ApiError `{ code, message, field }`, safe to send to a browser. */
  toApiError() {
    return { code: this.code, message: this.message, field: this.field };
  }
}

/**
 * The reason Nexus gave in an error body (`{ error: { code, message } }`, `{ error, message }`
 * or a plain string), or null when the body holds none.
 */
export function nexusReason(body: unknown) {
  if (typeof body === "string") return body.trim() || null;
  if (!isRecord(body)) return null;
  const err = body.error;
  if (Array.isArray(err)) return JSON.stringify(err);
  if (isRecord(err)) {
    const code = typeof err.code === "string" ? err.code : null;
    const msg = typeof err.message === "string" ? err.message : null;
    if (code && msg) return `${code}: ${msg}`;
    return msg ?? code ?? JSON.stringify(err);
  }
  if (typeof body.message === "string") return typeof err === "string" ? `${err}: ${body.message}` : body.message;
  if (typeof err === "string") return err;
  return null;
}
