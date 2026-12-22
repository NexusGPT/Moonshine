/*
   strip(value) returns a copy of a CRM answer without the keys `dateOfBirth`, `civility` and `thumbnail` at ANY depth (objects inside
   lists inside objects), run on every record BEFORE anything is mapped or written, so no column and none of the raw_* columns can hold them.
   It also drops the null character (a database text cannot hold it) and makes every text well formed (a lone surrogate would be refused by
   the database). The input is not changed. */

export const NEVER_STORED = Object.freeze(["dateOfBirth", "civility", "thumbnail"]);
const FORBIDDEN = new Set(NEVER_STORED);

/** @param {unknown} value @returns {unknown} */
export function strip(value) {
  if (typeof value === "string")
    return value.includes("\u0000") ? value.replaceAll("\u0000", "").toWellFormed() : value.toWellFormed();
  if (Array.isArray(value)) return value.map(strip);
  if (value && typeof value === "object") {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const [k, v] of Object.entries(value)) if (!FORBIDDEN.has(k)) out[k] = strip(v);
    return out;
  }
  return value;
}
