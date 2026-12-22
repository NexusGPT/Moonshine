/* The rows of a state: each one is [record, row], record = a name of RECORD_SCHEMAS (or 'search-job').
   Every row is parsed with its record schema BEFORE any insert; a row the schema refuses, a key the
   schema does not know and an id given twice all stop the load before the database is touched. */

/** @import { Queryable } from "../db/database.mjs" */
/** @typedef {{ id?: string, [key: string]: unknown }} RowValue */
/** @typedef {[string, RowValue]} Row */
/** @typedef {{ table: string, rows: RowValue[] }} PreparedTable */
/** @typedef {{ tables: PreparedTable[], counts: { [table: string]: number } }} Prepared */
import { RECORD_SCHEMAS, TECHNICAL_SCHEMAS } from "../../../src/contracts/records.mjs";
import { snakeKey, needsIdentityKind, IDENTITY_KIND } from "../db/index.mjs";

/** @type {{ [record: string]: import("zod").ZodType<RowValue> | undefined }} */
const SCHEMAS = { ...RECORD_SCHEMAS, ...TECHNICAL_SCHEMAS };
/** Two record names are other names of one table (docs/CONTRACT.md). */
/** @type {{ [record: string]: string | undefined }} */
const TABLE_OF = { "conversation-message": "message", "connection-test": "connection_event" };

export const tableOf = (/** @type {string} */ record) => TABLE_OF[record] ?? record.replaceAll("-", "_");

export class SeedError extends Error {
  constructor(/** @type {string} */ message) {
    super(message);
    this.name = "SeedError";
  }
}

/** One row: a shorthand for the state files. */
/** @type {(record: string, value: RowValue) => Row} */
export const row = (record, value) => [record, value];

/**
 * Parses every row with its schema and groups them per table, parents first (the order the rows
 * were given in, which the state files keep parent before child).
 * @param {Row[]} rows
 * @returns {Prepared}
 */
export function prepareRows(rows) {
  /** @type {Map<string, RowValue[]>} */
  const byTable = new Map();
  const seen = new Set();
  for (const [record, value] of rows) {
    const schema = SCHEMAS[record];
    if (!schema) throw new SeedError(`unknown record "${record}"`);
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new SeedError(
        `row ${record} ${value?.id ?? "(no id)"} refused by its schema: ${first.path.join(".")} ${first.message}`
      );
    }
    const extra = Object.keys(value).filter(k => !(k in parsed.data));
    if (extra.length)
      throw new SeedError(`row ${record} ${value.id} has keys its schema does not know: ${extra.join(", ")}`);
    const table = tableOf(record);
    const key = `${table}:${value.id}`;
    if (seen.has(key)) throw new SeedError(`id given twice: ${key}`);
    seen.add(key);
    let list = byTable.get(table);
    if (!list) byTable.set(table, (list = []));
    list.push(parsed.data);
  }
  const tables = [...byTable].map(([table, list]) => ({ table, rows: list }));
  const counts = Object.fromEntries(tables.map(t => [t.table, t.rows.length]));
  return { tables, counts };
}

/** The Moonshine tables of the database: every table of schema public except the migrations ledger. */
export async function appTables(/** @type {Queryable} */ tx) {
  const r = await tx.query(
    "select tablename from pg_tables where schemaname = 'public' and tablename <> 'app_migration' order by 1"
  );
  return r.rows.map(x => x.tablename);
}

/** jsonb columns per table, read from the live schema (a JS array must reach jsonb as JSON text). */
async function jsonbColumns(/** @type {Queryable} */ tx) {
  const r = await tx.query(
    "select table_name, column_name from information_schema.columns where table_schema = 'public' and data_type = 'jsonb'"
  );
  const out = new Set();
  for (const x of r.rows) out.add(`${x.tableName}.${x.columnName}`);
  return out;
}

const CHUNK = 200;

/**
 * Keeps only the rows whose id is absent from their table (read inside the caller's transaction).
 * Never changes an existing row: a present id is skipped, whatever its content.
 */
export async function onlyMissing(/** @type {Queryable} */ tx, /** @type {Prepared} */ prepared) {
  const tables = [];
  for (const { table, rows } of prepared.tables) {
    const r = await tx.query(`select id from "${table}" where id = any($1::text[])`, [rows.map(x => x.id)]);
    const present = new Set(r.rows.map(x => x.id));
    const missing = rows.filter(x => !present.has(x.id));
    if (missing.length) tables.push({ table, rows: missing });
  }
  return { tables, counts: Object.fromEntries(tables.map(t => [t.table, t.rows.length])) };
}

/** Inserts the prepared tables in order, a few multi-row statements per table. */
export async function insertPrepared(/** @type {Queryable} */ tx, /** @type {Prepared} */ prepared) {
  const known = new Set(await appTables(tx));
  const jsonb = await jsonbColumns(tx);
  for (const { table, rows } of prepared.tables) {
    if (!known.has(table)) throw new SeedError(`table ${table} does not exist: run the migrations first`);
    const keys = Object.keys(rows[0]);
    const columns = keys.map(snakeKey);
    const addKind = needsIdentityKind(columns);
    if (addKind) columns.push("identity_kind");
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      /** @type {unknown[]} */
      const params = [];
      const tuples = chunk.map(value => {
        const marks = keys.map((k, j) => {
          const v = value[k];
          params.push(jsonb.has(`${table}.${columns[j]}`) && v !== null ? JSON.stringify(v) : v);
          return `$${params.length}`;
        });
        if (addKind) {
          params.push(IDENTITY_KIND);
          marks.push(`$${params.length}`);
        }
        return `(${marks.join(", ")})`;
      });
      await tx.query(
        `insert into "${table}" (${columns.map(c => `"${c}"`).join(", ")}) values ${tuples.join(", ")}`,
        params
      );
    }
  }
}
