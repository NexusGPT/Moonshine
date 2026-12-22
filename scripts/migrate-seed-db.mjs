#!/usr/bin/env node
/* Moves a database built by the seed app's migrations to the neutral names of docs/RENAME-MAP.md part B:
   tables, columns, constraint and index names, check values, state keys and role values. Run once per seed database.
   It holds no data; its tests run on invented data only (server/app/migrations/fixtures/).

   Usage (DATABASE_URL names the database; a host other than 127.0.0.1 / localhost is refused unless
   APP_MIGRATE_ALLOW_REMOTE=1):
     node scripts/migrate-seed-db.mjs --old-crm-word <word> --old-role-word <word> --dry-run   one count per table, changes nothing
     node scripts/migrate-seed-db.mjs --old-crm-word <word> --old-role-word <word>             the move, in one transaction
     node scripts/migrate-seed-db.mjs --schema-diff    prints nothing when the moved schema equals the neutral migrations' schema
     node scripts/migrate-seed-db.mjs --down           reverses every move step, in one transaction
     node scripts/migrate-seed-db.mjs --help           prints this usage

   The two old words (the CRM product's name and the seed's role word) come in as arguments: this file holds neither.
   Every step of the move is written to the table seed_move.step, in order, with what it replaced; `--down` undoes the
   steps in the reverse order and then drops the schema seed_move. The three chat tables and screen_change (the changes
   the chat assistant applied to a screen) leave the public schema for seed_move (the chat assistant is not carried);
   `--down` brings them back. State keys: the old words as in part B26, and x.pdlraw.<id> -> x.people-raw.<id>
   (docs/DATA-MAP.md); a new key that exists already stops the move before any change. A second run finds nothing to change.
   Schema seed_move stays after a successful move (--down needs it); once sure, remove it by hand: psql "$DATABASE_URL" -c 'drop schema seed_move cascade'
   The Postgres driver is loaded with require, so NODE_PATH can point at an installed copy. Names printed are the new
   ones only; the connection string is never printed.
   Exit codes: 0 ok (schema diff: equal) · 1 a refusal, a failure or a schema difference · 2 bad usage or a refused target. */

import { createRequire } from "node:module";
import { checkTarget, listScripts, MigrationError, LEDGER_SQL } from "../server/app/migrations/runner.mjs";

const pg = createRequire(import.meta.url)("pg");

const BACKUP = "seed_move";
const REF = "schema_diff_ref";
const LOCK_KEY = 4_810_202_613;
const LEFT_OUT_TABLES = ["chat_conversation", "chat_message", "chat_share", "screen_change"];
const RAW_OLD = "x.pdlraw.";
const RAW_NEW = "x.people-raw.";
const HELP = `Moves a seed database to the neutral names (docs/RENAME-MAP.md part B). DATABASE_URL names the database.
  node scripts/migrate-seed-db.mjs --old-crm-word <word> --old-role-word <word> --dry-run   one count per table, changes nothing
  node scripts/migrate-seed-db.mjs --old-crm-word <word> --old-role-word <word>             the move, in one transaction
  node scripts/migrate-seed-db.mjs --schema-diff    prints nothing when the moved schema equals the neutral migrations' schema
  node scripts/migrate-seed-db.mjs --down           reverses every move step, in one transaction
Schema seed_move stays after a successful move (--down needs it); once sure, remove it by hand: psql "$DATABASE_URL" -c 'drop schema seed_move cascade'`;
const EXACT_TABLES = { atlas_state: "app_state", atlas_migration: "app_migration" };
const LEDGER = "app_migration";
const STAGE_TABLE = "pipeline_entry";
const DOCS_SCRIPT = "0007_documents_crm_copy";

