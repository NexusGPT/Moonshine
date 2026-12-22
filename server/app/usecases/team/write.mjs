/* Writing helpers of the team part's use cases: a new id, the moment now, one record inserted after
   its contract schema accepts it, and the refusal error. The `tx` argument is the transaction port
   ({ query }) the controller opens; nothing here opens a connection. */

/** @import { Queryable } from "../../db/database.mjs" */
/** @import { JsonValue } from "../../../../src/contracts/types.ts" */
import { randomUUID } from "node:crypto";
import { RECORD_SCHEMAS } from "../../../../src/contracts/index.mjs";
import { wireToColumns } from "../../db/index.mjs";
import { ApiError } from "../../router.mjs";

/** A refusal in the contract's error shape (code, message shown as is, field at fault). */
export const refuse = (
  /** @type {import("../../router.mjs").ErrorCode} */ code,
  /** @type {string} */ message,
  /** @type {string | null} */ field = null
) => new ApiError(code, message, field);

/** A new record id: `<prefix>-<uuid>`. */
export const newId = (/** @type {string} */ prefix) => `${prefix}-${randomUUID()}`;

/** Now as the contract's ISO UTC moment, without milliseconds. */
export const nowIso = (now = new Date()) => now.toISOString().replace(/\.\d{3}Z$/, "Z");

/** The record schemas, seen by what each parses to: `PARSERS[R].parse(row)` is the type of record R.
    @typedef {{ [R in keyof typeof RECORD_SCHEMAS]: import("zod").output<(typeof RECORD_SCHEMAS)[R]> }} Records
    @type {{ [R in keyof typeof RECORD_SCHEMAS]: { parse: (row: unknown) => Records[R] } }} */
const PARSERS = RECORD_SCHEMAS;

/**
 * Insert one record. The row is parsed with its contract schema first (a row the contract refuses is
 * never written); lists and objects go to jsonb as JSON text (DIGEST "Database").
 * @template {keyof Records} R
 * @param {Queryable} tx @param {R} record @param {Record<string, unknown>} row
 * @returns {Promise<Records[R]>}
 */
export async function insertRecord(tx, record, row) {
  const parsed = PARSERS[record].parse(row);
  const { columns, values } = wireToColumns(parsed);
  const sqlValues = values.map(v => (v !== null && typeof v === "object" ? JSON.stringify(v) : v));
  const table = record.replace(/-/g, "_");
  const cols = columns.map(c => `"${c}"`).join(", ");
  const marks = columns.map((_, i) => `$${i + 1}`).join(", ");
  await tx.query(`insert into ${table} (${cols}) values (${marks})`, sqlValues);
  return parsed;
}

/** One change of an action answer (both before and after are required; null is a value). */
export const change = (
  /** @type {string} */ record,
  /** @type {string} */ id,
  /** @type {string} */ field,
  /** @type {JsonValue} */ before,
  /** @type {JsonValue} */ after
) => ({
  record,
  id,
  field,
  before,
  after
});
