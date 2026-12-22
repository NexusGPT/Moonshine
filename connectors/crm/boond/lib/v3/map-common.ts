/* Shared pieces of the v3 maps. A value CRM does not give is null, never an invented value. */

import { CrmAdapterError } from "../../../sample/lib/errors.ts";
import { productName } from "../../../../../server/settings/load.ts";

/** A row of the CRM tool's answer (JSON:API): what the connector reads of it, the attribute values as the CRM wrote them. */
export type Row = {
  id: string | number;
  type?: string;
  attributes: { [name: string]: unknown };
  relationships?: { [rel: string]: { data?: { id: string | number; type?: string } | null } | undefined };
};

export const UNREADABLE = `CRM answered something ${productName()} cannot read.`;

/** A text, trimmed, or null when empty or not a text. */
export const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** "YYYY-MM-DD" from a CRM time or day text (the day as CRM wrote it), or null. */
export const isoDay = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v.slice(0, 10)))
    ? v.slice(0, 10)
    : null;

/** The row of `included` a relationship points to, or null. */
export function related(row: Row | null | undefined, rel: string, included: unknown): Row | null {
  const ref = row?.relationships?.[rel]?.data;
  if (!ref || typeof ref !== "object") return null;
  return (
    (Array.isArray(included) ? included : []).find(i => i && String(i.id) === String(ref.id) && i.type === ref.type) ??
    null
  );
}

/** The name of an included row: `name`, else first name and last name. */
export function nameOf(row: Row | null | undefined): string | null {
  const a = row?.attributes;
  if (!a) return null;
  return text(a.name) ?? text(`${text(a.firstName) ?? ""} ${text(a.lastName) ?? ""}`);
}

const isRow = (row: unknown): row is Row =>
  !!row &&
  typeof row === "object" &&
  "id" in row &&
  row.id !== undefined &&
  row.id !== null &&
  String(row.id) !== "" &&
  "attributes" in row &&
  !!row.attributes &&
  typeof row.attributes === "object";

/** The row checked: an object with an id and attributes, else `internal` (never a half row). */
export function checked(row: unknown, what: string) {
  if (!isRow(row)) {
    console.error(`[crm:v3] a ${what} row has no id or no attributes`);
    throw new CrmAdapterError("internal", UNREADABLE);
  }
  return row;
}

/** A list answer's data checked as a list. */
export function listOf(data: unknown, what: string): unknown[] {
  if (!Array.isArray(data)) {
    console.error(`[crm:v3] the ${what} answer is not a list`);
    throw new CrmAdapterError("internal", UNREADABLE);
  }
  return data;
}

/** meta.totals.rows as a number, else the row count. */
export const totalOf = (meta: { totals?: { rows?: unknown } } | null | undefined, rows: unknown[]) => {
  const n = Number(meta?.totals?.rows);
  return Number.isFinite(n) ? n : rows.length;
};