/** @typedef {{ query: <R = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<{ rows: R[], rowCount: number | null }> }} Db */
/** @typedef {{ mode: string, crm?: string, role?: string }} Args */
/** @typedef {{ [kind: string]: number }} StepCounts */
/** @typedef {{ [key: string]: Json }} JsonObject */
/** @typedef {Array<Json>} JsonArray */
/** @typedef {string | number | boolean | null | JsonObject | JsonArray} Json */
/** @typedef {{ t: string, c: string }} ColumnRow */
/** @typedef {{ t: string, name: string, type: string, def: string, cols: string[] }} ConstraintRow */
/** @typedef {{ name: string, t: string, def: string, owned: boolean }} IndexRow */
/** @typedef {{ id: string, name: string, checksum: string, applied_at: string }} LedgerRow */
/** What a step wrote into seed_move.step, by its kind: what --down needs to undo it.
    @typedef {{ kind: "rename_table", info: { old: string, new: string } }
      | { kind: "rename_column", info: { table: string, old: string, new: string } }
      | { kind: "rename_constraint", info: { table: string, old: string, new: string } }
      | { kind: "rename_index", info: { old: string, new: string } }
      | { kind: "add_column", info: { table: string, column: string } }
      | { kind: "add_constraint", info: { table: string, name: string } }
      | { kind: "drop_constraint", info: { table: string, name: string, def: string } }
      | { kind: "create_index", info: { name: string } }
      | { kind: "drop_index", info: { name: string, def: string } }
      | { kind: "update_row", info: { table: string, column: string, id: string | number, old: unknown, json?: boolean } }
      | { kind: "state_row", info: { old_key: string, new_key: string, old_value: unknown } }
      | { kind: "create_table", info: { table: string } }
      | { kind: "create_extension", info: { name: string } }
      | { kind: "set_schema", info: { table: string } }
      | { kind: "ledger", info: { rows: LedgerRow[] } }} Step */

const q = (/** @type {string} */ name) => `"${String(name).replaceAll('"', '""')}"`;
const lit = (/** @type {string | null} */ s) => `'${String(s).replaceAll("'", "''")}'`;

export function parseArgs(/** @type {string[]} */ argv) {
  /** @type {Args} */
  const o = { mode: "move" };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--help") o.mode = "help";
    else if (a === "--dry-run") o.mode = "dry-run";
    else if (a === "--schema-diff") o.mode = "schema-diff";
    else if (a === "--down") o.mode = "down";
    else if (a === "--old-crm-word" || a === "--old-role-word") {
      const v = argv[i + 1];
      if (!v || v.startsWith("--")) throw new MigrationError(`${a} needs a value`, 2);
      if (!/^[a-z][a-z0-9]{1,39}$/i.test(v))
        throw new MigrationError(`${a}: letters and digits only (value not printed)`, 2);
      o[a === "--old-crm-word" ? "crm" : "role"] = v.toLowerCase();
      i += 1;
    } else throw new MigrationError(`unknown argument ${a.startsWith("--") ? a : "(a value)"}`, 2);
  }
  if ((o.mode === "move" || o.mode === "dry-run") && (!o.crm || !o.role))
    throw new MigrationError("--old-crm-word and --old-role-word are both needed", 2);
  if (o.crm && o.crm === o.role) throw new MigrationError("the two old words must differ", 2);
  return o;
}

/** The rename rules of part B, built from the two old words. */
/** @param {string} crm @param {string} role */
export function renamer(crm, role) {
  const title = crm[0].toUpperCase() + crm.slice(1);
  const swapToken = (/** @type {string} */ t) =>
    t.toLowerCase() === crm ? "crm" : t.toLowerCase() === role ? "member" : t;
  const holds = (/** @type {string} */ s) =>
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .some(t => t === crm || t === role);
  return {
    holds,
    // B1-B18: a name whose `_`-separated part is an old word takes `crm` / `member` there; the two seed tables of
    // EXACT_TABLES take their new name, also at the head of their constraint and index names (`<table>_pkey`).
    name: (/** @type {string} */ n) => {
      for (const [o, to] of Object.entries(EXACT_TABLES)) {
        if (n === o) return to;
        if (n.startsWith(`${o}_`)) return to + n.slice(o.length);
      }
      return n.split("_").map(swapToken).join("_");
    },
    // B26: a state key whose `.`, `-`, `_`, `:` or `/` separated part is an old word.
    key: (/** @type {string} */ k) => {
      const n = holds(k)
        ? k
            .split(/([.\-_:/@])/)
            .map((t, i) => (i % 2 ? t : swapToken(t)))
            .join("")
        : k;
      return n.startsWith(RAW_OLD) ? RAW_NEW + n.slice(RAW_OLD.length) : n;
    },
    // B22-B24 and the source kind value: the check values that hold an old word.
    value: (/** @type {string} */ v) => {
      if (v === `In ${title}`) return "In the CRM";
      if (v.toLowerCase() === crm) return "CRM";
      if (v === role) return "member";
      if (v === `senior_${role}`) return "senior_member";
      return null;
    },
    // B25: role values of the stored documents (an object field named `role`).
    role: (/** @type {string} */ v) => (v === role ? "member" : v === `senior_${role}` ? "senior_member" : null)
  };
}

