// Invented data: no real person or company.
/* Builds a SEED-shaped database for the move of scripts/migrate-seed-db.mjs: the seed's six migrations (run by the seed's
   own runner, from the seed tree, read only), the seed server's state table and CRM copy tables (the SQL of the seed's
   CRM copy schema module), then seed-db.sql with its placeholders filled.
   Usage: DATABASE_URL=postgres://…/<an empty scratch database> SEED=<seed work tree>
          node server/app/migrations/fixtures/seed-db.mjs --old-crm-word <word> --old-role-word <word> [--no-crm-copy]
   --no-crm-copy: the seed server never ran in CRM mode, so its CRM copy tables were never made (the move then makes them).
   Neither old word is written in this folder; both come in as arguments. Prints one line per step. */

import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, dirname } from "node:path";
import { checkTarget } from "../runner.mjs";

const pg = createRequire(import.meta.url)("pg");
const HERE = dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const arg = (/** @type {string} */ name) => {
  const i = args.indexOf(name);
  const v = i >= 0 ? args[i + 1] : undefined;
  if (!v || !/^[a-z][a-z0-9]{1,39}$/i.test(v)) throw new Error(`${name} <word> is needed (letters and digits)`);
  return v.toLowerCase();
};
const crm = arg("--old-crm-word");
const role = arg("--old-role-word");
const withCopy = !args.includes("--no-crm-copy");
const seed = process.env.SEED;
if (!seed) throw new Error("SEED (the seed's work tree) is not set");
const url = process.env.DATABASE_URL;
checkTarget(url);

// 1. The seed's six migrations, by the seed's runner (its own folder, its own installed driver).
const seedMigrations = readdirSync(join(seed, "server"))
  .map(d => join(seed, "server", d, "migrations", "run.mjs"))
  .filter(p => {
    try {
      readFileSync(p);
      return true;
    } catch {
      return false;
    }
  });
if (seedMigrations.length !== 1) throw new Error(`expected one seed migration runner, found ${seedMigrations.length}`);
const r = spawnSync(process.execPath, [seedMigrations[0], "up"], {
  env: { DATABASE_URL: url, PATH: process.env.PATH },
  encoding: "utf8"
});
if (r.status !== 0) throw new Error(`seed migrations failed (exit ${r.status}): ${r.stderr.trim().split("\n").at(-1)}`);
console.log(`seed migrations: ${r.stdout.trim().split("\n").at(-1)}`);

// 2. The seed server's own tables: its state table and the CRM copy (the module that holds both SQL texts).
const schemaFile = join(dirname(dirname(seedMigrations[0])), `${crm}-copy`, "schema.mjs");
const schema = await import(pathToFileURL(schemaFile).href);
const copyEntry = Object.entries(schema).find(([k, v]) => k.endsWith("_COPY_SQL") && typeof v === "string");
if (!copyEntry) throw new Error("the copy's schema module holds no _COPY_SQL text");
const copySql = copyEntry[1];
const stateMatch = /create table if not exists (\w+)/.exec(schema.STATE_SQL);
if (!stateMatch) throw new Error("the copy's schema module holds no STATE_SQL table");
const stateTable = stateMatch[1];
const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  await db.query(schema.STATE_SQL);
  if (withCopy) for (const s of schema.statementsOf(copySql)) await db.query(s);
  console.log(
    withCopy
      ? "seed state table and CRM copy tables: made"
      : "seed state table: made; CRM copy tables: not made (--no-crm-copy)"
  );

  // 3. The invented rows, the placeholders filled.
  const flag = (
    await db.query(
      "select column_name as c from information_schema.columns where table_schema = 'public' and table_name = 'client' and column_name like 'client\\_of\\_%'"
    )
  ).rows;
  if (flag.length !== 1) throw new Error(`expected one client flag column, found ${flag.length}`);
  const files = withCopy ? ["seed-db.sql", "seed-db-crm-copy.sql"] : ["seed-db.sql"];
  const sql = files
    .map(f => readFileSync(join(HERE, f), "utf8"))
    .join("\n")
    .replaceAll("__CRM_TITLE__", crm[0].toUpperCase() + crm.slice(1))
    .replaceAll("__CRM__", crm)
    .replaceAll("__ROLE__", role)
    .replaceAll("__STATE__", stateTable)
    .replaceAll("__CLIENT_FLAG__", flag[0].c);
  await db.query("begin");
  await db.query(sql);
  await db.query("commit");
  const n = (await db.query("select count(*)::int as n from pg_tables where schemaname = 'public'")).rows[0].n;
  console.log(`fixture rows: loaded; public tables ${n}`);
} finally {
  await db.end();
}
