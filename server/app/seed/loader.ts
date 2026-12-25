/* loadState(name, { db, now }): empties every Moonshine table and loads one named state, in ONE
   transaction. Refused unless APP_TWIN is "1". The ledger `app_migration` is never emptied.
   Same name and same `now` give the same rows and the same ids: ids are fixed text in the state
   files and every time derives from `now`. */

import type { Queryable, Database } from "../db/database.ts";
import { prepareRows, insertPrepared, appTables, SeedError } from "./rows.ts";
import { STATES, STATE_NAMES } from "./states/index.ts";
import { iso } from "./builders/time.ts";
import { productName } from "../../settings/load.ts";

/** The rows of a state, without touching a database. */
export function buildState(name: string, now: Date | string = new Date()) {
  const build = STATES[name];
  if (!build) throw new SeedError(`unknown state "${name}"; known: ${STATE_NAMES.join(", ")}`);
  return build(new Date(now));
}

/** Empties every Moonshine table (one statement). The caller holds the transaction. */
export async function emptyAppTables(tx: Queryable) {
  const tables = await appTables(tx);
  if (tables.length === 0) throw new SeedError(`no ${productName()} table in this database: run the migrations first`);
  await tx.query(`truncate ${tables.map(t => `"${t}"`).join(", ")}`);
  return tables;
}

/** @param name a state of seed/states: 'base', 'J6', 'J7', 'J12' or 'J13' */
export async function loadState(
  name: string,
  {
    db,
    now = new Date(),
    env = process.env
  }: { db?: Database; now?: Date | string; env?: Record<string, string | undefined> } = {}
): Promise<{ state: string; at: string; counts: Record<string, number> }> {
  if (env.APP_TWIN !== "1") throw new SeedError("refused: a named state loads only on the test twin (APP_TWIN=1)");
  if (!db?.transaction) throw new SeedError("loadState needs { db } from server/app/db");
  const prepared = prepareRows(buildState(name, now));
  await db.transaction(async (tx: Queryable) => {
    await emptyAppTables(tx);
    await insertPrepared(tx, prepared);
  });
  return { state: name, at: iso(now), counts: prepared.counts };
}