/* ---------------- catalog reads ---------------- */

/** @param {Db} db @param {string} schema @returns {Promise<string[]>} */
async function tablesOf(db, schema) {
  /** @type {{ rows: { t: string }[] }} */
  const r = await db.query(
    `select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = $1 and c.relkind in ('r', 'p') order by 1`,
    [schema]
  );
  return r.rows.map(x => x.t);
}
/** @param {Db} db @param {string} schema @returns {Promise<ColumnRow[]>} */
async function columnsOf(db, schema) {
  /** @type {{ rows: ColumnRow[] }} */
  const r = await db.query(
    `select table_name as t, column_name as c from information_schema.columns
    where table_schema = $1 order by 1, 2`,
    [schema]
  );
  return r.rows;
}
/** @param {Db} db @param {string} schema @returns {Promise<ConstraintRow[]>} */
async function constraintsOf(db, schema) {
  /** @type {{ rows: ConstraintRow[] }} */
  const r = await db.query(
    `select t.relname as t, con.conname as name, con.contype as type, pg_get_constraintdef(con.oid) as def,
      array(select a.attname from unnest(con.conkey) k join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k)::text[] as cols
    from pg_constraint con join pg_class t on t.oid = con.conrelid join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = $1 order by 1, 2`,
    [schema]
  );
  return r.rows;
}
/** @param {Db} db @param {string} schema @returns {Promise<IndexRow[]>} */
async function indexesOf(db, schema) {
  /** @type {{ rows: IndexRow[] }} */
  const r = await db.query(
    `select i.relname as name, t.relname as t, pg_get_indexdef(i.oid) as def,
      exists (select 1 from pg_constraint con where con.conindid = i.oid) as owned
    from pg_index x join pg_class i on i.oid = x.indexrelid join pg_class t on t.oid = x.indrelid
    join pg_namespace n on n.oid = i.relnamespace where n.nspname = $1 order by 1`,
    [schema]
  );
  return r.rows;
}
/** @param {Db} db @param {string} schema @param {string} table @returns {Promise<boolean>} */
const exists = async (db, schema, table) => {
  /** @type {{ rows: { ok: boolean }[] }} */
  const r = await db.query("select to_regclass($1) is not null as ok", [`${q(schema)}.${q(table)}`]);
  return r.rows[0].ok;
};

/* ---------------- the step log ---------------- */

/** @param {Db} db @param {StepCounts} counts */
function logger(db, counts) {
  return async (/** @type {string} */ kind, /** @type {{ [field: string]: unknown }} */ info) => {
    await db.query(`insert into ${BACKUP}.step (kind, info) values ($1, $2)`, [kind, JSON.stringify(info)]);
    counts[kind] = (counts[kind] ?? 0) + 1;
  };
}

/* ---------------- the move ---------------- */

