/* The screens' documents as a job reads and writes them: rows of app_state (routes/v3/state.ts), written only when
   the row is still at the version read (its updated_at), as a page's PUT with a base is. A page that read the older
   version then gets the state route's 409 and the current document, so a job never overwrites a person's change
   and a person's later save never drops what a job wrote without being told. */

import type { Queryable, Rows } from "../db/database.ts";
import type { StoredDocs } from "./stored-docs.ts";
import { ensureState } from "../crm-copy/schema.ts";

const TRIES = 4;
export const JOB_WRITER = "schedule";

export async function readDoc<K extends keyof StoredDocs>(
  db: Queryable,
  key: K
): Promise<{ value: StoredDocs[K]; at: string } | null> {
  await ensureState(db);
  const { rows }: Rows<{ value: StoredDocs[K]; at: string }> = await db.query(
    "select value, updated_at::text as at from app_state where key = $1",
    [key]
  );
  return rows[0] ? { value: rows[0].value, at: rows[0].at } : null;
}

/**
 * change(value) answers the new value, or null to write nothing; it is called again on the current value when
 * another writer came first. Answers the value written, or null when nothing was written.
 */
export async function updateDoc<K extends keyof StoredDocs>(
  db: Queryable,
  key: K,
  change: (value: StoredDocs[K]) => StoredDocs[K] | null
): Promise<StoredDocs[K] | null> {
  for (let i = 0; i < TRIES; i++) {
    const cur = await readDoc(db, key);
    if (!cur) return null;
    const next = change(structuredClone(cur.value));
    if (next == null) return null;
    const { rowCount } = await db.query(
      "update app_state set value = $2::jsonb, updated_at = now(), updated_by = $3 where key = $1 and updated_at::text = $4",
      [key, JSON.stringify(next), JOB_WRITER, cur.at]
    );
    if (rowCount === 1) return next;
  }
  throw new Error(`${key} kept changing while the job wrote it`);
}
