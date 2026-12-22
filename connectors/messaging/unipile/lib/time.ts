/* A vendor time → the contract's moment (ISO 8601 UTC with Z). An unreadable time is `internal`. */

import { UnipileAdapterError } from "./errors.ts";

export function toIsoTime(value: unknown) {
  const ms = Date.parse(String(value));
  if (Number.isNaN(ms))
    throw new UnipileAdapterError(
      "internal",
      `Unipile answered a time that cannot be read: ${String(value).slice(0, 40)}`
    );
  return new Date(ms).toISOString();
}