/** @param {Db} db @param {{ crm: string, role: string }} words */
async function move(db, words) {
  const R = renamer(words.crm, words.role);
  /** @type {StepCounts} */
  const counts = {};
  /** @type {Map<string, number>} */
  const changedRows = new Map(); // table (new name) -> rows changed
  const bump = (/** @type {string} */ t, n = 1) => changedRows.set(t, (changedRows.get(t) ?? 0) + n);

  const ledgerOld = await exists(db, "public", "atlas_migration");
  const ledgerNew = await exists(db, "public", LEDGER);
  if (!ledgerOld && !ledgerNew)
    throw new MigrationError("refused: no migration ledger: this database was not built by the seed's migrations");
  if (ledgerOld) {
    /** @type {{ rows: { id: string }[] }} */
    const idRows = await db.query("select id from atlas_migration order by id");
    const ids = idRows.rows.map(x => x.id);
    const want = ["0001", "0002", "0003", "0004", "0005", "0006"];
    if (want.some(id => !ids.includes(id)))
      throw new MigrationError(
        `refused: the seed's six scripts are not all applied (${ids.length} of 6); run the seed's migrations first`
      );
  }

  // A state key whose new name exists already (or that two old keys would share) stops the move before any change.
  const stateTable = (await exists(db, "public", "app_state"))
    ? "app_state"
    : (await exists(db, "public", "atlas_state"))
      ? "atlas_state"
      : null;
  if (stateTable) {
    /** @type {{ rows: { key: string }[] }} */
    const keyRows = await db.query(`select key from public.${q(stateTable)} order by key`);
    const keys = keyRows.rows.map(x => x.key);
    /** @type {[string, string][]} */
    const renamedKeys = keys.map(k => [k, R.key(k)]);
    const moving = new Map(renamedKeys.filter(([k, n]) => k !== n));
    const staying = new Set(keys.filter(k => !moving.has(k)));
    /** @type {Map<string, string>} */
    const taken = new Map();
    for (const [k, n] of moving) {
      if (staying.has(n))
        throw new MigrationError(
          `refused: the state key ${k} would become ${n}, which exists already; nothing was changed`
        );
      if (taken.has(n))
        throw new MigrationError(
          `refused: the state keys ${taken.get(n)} and ${k} would both become ${n}; nothing was changed`
        );
      taken.set(n, k);
    }
  }

  await db.query(`create schema if not exists ${BACKUP}`);
  await db.query(
    `create table if not exists ${BACKUP}.step (seq bigserial primary key, kind text not null, info jsonb not null, at timestamptz not null default now())`
  );
  const log = logger(db, counts);

  // 1. The chat tables and screen_change leave the public schema (kept in seed_move for --down).
  /** @type {string[]} */
  const left = [];
  for (const t of LEFT_OUT_TABLES) {
    if (await exists(db, "public", t)) {
      await db.query(`alter table public.${q(t)} set schema ${BACKUP}`);
      await log("set_schema", { table: t, from: "public", to: BACKUP });
    }
    if (await exists(db, BACKUP, t)) left.push(t);
  }

  // 2. Tables (B1-B9, B12, B13, B16, B17, and the ledger).
  for (const t of await tablesOf(db, "public")) {
    const n = R.name(t);
    if (n === t) continue;
    if (await exists(db, "public", n))
      throw new MigrationError(`refused: table ${n} exists already; nothing was changed`);
    await db.query(`alter table public.${q(t)} rename to ${q(n)}`);
    await log("rename_table", { old: t, new: n });
  }

  // 3. Columns (B10, B15, the CRM copy's dates), then the named ones (B14, B19, B20, B21).
  for (const { t, c } of await columnsOf(db, "public")) {
    const n = R.name(c);
    if (n === c) continue;
    await db.query(`alter table public.${q(t)} rename column ${q(c)} to ${q(n)}`);
    await log("rename_column", { table: t, old: c, new: n });
  }
  /** @type {[string, (c: string) => boolean, string][]} */
  const NAMED = [
    ["member", c => c === "nexus_identity", "identity"],
    ["message", c => c === "unipile_id", "provider_message_id"],
    ["connection", c => c === "unipile_account_id", "provider_account_id"],
    ["client", c => /^client_of_[a-z0-9]+$/.test(c), "own_client"]
  ];
  for (const [table, match, to] of NAMED) {
    for (const { t, c } of await columnsOf(db, "public")) {
      if (t !== table || !match(c)) continue;
      await db.query(`alter table public.${q(t)} rename column ${q(c)} to ${q(to)}`);
      await log("rename_column", { table: t, old: c, new: to });
    }
  }

  // 4. Constraint names (B11, B18), then the index names that no constraint owns.
  /** @type {{ [name: string]: string }} */
  const NAMED_CON = { member_nexus_identity_filled: "member_identity_filled" };
  for (const con of await constraintsOf(db, "public")) {
    let n = R.name(con.name);
    n = NAMED_CON[n] ?? n;
    if (n === con.name) continue;
    await db.query(`alter table public.${q(con.t)} rename constraint ${q(con.name)} to ${q(n)}`);
    await log("rename_constraint", { table: con.t, old: con.name, new: n });
  }
  /** @type {{ [name: string]: string }} */
  const NAMED_IDX = {
    message_connection_unipile_key: "message_connection_provider_message_id_key",
    connection_unipile_account_id_idx: "connection_provider_account_id_idx"
  };
  for (const ix of await indexesOf(db, "public")) {
    if (ix.owned) continue;
    let n = R.name(ix.name);
    n = NAMED_IDX[n] ?? n;
    if (n === ix.name) continue;
    await db.query(`alter index public.${q(ix.name)} rename to ${q(n)}`);
    await log("rename_index", { old: ix.name, new: n });
  }

  // 5. B14: identity_kind beside identity; the unique key covers both.
  const memberCols = (await columnsOf(db, "public")).filter(x => x.t === "member").map(x => x.c);
  if (memberCols.includes("identity") && !memberCols.includes("identity_kind")) {
    await db.query("alter table public.member add column identity_kind text");
    await log("add_column", { table: "member", column: "identity_kind" });
    const r = await db.query("update public.member set identity_kind = 'nexus'");
    bump("member", r.rowCount ?? 0);
    await db.query("alter table public.member alter column identity_kind set not null");
    await db.query(
      "alter table public.member add constraint member_identity_kind_filled check (btrim(identity_kind) <> '')"
    );
    await log("add_constraint", { table: "member", name: "member_identity_kind_filled" });
  }
  const oldKey = (await indexesOf(db, "public")).find(x => x.name === "member_nexus_identity_key");
  if (oldKey) {
    await db.query(`drop index public.${q(oldKey.name)}`);
    await log("drop_index", { name: oldKey.name, def: oldKey.def });
  }
  if (
    !(await indexesOf(db, "public")).some(x => x.name === "member_identity_key") &&
    (await exists(db, "public", "member"))
  ) {
    await db.query("create unique index member_identity_key on public.member (identity_kind, identity)");
    await log("create_index", { name: "member_identity_key" });
  }

  // 6. Check values (B22-B24, the source kind value): the check is replaced, the rows follow, each row logged.
  for (const con of await constraintsOf(db, "public")) {
    if (con.type !== "c") continue;
    const literals = [...con.def.matchAll(/'((?:[^']|'')*)'/g)].map(m => m[1].replaceAll("''", "'"));
    const old = literals.filter(v => R.holds(v));
    if (!old.length) continue;
    const pairs = old.map(v => [v, R.value(v)]);
    const unknown = pairs.filter(([, n]) => n === null);
    if (unknown.length)
      throw new MigrationError(
        `refused: check ${con.name} of ${con.t} holds a value with an old word that part B does not rename; nothing was changed`
      );
    let def = con.def;
    for (const [v, n] of pairs) def = def.split(lit(v)).join(lit(n));
    await db.query(`alter table public.${q(con.t)} drop constraint ${q(con.name)}`);
    await log("drop_constraint", { table: con.t, name: con.name, def: con.def });
    for (const col of con.cols) {
      for (const [v, n] of pairs) {
        /** @type {{ rows: { id: string | number }[] }} */
        const idsOf = await db.query(`select id from public.${q(con.t)} where ${q(col)} = $1 order by id`, [v]);
        const rows = idsOf.rows;
        for (const { id } of rows) {
          await db.query(`update public.${q(con.t)} set ${q(col)} = $1 where id = $2`, [n, id]);
          await log("update_row", { table: con.t, column: col, id, old: v });
          bump(con.t);
        }
      }
    }
    await db.query(`alter table public.${q(con.t)} add constraint ${q(con.name)} ${def}`);
    await log("add_constraint", { table: con.t, name: con.name });
  }
  // The stage dates of a pipeline entry are keyed by stage: the key follows the stage value (B22).
  if (await exists(db, "public", STAGE_TABLE)) {
    /** @type {{ rows: { id: string | number, stage_dates: { [stage: string]: unknown } | null }[] }} */
    const stageRows = await db.query(`select id, stage_dates from public.${STAGE_TABLE} order by id`);
    const rows = stageRows.rows;
    for (const { id, stage_dates: sd } of rows) {
      if (!sd || typeof sd !== "object") continue;
      const keys = Object.keys(sd);
      if (!keys.some(k => R.holds(k) && R.value(k))) continue;
      const next = Object.fromEntries(keys.map(k => [R.holds(k) && R.value(k) ? R.value(k) : k, sd[k]]));
      await db.query(`update public.${STAGE_TABLE} set stage_dates = $1 where id = $2`, [JSON.stringify(next), id]);
      await log("update_row", { table: STAGE_TABLE, column: "stage_dates", id, old: sd, json: true });
      bump(STAGE_TABLE);
    }
  }

  // 7. State keys (B26) and role values (B25) of the stored documents.
  if (await exists(db, "public", "app_state")) {
    /** @type {{ rows: { key: string, value: Json }[] }} */
    const stateRows = await db.query("select key, value from public.app_state order by key");
    const rows = stateRows.rows;
    for (const { key, value } of rows) {
      const nextKey = R.key(key);
      let roles = 0;
      /** @param {Json} v @returns {Json} */
      const walk = v => {
        if (Array.isArray(v)) return v.map(walk);
        if (v && typeof v === "object") {
          return Object.fromEntries(
            Object.entries(v).map(([k, x]) => {
              if (k === "role" && typeof x === "string" && R.role(x)) {
                roles += 1;
                return [k, R.role(x)];
              }
              return [k, walk(x)];
            })
          );
        }
        return v;
      };
      const nextValue = walk(value);
      if (nextKey === key && roles === 0) continue;
      if (nextKey !== key && (await db.query("select 1 from public.app_state where key = $1", [nextKey])).rowCount) {
        throw new MigrationError(`refused: the state key ${nextKey} exists already; nothing was changed`);
      }
      await db.query("update public.app_state set key = $1, value = $2 where key = $3", [
        nextKey,
        JSON.stringify(nextValue),
        key
      ]);
      await log("state_row", { old_key: key, new_key: nextKey, old_value: value, roles });
      bump("app_state");
      counts.state_key = (counts.state_key ?? 0) + (nextKey !== key ? 1 : 0);
      counts.role_value = (counts.role_value ?? 0) + roles;
    }
  }

  // 8. The stored documents and the CRM copy (0007): the tables the seed's server had not made yet.
  const docs = listScripts().find(s => s.name === DOCS_SCRIPT);
  if (!docs) throw new MigrationError(`refused: the script ${DOCS_SCRIPT} is missing`);
  const docTables = [...docs.upSql.matchAll(/create table if not exists ([a-z_]+)/g)].map(m => m[1]);
  const docExt = [...docs.upSql.matchAll(/create extension if not exists ([a-z_]+)/g)].map(m => m[1]);
  /** @type {string[]} */
  const missing = [];
  for (const t of docTables) if (!(await exists(db, "public", t))) missing.push(t);
  /** @type {{ rows: { extname: string }[] }} */
  const extRows = await db.query("select extname from pg_extension");
  const extBefore = new Set(extRows.rows.map(x => x.extname));
  if (missing.length || docExt.some(e => !extBefore.has(e))) {
    await db.query("set local search_path = public");
    await db.query(docs.upSql);
    for (const e of docExt) if (!extBefore.has(e)) await log("create_extension", { name: e });
    for (const t of missing) await log("create_table", { table: t });
  }

  // 9. The ledger: one row per neutral script, with its checksum (the old rows are logged).
  const scripts = listScripts();
  /** @type {{ rows: LedgerRow[] }} */
  const ledgerRows = await db.query(
    `select id, name, checksum, applied_at::text as applied_at from public.${LEDGER} order by id`
  );
  const ledger = ledgerRows.rows;
  const same =
    ledger.length === scripts.length &&
    scripts.every((s, i) => ledger[i].id === s.id && ledger[i].name === s.name && ledger[i].checksum === s.checksum);
  if (!same) {
    await db.query(`delete from public.${LEDGER}`);
    for (const s of scripts)
      await db.query(`insert into public.${LEDGER} (id, name, checksum) values ($1, $2, $3)`, [
        s.id,
        s.name,
        s.checksum
      ]);
    await log("ledger", { rows: ledger });
    bump(LEDGER, ledger.length + scripts.length);
  }

  return { counts, changedRows, left };
}

