/* The screens' documents as a job reads and writes them: rows of app_state (routes/v3/state.mjs), written only when
   the row is still at the version read (its updated_at), as a page's PUT with a base is. A page that read the older
   version then gets the state route's 409 and the current document, so a job never overwrites a person's change
   and a person's later save never drops what a job wrote without being told. */

/** @import { Database } from "../db/database.mjs" */
import { ensureState } from "../crm-copy/schema.mjs";

const TRIES = 4;
export const JOB_WRITER = "schedule";

export async function readDoc(/** @type {Database} */ db, /** @type {string} */ key) {
  await ensureState(db);
  const { rows } = await db.query("select value, updated_at::text as at from app_state where key = $1", [key]);
  return rows[0] ? { value: rows[0].value, at: rows[0].at } : null;
}

/** change(value) answers the new value, or null to write nothing; it is called again on the current value when
    another writer came first. Answers the value written, or null when nothing was written. */
export async function updateDoc(/** @type {Database} */ db, /** @type {string} */ key, change) {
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
