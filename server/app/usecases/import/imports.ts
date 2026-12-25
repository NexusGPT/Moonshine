/* The imports of the last day, in one row of app_state: who made each one, from which file, and what it brought. It is what the undo goes
   by. A key that starts with "@" never reaches a screen as it is, so what a screen may know of it is lastImport's to say (undo.ts). */

import { z } from "zod";
import type { Queryable, Rows } from "../../db/database.ts";

/** The row, and the lock an add and an undo wait for each other on. */
const IMPORTS = "@server/imports";
/** How long an import can be undone. */
const DAY = 86_400_000;

const imports = z.record(
  z.string(),
  z.object({ file: z.string(), by: z.string(), at: z.iso.datetime(), added: z.int(), optOuts: z.int() })
);
export type Imports = z.output<typeof imports>;

/** Until the end of the caller's transaction, nobody else adds or undoes. */
export const lockImports = (tx: Queryable) => tx.query("select pg_advisory_xact_lock(hashtext($1))", [IMPORTS]);

/** Those that can still be undone, by their id. A row that does not read holds none: nothing is removed on its word. */
export async function readImports(db: Queryable, now: Date): Promise<Imports> {
  const { rows }: Rows<{ value: unknown }> = await db.query("select value from app_state where key = $1", [IMPORTS]);
  const { data = {} } = imports.safeParse(rows[0]?.value);
  return Object.fromEntries(Object.entries(data).filter(([, x]) => now.getTime() - Date.parse(x.at) < DAY));
}

export const writeImports = (tx: Queryable, value: Imports) =>
  tx.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'import')
     on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
    [IMPORTS, JSON.stringify(value)]
  );