/** @param {Db} db @param {{ counts: StepCounts, changedRows: Map<string, number>, left: string[] }} result @param {Set<string>} renamedTables */
async function report(db, { counts, changedRows, left }, renamedTables) {
  /** @type {string[]} */
  const lines = [];
  for (const t of await tablesOf(db, "public")) {
    /** @type {{ rows: { n: number }[] }} */
    const total = await db.query(`select count(*)::int as n from public.${q(t)}`);
    const n = total.rows[0].n;
    lines.push(`${t}  rows ${n}  changed ${changedRows.get(t) ?? 0}${renamedTables.has(t) ? "  renamed" : ""}`);
  }
  for (const t of left) {
    /** @type {{ rows: { n: number }[] }} */
    const total = await db.query(`select count(*)::int as n from ${BACKUP}.${q(t)}`);
    const n = total.rows[0].n;
    lines.push(`${t}  rows ${n}  left out (kept in schema ${BACKUP} for --down)`);
  }
  const c = (/** @type {string} */ k) => counts[k] ?? 0;
  const schema =
    c("rename_table") +
    c("rename_column") +
    c("rename_constraint") +
    c("rename_index") +
    c("add_column") +
    c("drop_index") +
    c("create_index") +
    c("drop_constraint") +
    c("add_constraint") +
    c("set_schema") +
    c("create_table") +
    c("create_extension");
  const rows = [...changedRows.values()].reduce((a, b) => a + b, 0);
  lines.push(
    `tables renamed ${c("rename_table")}, columns renamed ${c("rename_column")}, constraints renamed ${c("rename_constraint")}, indexes renamed ${c("rename_index")}, checks replaced ${c("drop_constraint")}, tables left out ${c("set_schema")}, tables made ${c("create_table")}, state keys ${c("state_key")}, role values ${c("role_value")}`
  );
  lines.push(`schema changes ${schema}, rows changed ${rows}`);
  return lines;
}

