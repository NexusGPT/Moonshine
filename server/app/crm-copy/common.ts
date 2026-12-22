/* Small shared pieces of the mappers. A value CRM does not give is null, never an invented value. */

/** A value of nested JSON that can be read by key. */
export const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object";

/**
 * The value at a path of nested JSON, undefined when a step is not there. A record of the CRM is outside data: every
 * value read from it stays unknown until one of the readers below takes it.
 */
export const at = (v: unknown, ...path: string[]) => path.reduce((o, key) => (isObject(o) ? o[key] : undefined), v);

/** A text, trimmed, or null when empty or not a text (numbers are written as text). */
export const text = (v: unknown) => {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

/** A whole number inside the database's integer range, or null. */
export const int = (v: unknown) => {
  if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) && Math.abs(n) <= 2147483647 ? Math.trunc(n) : null;
};

const TS = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/;
/** An ISO time ("2026-03-02T09:00:00.000Z") from a CRM time text ("2026-03-02T10:00:00+0100"), or null. */
export const isoTs = (v: unknown) => {
  if (typeof v !== "string") return null;
  const m = TS.exec(v.trim());
  if (!m) return null;
  let tz = m[3] ?? "Z";
  if (tz !== "Z") {
    const d = tz.replace(":", "");
    tz = `${d.slice(0, 3)}:${d.length > 3 ? d.slice(3, 5) : "00"}`;
  }
  const t = Date.parse(`${m[1]}T${m[2].length === 5 ? `${m[2]}:00` : m[2]}${tz}`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

/** "YYYY-MM-DD" from a CRM day or time text, or null when it is not a real day. */
export const isoDay = (v: unknown) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(v)) return null;
  const d = v.slice(0, 10);
  return Number.isNaN(Date.parse(d)) || new Date(Date.parse(d)).toISOString().slice(0, 10) !== d ? null : d;
};

/** The CRM number of a row, or an error (a row with no id is refused, never stored). */
export function idOf(row: unknown) {
  const id = text(at(row, "id"));
  if (!id) throw new Error("no-id");
  return id;
}

/** The attributes of a row (an object), or {}. */
export const attrsOf = (row: unknown): Record<string, unknown> => {
  const a = at(row, "attributes");
  return isObject(a) ? a : {};
};

/** The id a relationship points to (as text), or null. */
export const relId = (row: unknown, rel: string) => text(at(row, "relationships", rel, "data", "id"));

/** The type a relationship points to, or null. */
export const relType = (row: unknown, rel: string) => text(at(row, "relationships", rel, "data", "type"));

/** Lower case, no accents, single spaces: "Élodie  Çelik" -> "elodie celik". */
export const plain = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** A list kept as a list (an array of anything), else []. */
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The texts of a list, trimmed, with no empty and no repeat. */
export const texts = (v: unknown) => [
  ...new Set(
    arr(v)
      .map(text)
      .filter(t => t !== null)
  )
];
