/* The migration runner: up, down and status over the SQL scripts in ./sql.

   - A script is a pair `NNNN_name.up.sql` / `NNNN_name.down.sql`. Both must exist.
   - Applied scripts are recorded in the table `app_migration` (id, name, checksum of the up
     file, applied_at). `up` applies the pending ones in order, each in ONE transaction together
     with its ledger row; a second `up` finds nothing pending and changes nothing.
   - `down` reverses the LAST applied script only, in one transaction.
   - An applied script whose up file changed since is refused by `up` and flagged by `status`.
   - The host must be 127.0.0.1 or localhost unless APP_MIGRATE_ALLOW_REMOTE=1.
   - One runner at a time per database (session advisory lock).
   The connection string is never printed. */

/** @import { PgClient } from "../db/database.mjs" */
/** One script pair of ./sql, with what listScripts reads of it.
    @typedef {{ id: string, name: string, up: string, down: string, upSql: string, downSql: string, checksum: string }} Script
    One row of the ledger. @typedef {{ id: string, name: string, checksum: string, applied_at: Date }} LedgerRow */
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { createRequire } from "node:module";

// The Postgres driver, loaded with require so NODE_PATH can point at an installed copy when the repository has none.
const pg = createRequire(import.meta.url)("pg");

export const SQL_DIR = join(dirname(fileURLToPath(import.meta.url)), "sql");
const LOCK_KEY = 4_810_202_612; // any fixed bigint; shared by every runner of this repo
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

/** The ledger table, also made by scripts/migrate-seed-db.mjs --schema-diff for its comparison. */
export const LEDGER_SQL = `create table if not exists app_migration (
  id text primary key,
  name text not null,
  checksum text not null,
  applied_at timestamptz not null default now()
)`;

export class MigrationError extends Error {
  /** @param {string} message @param {number} [exitCode] */
  constructor(message, exitCode = 1) {
    super(message);
    this.name = "MigrationError";
    this.exitCode = exitCode;
  }
}

/** Every script pair in ./sql, ordered by id. Throws when a half of a pair is missing. */
export function listScripts(dir = SQL_DIR) {
  const files = readdirSync(dir)
    .filter(f => f.endsWith(".sql"))
    .sort();
  const byName = new Map();
  for (const f of files) {
    const m = /^(\d{4})_([a-z0-9_]+)\.(up|down)\.sql$/.exec(f);
    if (!m) throw new MigrationError(`unexpected file in ${dir}: ${f}`);
    const name = `${m[1]}_${m[2]}`;
    const entry = byName.get(name) ?? { id: m[1], name };
    entry[m[3]] = join(dir, f);
    byName.set(name, entry);
  }
  const scripts = [...byName.values()].sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Set();
  for (const s of scripts) {
    if (!s.up || !s.down) throw new MigrationError(`script ${s.name} needs both an up and a down file`);
    if (ids.has(s.id)) throw new MigrationError(`two scripts share the number ${s.id}`);
    ids.add(s.id);
    s.upSql = readFileSync(s.up, "utf8");
    s.downSql = readFileSync(s.down, "utf8");
    s.checksum = createHash("sha256").update(s.upSql).digest("hex");
  }
  return scripts;
}