/* ---------------- down ---------------- */

/** @param {Db} db */
async function down(db) {
  if (!(await exists(db, BACKUP, "step"))) return ["nothing to reverse: no move recorded (schema seed_move absent)"];
  /** @type {{ rows: Step[] }} */
  const stepRows = await db.query(`select seq, kind, info from ${BACKUP}.step order by seq desc`);
  const steps = stepRows.rows;
  let rows = 0;
  for (const { kind, info: i } of steps) {
    switch (kind) {
      case "rename_table":
        await db.query(`alter table public.${q(i.new)} rename to ${q(i.old)}`);
        break;
      case "rename_column":
        await db.query(`alter table public.${q(i.table)} rename column ${q(i.new)} to ${q(i.old)}`);
        break;
      case "rename_constraint":
        await db.query(`alter table public.${q(i.table)} rename constraint ${q(i.new)} to ${q(i.old)}`);
        break;
      case "rename_index":
        await db.query(`alter index public.${q(i.new)} rename to ${q(i.old)}`);
        break;
      case "add_column":
        await db.query(`alter table public.${q(i.table)} drop column ${q(i.column)}`);
        break;
      case "add_constraint":
        await db.query(`alter table public.${q(i.table)} drop constraint ${q(i.name)}`);
        break;
      case "drop_constraint":
        await db.query(`alter table public.${q(i.table)} add constraint ${q(i.name)} ${i.def}`);
        break;
      case "create_index":
        await db.query(`drop index public.${q(i.name)}`);
        break;
      case "drop_index":
        await db.query(i.def);
        break;
      case "update_row":
        await db.query(`update public.${q(i.table)} set ${q(i.column)} = $1 where id = $2`, [
          i.json ? JSON.stringify(i.old) : i.old,
          i.id
        ]);
        rows += 1;
        break;
      case "state_row":
        await db.query("update public.app_state set key = $1, value = $2 where key = $3", [
          i.old_key,
          JSON.stringify(i.old_value),
          i.new_key
        ]);
        rows += 1;
        break;
      case "create_table":
        await db.query(`drop table public.${q(i.table)}`);
        break;
      case "create_extension":
        await db.query(`drop extension ${q(i.name)}`);
        break;
      case "set_schema":
        await db.query(`alter table ${BACKUP}.${q(i.table)} set schema public`);
        break;
      case "ledger": {
        const n = (await db.query(`delete from public.${LEDGER}`)).rowCount ?? 0;
        for (const r of i.rows)
          await db.query(`insert into public.${LEDGER} (id, name, checksum, applied_at) values ($1, $2, $3, $4)`, [
            r.id,
            r.name,
            r.checksum,
            r.applied_at
          ]);
        rows += n + i.rows.length;
        break;
      }
      default:
        throw new MigrationError(`refused: unknown step ${kind}; nothing was changed`);
    }
  }
  await db.query(`drop table ${BACKUP}.step`);
  await db.query(`drop schema ${BACKUP}`);
  return [`reversed: ${steps.length} steps undone, rows restored ${rows}`];
}

