/* Use case: mark one of the caller's alerts read (action read-alert).
   In: { db, memberId, alertId }. One SQL statement in one transaction: the alert row of the caller is
   locked, set read, and its value before is returned. An alert of another member is not found (the same
   answer as an unknown id, so ids of others cannot be probed).
   Out: { found: false } or { found: true, change: { record, id, field, before, after } }. */

import type { Database, Queryable, Rows } from "../../db/database.ts";
export const MARK_READ_SQL = `
with old as (select a.id, a.read from alert a where a.id = $1 and a.member_id = $2 for update)
update alert a set read = true from old where a.id = old.id
returning a.id, old.read as before`;

export async function markAlertRead({ db, memberId, alertId }: { db: Database; memberId: string; alertId: string }) {
  const rows = await db.transaction(async (tx: Queryable) => {
    const marked: Rows<{ id: string; before: boolean }> = await tx.query(MARK_READ_SQL, [alertId, memberId]);
    return marked.rows;
  });
  if (rows.length === 0) return { found: false };
  return {
    found: true,
    change: { record: "alert", id: rows[0].id, field: "read", before: rows[0].before, after: true }
  };
}