/** The tables a down file drops, in its order (`drop table <name>;`). */
/** @param {string} downSql */
export function droppedTables(downSql) {
  return [...downSql.matchAll(/^\s*drop\s+table\s+("?)([a-z_][a-z0-9_]*)\1\s*;/gim)].map(m => m[2]);
}

/** Refuses a host other than 127.0.0.1 / localhost unless allowRemote. Returns a printable target. */
/** @param {string | undefined} connectionString @param {{ allowRemote?: boolean }} [options] */
export function checkTarget(connectionString, { allowRemote = false } = {}) {
  if (!connectionString) throw new MigrationError("DATABASE_URL is not set", 2);
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new MigrationError("DATABASE_URL is not a valid URL (value not printed)", 2);
  }
  if (!/^postgres(ql)?:$/.test(url.protocol))
    throw new MigrationError("DATABASE_URL must start with postgres:// or postgresql://", 2);
  const host = url.hostname;
  const socketHost = url.searchParams.get("host");
  const local = LOCAL_HOSTS.has(host) && !socketHost;
  if (!local && !allowRemote) {
    throw new MigrationError(
      `refused: host ${socketHost ? "(set by ?host=)" : host} is not 127.0.0.1 or localhost; set APP_MIGRATE_ALLOW_REMOTE=1 only for a database the installation approves`,
      2
    );
  }
  return `${decodeURIComponent(url.pathname.slice(1)) || "(default database)"} on ${host}${url.port ? `:${url.port}` : ""}`;
}

/** @param {PgClient} client */
async function ledgerExists(client) {
  const r = await client.query("select to_regclass('public.app_migration') is not null as ok");
  return r.rows[0].ok;
}

/** @param {PgClient} client @returns {Promise<LedgerRow[]>} */
async function readLedger(client) {
  if (!(await ledgerExists(client))) return [];
  /** @type {{ rows: LedgerRow[] }} */
  const r = await client.query("select id, name, checksum, applied_at from app_migration order by id");
  return r.rows;
}

/** @template T @param {string | undefined} connectionString @param {(client: PgClient) => Promise<T>} fn @returns {Promise<T>} */
async function withClient(connectionString, fn) {
  const client = new pg.Client({ connectionString, application_name: "app-migrate", connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [LOCK_KEY]);
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** @param {Script[]} scripts @param {LedgerRow[]} ledger */
function checkDrift(scripts, ledger) {
  const byId = new Map(scripts.map(s => [s.id, s]));
  const problems = [];
  for (const row of ledger) {
    const s = byId.get(row.id);
    if (!s) problems.push(`${row.name}: applied but its files are gone`);
    else if (s.checksum !== row.checksum) problems.push(`${row.name}: its up file changed after it was applied`);
  }
  return problems;
}

/** Apply every pending script, in order. Returns printed lines. */
/** @param {{ connectionString: string | undefined, allowRemote?: boolean, scripts?: Script[] }} args */
export async function up({ connectionString, allowRemote = false, scripts = listScripts() }) {
  const target = checkTarget(connectionString, { allowRemote });
  return withClient(connectionString, async client => {
    const lines = [`target: ${target}`];
    await client.query(LEDGER_SQL);
    const ledger = await readLedger(client);
    const drift = checkDrift(scripts, ledger);
    if (drift.length)
      throw new MigrationError(`refused: ${drift.join("; ")}. Write a new script instead of editing an applied one.`);
    const applied = new Set(ledger.map(r => r.id));
    let count = 0;
    for (const s of scripts) {
      if (applied.has(s.id)) {
        lines.push(`${s.name}  already applied`);
        continue;
      }
      await client.query("begin");
      try {
        await client.query("set local lock_timeout = '5s'");
        await client.query(s.upSql);
        await client.query("insert into app_migration (id, name, checksum) values ($1, $2, $3)", [
          s.id,
          s.name,
          s.checksum
        ]);
        await client.query("commit");
      } catch (e) {
        await client.query("rollback");
        throw new MigrationError(
          `${s.name}  FAILED, rolled back: ${e instanceof Error ? e.message : e}${e instanceof Error && "code" in e && e.code ? ` (${e.code})` : ""}`
        );
      }
      count += 1;
      lines.push(`${s.name}  applied`);
    }
    lines.push(`${ledger.length + count} of ${scripts.length} applied (${count} new)`);
    return lines;
  });
}

/** Reverse the last applied script only. Refuses when a table it drops holds a row. */
/** @param {{ connectionString: string | undefined, allowRemote?: boolean, scripts?: Script[] }} args */
export async function down({ connectionString, allowRemote = false, scripts = listScripts() }) {
  const target = checkTarget(connectionString, { allowRemote });
  return withClient(connectionString, async client => {
    const lines = [`target: ${target}`];
    const ledger = await readLedger(client);
    if (!ledger.length) {
      lines.push(`nothing to reverse: 0 of ${scripts.length} applied`);
      return lines;
    }
    const last = ledger[ledger.length - 1];
    const s = scripts.find(x => x.id === last.id);
    if (!s) throw new MigrationError(`refused: ${last.name} is applied but its files are gone`);
    const tables = droppedTables(s.downSql);
    const full = [];
    for (const t of tables) {
      const exists = await client.query("select to_regclass($1) is not null as ok", [`public.${t}`]);
      if (!exists.rows[0].ok) continue; // the down file then fails loudly on its own drop
      /** @type {{ rows: { n: number }[] }} */
      const r = await client.query(`select count(*)::int as n from "${t}"`);
      if (r.rows[0].n > 0) full.push(`${t} (${r.rows[0].n} rows)`);
    }
    if (full.length)
      throw new MigrationError(
        `refused: reversing ${s.name} would delete data in ${full.join(", ")}. Nothing was changed.`
      );
    await client.query("begin");
    try {
      await client.query("set local lock_timeout = '5s'");
      await client.query(s.downSql);
      await client.query("delete from app_migration where id = $1", [s.id]);
      await client.query("commit");
    } catch (e) {
      await client.query("rollback");
      throw new MigrationError(
        `${s.name}  reversal FAILED, rolled back: ${e instanceof Error ? e.message : e}${e instanceof Error && "code" in e && e.code ? ` (${e.code})` : ""}`
      );
    }
    lines.push(`${s.name}  reversed (${tables.length} tables dropped)`);
    lines.push(`${ledger.length - 1} of ${scripts.length} applied`);
    return lines;
  });
}

/** One line per script, then "N of M applied". Read only: creates nothing. */
/** @param {{ connectionString: string | undefined, allowRemote?: boolean, scripts?: Script[] }} args */
export async function status({ connectionString, allowRemote = false, scripts = listScripts() }) {
  const target = checkTarget(connectionString, { allowRemote });
  const client = new pg.Client({ connectionString, application_name: "app-migrate", connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    const ledger = await readLedger(client);
    const byId = new Map(ledger.map(r => [r.id, r]));
    const lines = [`target: ${target}`];
    for (const s of scripts) {
      const row = byId.get(s.id);
      if (!row) lines.push(`${s.name}  pending`);
      else
        lines.push(
          `${s.name}  applied ${row.applied_at.toISOString()}${row.checksum === s.checksum ? "" : "  CHANGED SINCE APPLIED"}`
        );
    }
    for (const p of checkDrift(scripts, ledger).filter(p => p.includes("gone"))) lines.push(p);
    lines.push(`${ledger.length} of ${scripts.length} applied`);
    return lines;
  } finally {
    await client.end();
  }
}
