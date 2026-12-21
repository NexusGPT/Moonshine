/* Shared pieces of the v3 maps. A value CRM does not give is null, never an invented value. */

import { CrmAdapterError } from "../../../sample/lib/errors.mjs";
import { productName } from "../../../../../server/settings/load.mjs";

export const UNREADABLE = `CRM answered something ${productName()} cannot read.`;

/** A text, trimmed, or null when empty or not a text. */
export const text = v => (typeof v === "string" && v.trim() ? v.trim() : null);

/** "YYYY-MM-DD" from a CRM time or day text (the day as CRM wrote it), or null. */
export const isoDay = v =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v.slice(0, 10)))
    ? v.slice(0, 10)
    : null;

/** The row of `included` a relationship points to, or null. */
export function related(row, rel, included) {
  const ref = row?.relationships?.[rel]?.data;
  if (!ref || typeof ref !== "object") return null;
  return (
    (Array.isArray(included) ? included : []).find(i => i && String(i.id) === String(ref.id) && i.type === ref.type) ??
    null
  );
}

/** The name of an included row: `name`, else first name and last name. */
export function nameOf(row) {
  const a = row?.attributes;
  if (!a) return null;
  return text(a.name) ?? text(`${text(a.firstName) ?? ""} ${text(a.lastName) ?? ""}`);
}

/** The row checked: an object with an id and attributes, else `internal` (never a half row). */
export function checked(row, what) {
  if (
    !row ||
    typeof row !== "object" ||
    row.id === undefined ||
    row.id === null ||
    String(row.id) === "" ||
    !row.attributes ||
    typeof row.attributes !== "object"
  ) {
    console.error(`[crm:v3] a ${what} row has no id or no attributes`);
    throw new CrmAdapterError("internal", UNREADABLE);
  }
  return row;
}

/** A list answer's data checked as a list. */
export function listOf(data, what) {
  if (!Array.isArray(data)) {
    console.error(`[crm:v3] the ${what} answer is not a list`);
    throw new CrmAdapterError("internal", UNREADABLE);
  }
  return data;
}

/** meta.totals.rows as a number, else the row count. */
export const totalOf = (meta, rows) =>
  Number.isFinite(Number(meta?.totals?.rows)) ? Number(meta.totals.rows) : rows.length;