/* ---------------- schema diff ---------------- */

/** @param {Db} db @param {string} schema @returns {Promise<Set<string>>} */
async function shape(db, schema) {
  const strip = (/** @type {string} */ s) => s.replaceAll(`${schema}.`, "").replaceAll("public.", "");
  /** @type {{ rows: { t: string, c: string, type: string, nn: boolean, def: string | null, note: string | null }[] }} */
  const cols = await db.query(
    `select c.relname as t, a.attname as c, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as nn,
      pg_get_expr(d.adbin, d.adrelid) as def, col_description(c.oid, a.attnum) as note
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
    left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where n.nspname = $1 and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped`,
    [schema]
  );
  /** @type {{ rows: { t: string, note: string | null }[] }} */
  const tabs = await db.query(
    `select c.relname as t, obj_description(c.oid, 'pg_class') as note from pg_class c
    join pg_namespace n on n.oid = c.relnamespace where n.nspname = $1 and c.relkind in ('r', 'p')`,
    [schema]
  );
  /** @type {Set<string>} */
  const out = new Set();
  for (const r of tabs.rows) out.add(`table ${r.t}${r.note ? ` comment ${r.note}` : ""}`);
  for (const r of cols.rows)
    out.add(
      `column ${r.t}.${r.c} ${r.type}${r.nn ? " not null" : ""}${r.def ? ` default ${strip(r.def)}` : ""}${r.note ? ` comment ${r.note}` : ""}`
    );
  for (const r of await constraintsOf(db, schema)) out.add(`constraint ${r.t}.${r.name} ${strip(r.def)}`);
  for (const r of await indexesOf(db, schema)) out.add(`index ${r.name} ${strip(r.def)}`);
  return out;
}

