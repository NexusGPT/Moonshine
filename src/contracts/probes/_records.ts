// The record probe's source: the tables the database steps create, against the schemas of the contract.
// Meaning: every kind of record the app stores has exactly one schema, and no schema describes a record that does
// not exist. The list of records is what the database steps make (server/app/migrations/sql/*.up.sql, read in name
// order: a table a later step drops or renames counts as its last state), plus the ledger the steps' runner makes
// (server/app/migrations/runner.ts, LEDGER_SQL).
// THE NAMING RULE: a schema key names its table with each "-" written "_" (key 'member-industry' <-> table
// member_industry); no plural form is used. The schemas are the keys of RECORD_SCHEMAS and TECHNICAL_SCHEMAS.
// Every name the rule does not link is in EXCEPTIONS below, by hand, with its reason.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const toTable = (key: string) => key.replace(/-/g, "_");

/** The tables of the steps, in their last state. */
export function stepTables(migrationsDir: string) {
  const tables = new Set<string>();
  const read = (sql: string) => {
    const text = sql.replace(/--.*$/gm, "");
    const re =
      /create\s+table\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?|drop\s+table\s+(?:if\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?|alter\s+table\s+(?:if\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?\s+rename\s+to\s+"?([a-z_][a-z0-9_]*)"?/gi;
    for (const m of text.matchAll(re)) {
      if (m[1]) tables.add(m[1].toLowerCase());
      else if (m[2]) tables.delete(m[2].toLowerCase());
      else {
        tables.delete(m[3].toLowerCase());
        tables.add(m[4].toLowerCase());
      }
    }
  };
  const runner = readFileSync(join(migrationsDir, "runner.ts"), "utf8");
  const ledger = /LEDGER_SQL = `([^`]*)`/.exec(runner);
  if (ledger) read(ledger[1]);
  const sqlDir = join(migrationsDir, "sql");
  for (const f of readdirSync(sqlDir)
    .filter(x => x.endsWith(".up.sql"))
    .sort())
    read(readFileSync(join(sqlDir, f), "utf8"));
  return tables;
}

/* The names the rule does not link. kind:
     'not a record'  a table that is not one of the app's own records (no schema by design)
     'alias'         a schema key that names another key's table (tableOf)
     'view'          a schema key for rows of another table, no table of its own (tableOf)
     'open: no table'      a schema whose table no step makes: a gap, kept visible
     'open: no schema yet' a table no schema describes: a gap, kept visible */
export const EXCEPTIONS = [
  {
    table: "account",
    kind: "not a record",
    reason: "the sign-in library's accounts (step 0008, Better Auth); the library owns its shape"
  },
  { table: "session", kind: "not a record", reason: "the sign-in library's sessions (step 0008)" },
  { table: "user", kind: "not a record", reason: "the sign-in library's users (step 0008)" },
  { table: "verification", kind: "not a record", reason: "the sign-in library's verification tokens (step 0008)" },
  { table: "app_migration", kind: "not a record", reason: "the steps' own bookkeeping (runner.ts LEDGER_SQL)" },
  {
    table: "app_state",
    kind: "not a record",
    reason: "the store of documents by key (step 0007); each document family has its own shape, not one record schema"
  },
  {
    table: "crm_action",
    kind: "not a record",
    reason: "the copy of the CRM (step 0007): rows copied from the CRM connector, not the app's own records"
  },
  { table: "crm_company", kind: "not a record", reason: "the copy of the CRM (step 0007)" },
  { table: "crm_contact", kind: "not a record", reason: "the copy of the CRM (step 0007)" },
  { table: "file_opt_out", kind: "not a record", reason: "the opt-outs an imported file told (step 0011)" },
  { table: "crm_opportunity", kind: "not a record", reason: "the copy of the CRM (step 0007)" },
  {
    table: "crm_person",
    kind: "not a record",
    reason: "the copy of the CRM (step 0007); its row shape is crmPersonSchema, outside RECORD_SCHEMAS"
  },
  { table: "crm_positioning", kind: "not a record", reason: "the copy of the CRM (step 0007)" },
  {
    table: "crm_sync_error",
    kind: "not a record",
    reason: "the copy of the CRM (step 0007): the errors of a copy run"
  },
  { table: "crm_sync_run", kind: "not a record", reason: "the copy of the CRM (step 0007): the copy runs" },
  {
    key: "conversation-message",
    kind: "alias",
    tableOf: "message",
    reason: "the old name of message: one table, one schema (records.ts, invariant 7)"
  },
  {
    key: "connection-test",
    kind: "view",
    tableOf: "connection_event",
    reason: "the rows of connection_event of kind test, a view, no table (records.ts)"
  },
  {
    key: "chat-conversation",
    kind: "open: no table",
    reason: "the chat assistant left; step 0006 leaves its tables out, the schema stays"
  },
  {
    key: "chat-message",
    kind: "open: no table",
    reason: "the chat assistant left; step 0006 leaves its tables out, the schema stays"
  },
  {
    key: "chat-share",
    kind: "open: no table",
    reason: "the chat assistant left; step 0006 leaves its tables out, the schema stays"
  },
  {
    key: "screen-change",
    kind: "open: no table",
    reason: "left with the chat assistant (step 0006 header); the schema stays"
  }
];

/** The check: { tables, schemas, exceptions, open, problems: [...] } */
export function recordCheck({
  tables,
  schemaKeys,
  exceptions = EXCEPTIONS
}: {
  tables: Set<string>;
  schemaKeys: Iterable<string>;
  exceptions?: { table?: string; key?: string; kind: string; reason: string; tableOf?: string }[];
}) {
  const problems = [];
  const keys = [...schemaKeys];
  const byKey = new Map(exceptions.filter(e => e.key).map(e => [e.key, e]));
  const byTable = new Map(exceptions.filter(e => e.table).map(e => [e.table, e]));
  // stale exceptions
  for (const e of exceptions) {
    if (e.table && !tables.has(e.table))
      problems.push(`stale exception: table ${e.table} (${e.kind}) no longer exists`);
    if (e.table && keys.some(k => toTable(k) === e.table))
      problems.push(`stale exception: table ${e.table} now has a schema by the rule`);
    if (e.key && !keys.includes(e.key)) problems.push(`stale exception: schema ${e.key} (${e.kind}) no longer exists`);
    if (e.key && e.tableOf && !tables.has(e.tableOf))
      problems.push(`stale exception: ${e.key} names table ${e.tableOf}, which no longer exists`);
    if (e.key && !e.tableOf && tables.has(toTable(e.key)))
      problems.push(`stale exception: schema ${e.key} now has its table ${toTable(e.key)}`);
  }
  // a schema without a table
  for (const k of keys)
    if (!tables.has(toTable(k)) && !byKey.has(k))
      problems.push(`schema without a table: ${k} (no table ${toTable(k)})`);
  // a table without a schema, and a table with two schemas by the rule
  for (const t of tables) {
    const n = keys.filter(k => toTable(k) === t).length;
    if (n === 0 && !byTable.has(t)) problems.push(`table without a schema: ${t}`);
    if (n > 1) problems.push(`table ${t} has ${n} schemas by the rule`);
  }
  const open = exceptions.filter(e => e.kind.startsWith("open")).length;
  return { tables: tables.size, schemas: keys.length, exceptions: exceptions.length, open, problems };
}
