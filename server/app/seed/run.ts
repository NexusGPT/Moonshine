#!/usr/bin/env node
/* The doors for the hosted app.
   `node server/app/seed/run.ts base`: loads 'base' with no test switch ONLY when every Moonshine table
   is empty; it empties nothing.
   `APP_DEMO_IDENTITY=<id> node server/app/seed/run.ts demo`: ADDITIVE. In one transaction it inserts
   the rows of 'demo' whose id is absent, never truncates and never changes an existing row, with one
   exception: it sets the demo person's identity to APP_DEMO_IDENTITY when no other member row holds
   it (else it refuses and writes nothing). Works on a database that already holds 'base'.
   Both:
   Reads DATABASE_URL from the environment; refuses a host other than 127.0.0.1 or localhost unless
   APP_SEED_ALLOW_REMOTE=1; never prints the connection string. Exit 0 loaded, 1 refused or failed. */

import type { Queryable, Database } from "../db/database.ts";
import { createDatabase } from "../db/index.ts";
import { prepareRows, insertPrepared, appTables, onlyMissing } from "./rows.ts";
import { buildState } from "./loader.ts";
import { DEMO_PERSON } from "./states/demo.ts";
import { productName } from "../../settings/load.ts";

export function checkSeedTarget(url?: string, env = process.env) {
  if (!url) throw new Error("DATABASE_URL is not set");
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("DATABASE_URL is not a valid URL");
  }
  if (!["127.0.0.1", "localhost"].includes(host) && env.APP_SEED_ALLOW_REMOTE !== "1") {
    throw new Error(
      "refused: the database host is not 127.0.0.1 or localhost (set APP_SEED_ALLOW_REMOTE=1 for a hosted database)"
    );
  }
}

/**
 * Loads base into an empty database.
 * @returns counts per table
 */
export async function seedEmptyDatabase(db: Database, now: Date = new Date()): Promise<Record<string, number>> {
  const prepared = prepareRows(buildState("base", now));
  await db.transaction(async (tx: Queryable) => {
    const tables = await appTables(tx);
    if (tables.length === 0)
      throw new Error(`refused: no ${productName()} table in this database (run the migrations first)`);
    const filled = [];
    for (const t of tables) {
      const r = await tx.query(`select exists (select 1 from "${t}") as filled`);
      if (r.rows[0].filled) filled.push(t);
    }
    if (filled.length)
      throw new Error(
        `refused: ${filled.length} ${productName()} table(s) hold rows (${filled.join(", ")}); this door loads only an empty database and empties nothing`
      );
    await insertPrepared(tx, prepared);
  });
  return prepared.counts;
}

/**
 * Adds the rows of 'demo' that are absent and sets the demo person's identity.
 * @returns rows inserted per table
 */
export async function seedDemo(
  db: Database,
  identity: string | undefined,
  now: Date = new Date()
): Promise<{ counts: Record<string, number>; identitySet: boolean }> {
  if (typeof identity !== "string" || identity.trim() === "") throw new Error("refused: APP_DEMO_IDENTITY is not set");
  const prepared = prepareRows(buildState("demo", now));
  return db.transaction(async (tx: Queryable) => {
    if ((await appTables(tx)).length === 0)
      throw new Error(`refused: no ${productName()} table in this database (run the migrations first)`);
    const holders = await tx.query("select id from member where identity = $1 and id <> $2", [identity, DEMO_PERSON]);
    if (holders.rowCount > 0)
      throw new Error("refused: the demo identity is already held by another person; nothing written");
    const missing = await onlyMissing(tx, prepared);
    if (missing.tables.length) await insertPrepared(tx, missing);
    const set = await tx.query("update member set identity = $1 where id = $2 and identity <> $1", [
      identity,
      DEMO_PERSON
    ]);
    return { counts: missing.counts, identitySet: set.rowCount === 1 };
  });
}

async function main() {
  const [name, ...rest] = process.argv.slice(2);
  if (!["base", "demo"].includes(name) || rest.length) {
    console.error("usage: node server/app/seed/run.ts base|demo   (journey states load through the test twin)");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  try {
    checkSeedTarget(url);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
  const db = createDatabase({ connectionString: url, applicationName: "app-seed" });
  try {
    if (name === "base") {
      const counts = await seedEmptyDatabase(db);
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      console.log(`base loaded: ${total} rows in ${Object.keys(counts).length} tables`);
    } else {
      const { counts, identitySet } = await seedDemo(db, process.env.APP_DEMO_IDENTITY);
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      console.log(
        `demo added: ${total} rows in ${Object.keys(counts).length} tables; demo person identity ${identitySet ? "set" : "unchanged"}`
      );
      for (const [t, n] of Object.entries(counts)) console.log(`  ${t} ${n}`);
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