/** @param {Db} db */
async function schemaDiff(db) {
  await db.query("set local search_path = public");
  const moved = await shape(db, "public");
  await db.query(`create schema ${REF}`);
  await db.query(`set local search_path = ${REF}, public`);
  await db.query(LEDGER_SQL);
  for (const s of listScripts()) await db.query(s.upSql);
  const neutral = await shape(db, REF);
  /** @type {string[]} */
  const lines = [];
  for (const x of [...moved].sort()) if (!neutral.has(x)) lines.push(`only in the moved database: ${x}`);
  for (const x of [...neutral].sort()) if (!moved.has(x)) lines.push(`only in the neutral migrations: ${x}`);
  if (!(await exists(db, "public", LEDGER))) lines.push(`ledger ${LEDGER} missing`);
  else {
    /** @type {{ rows: { id: string, name: string, checksum: string }[] }} */
    const ledgerRows = await db.query(`select id, name, checksum from public.${LEDGER}`);
    const ledger = new Map(ledgerRows.rows.map(r => [r.id, r]));
    for (const s of listScripts()) {
      const r = ledger.get(s.id);
      if (!r) lines.push(`ledger: ${s.name} not recorded`);
      else if (r.name !== s.name || r.checksum !== s.checksum)
        lines.push(`ledger: ${s.name} recorded with another name or checksum`);
    }
    if (ledger.size !== listScripts().length)
      lines.push(`ledger: ${ledger.size} rows for ${listScripts().length} scripts`);
  }
  return lines;
}

/* ---------------- main ---------------- */

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.mode === "help") {
    console.log(HELP);
    return;
  }
  checkTarget(process.env.DATABASE_URL, { allowRemote: process.env.APP_MIGRATE_ALLOW_REMOTE === "1" });
  const db = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    application_name: "app-migrate-seed-db",
    connectionTimeoutMillis: 5000
  });
  await db.connect();
  try {
    await db.query("begin");
    try {
      await db.query("select pg_advisory_xact_lock($1)", [LOCK_KEY]);
      await db.query("set local lock_timeout = '5s'");
      let lines;
      let keep = false;
      if (o.mode === "schema-diff") {
        lines = await schemaDiff(db);
      } else if (o.mode === "down") {
        lines = await down(db);
        keep = true;
      } else {
        if (!o.crm || !o.role) throw new MigrationError("--old-crm-word and --old-role-word are both needed", 2);
        const R = renamer(o.crm, o.role);
        const renamed = new Set((await tablesOf(db, "public")).filter(t => R.name(t) !== t).map(t => R.name(t)));
        const result = await move(db, { crm: o.crm, role: o.role });
        lines = await report(db, result, renamed);
        if (o.mode === "dry-run") lines.push("dry run: rolled back, nothing changed");
        keep = o.mode === "move";
      }
      await db.query(keep ? "commit" : "rollback");
      for (const l of lines) console.log(l);
      if (o.mode === "schema-diff" && lines.length) process.exitCode = 1;
    } catch (e) {
      await db.query("rollback");
      throw e;
    }
  } finally {
    await db.end();
  }
}

main().catch(e => {
  if (e instanceof MigrationError) {
    console.error(e.message);
    process.exit(e.exitCode);
  }
  console.error(`error: ${e.message}${e.code ? ` (${e.code})` : ""} (rolled back)`);
  process.exit(1);
});
