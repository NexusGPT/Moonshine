/* What this installation was started with, and what it does without. The sample agency leaves a mark when it is written (seed-sample.ts writeSample, in the
   same transaction), which goes when the sample is cleared (clear-sample.ts); without the mark an installation holds the agency's
   own work, and no sample service may answer it (server/connectors/gate.ts).

   The sample may still be added while the installation holds no record of its own. The records are judged themselves: a draft or
   the test of a service is kept in the same table and is no record.

   A part an agency does without (no CRM, no AI) is kept in one row, for the installation. Connecting the part later needs nothing
   undone: whoever reads the skips counts them only while the part is not connected (server/app/routes/v3/setup.ts).

   The connector registry loads this file at the server's start: it imports neither the script that writes the sample nor the
   engine of the CRM copy. */

import { z } from "zod";
import type { Skippable } from "../../../../src/contracts/setup.ts";
import type { Database, Queryable, Rows } from "../../db/database.ts";

/** The key of the row that says the sample agency was written here, and not cleared since. */
export const MARK = "@server/sample-seeded";
/** Who last wrote a document that the clearing of the sample left empty. It holds nothing, so the sample may be written over it. */
export const CLEARED_BY = "clear-sample";

/** Whether the sample agency is on this installation: written, and not cleared since. A table that is not there yet: no. */
export async function sampleChosen(db: Pick<Database, "query">): Promise<boolean> {
  /* the connectors load before the database steps make the table: asked for first, so no failed query is logged */
  const there = await db.query("select to_regclass('app_state') as t");
  if (!there.rows[0]?.t) return false;
  const { rows } = await db.query("select value from app_state where key = $1", [MARK]);
  return rows.length > 0;
}

/** The documents that hold an installation's records (server/app/routes/v3/state.ts keeps them): needs, searches, tasks,
    conversations, sequences and people. The people found for a need are the documents x.found and x.found.<n>. */
const RECORDS = ["x.needs", "x.searches", "x.tasks", "x.inbox", "x.sequences", "data", "x.found"];
/** The copy's tables, each with the column that names the connector a line came from (crm-copy/contract-copy.ts LISTS). */
const COPIED = [
  { table: "crm_person", raw: "raw_list" },
  { table: "crm_company", raw: "raw" },
  { table: "crm_opportunity", raw: "raw" }
];
/** The connector the sample's own lines name. A line that names none was copied by an older copy: the installation's own. */
const SAMPLE = "sample";

/** Whether the sample may be written: it is not there (never written, or cleared since), and nothing of the installation's own is there. A document
    that a person emptied counts: the sample leaves every document it finds as it is, so its own would be missing. */
export async function mayAddSample(db: Pick<Database, "query">): Promise<boolean> {
  const { rows: there } = await db.query<{ name: string }>(
    "select t as name from unnest($1::text[]) t where to_regclass(t) is not null",
    [["app_state", ...COPIED.map(c => c.table)]]
  );
  const made = new Set(there.map(t => t.name));
  if (made.has("app_state")) {
    const { rows } = await db.query(
      `select 1 as held from app_state where key = $1
         or ((key = any($2::text[]) or key ~ '^x\\.found\\.[0-9]+$') and updated_by is distinct from $3) limit 1`,
      [MARK, RECORDS, CLEARED_BY]
    );
    if (rows.length) return false;
  }
  for (const { table, raw } of COPIED.filter(c => made.has(c.table))) {
    const { rows } = await db.query(
      `select 1 as held from ${table} where ${raw}->>'connector' is distinct from $1 limit 1`,
      [SAMPLE]
    );
    if (rows.length) return false;
  }
  return true;
}

/** The key of the row that says which parts this installation does without. */
export const SETUP_KEY = "@server/setup";
const skip = z.strictObject({ by: z.string(), at: z.iso.datetime() });
/** The row's value: every read and every write goes through it. */
export const setupDoc = z.strictObject({
  skipped: z.strictObject({ crm: skip.optional(), "ai-steps": skip.optional() })
});

/** The row, or nothing skipped when it is not there or does not hold. */
async function readSetup(db: Queryable): Promise<z.infer<typeof setupDoc>> {
  const { rows }: Rows<{ value: unknown }> = await db.query("select value from app_state where key = $1", [SETUP_KEY]);
  const kept = setupDoc.safeParse(rows[0]?.value);
  return kept.success ? kept.data : { skipped: {} };
}

/** The parts this installation said it does without, connected since or not. */
export async function skippedParts(db: Queryable): Promise<Skippable[]> {
  const { skipped } = await readSetup(db);
  return (["crm", "ai-steps"] as const).filter(part => skipped[part]);
}

/** Keeps that the installation does without a part. The row is read and written whole under a lock of its own, which also holds
    while the row is not there yet: of two skips at once, neither loses the other. */
export async function skipPart(
  db: Pick<Database, "transaction">,
  { part, by, now }: { part: Skippable; by: string; now: Date }
): Promise<void> {
  await db.transaction(async tx => {
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [SETUP_KEY]);
    const { skipped } = await readSetup(tx);
    const value = setupDoc.parse({ skipped: { ...skipped, [part]: { by, at: now.toISOString() } } });
    await tx.query(
      `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
       on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
      [SETUP_KEY, JSON.stringify(value), by]
    );
  });
}
