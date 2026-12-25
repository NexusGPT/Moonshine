/* What the copy of the CRM holds, for the list of clients and the page of one. How it stands is followed by listCopy (list-empty.ts). */
import { O01COPY } from "../copy.ts";
import type { CopyStatus } from "../people/types.ts";

export type Status = CopyStatus & { logos?: { found: number; none: number; unknown: number } };
export const copy: { st: Status | null } = { st: null };

export async function read() {
  const s: Status | null = await O01COPY.status();
  if (s && (s.available !== false || !copy.st)) copy.st = s;
}
