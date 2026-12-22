/* Use case: a state report from Unipile (the sign-in callback or the account-status webhook).
   In: the rows it is about (one connection id, or every row of one Unipile account id), the new
   state, its reason, the Unipile account id to store (sign-in only), the time.
   Computation, in ONE transaction: each row takes the state (and the account id); a connected row
   takes the time as last sync; a row whose state CHANGED gets exactly one event (`connected`, or
   `stopped` with the reason). A report that changes nothing writes no event.
   After the commit, one `connection.changed` per changed row goes to its member.
   Out: `{ changed: [{ connectionId, memberId, before, after, eventId }], rows }`. */

import type { Rows, Database, Queryable } from "../../db/database.ts";
import type { Publish } from "../types.ts";
import { randomUUID } from "node:crypto";

const LOCK_BY_ID = "select * from connection where id = $1 for update";
const LOCK_BY_ACCOUNT = "select * from connection where provider_account_id = $1 order by id for update";
const UPDATE_SQL = `update connection set state = $2, provider_account_id = coalesce($3, provider_account_id),
  last_sync_at = case when $2 = 'connected' then $4::timestamptz else last_sync_at end where id = $1`;
const EVENT_SQL = `insert into connection_event (id, connection_id, kind, reason, detail, at, sample)
  values ($1, $2, $3, $4, null, $5, false)`;

export async function applyStateReport(
  db: Pick<Database, "transaction">,
  report: {
    connectionId?: string;
    messagingAccountId?: string;
    storeAccountId?: string | null;
    state: string;
    reason: string | null;
    at: string;
    expectMemberId?: string | null;
  },
  { publish }: { publish: Publish }
) {
  const {
    connectionId = null,
    messagingAccountId = null,
    storeAccountId = null,
    state,
    reason = null,
    at,
    expectMemberId = null
  } = report;
  const result = await db.transaction(async (tx: Queryable) => {
    const { rows }: Rows<{ id: string; memberId: string; state: string }> = connectionId
      ? await tx.query(LOCK_BY_ID, [connectionId])
      : await tx.query(LOCK_BY_ACCOUNT, [messagingAccountId]);
    if (expectMemberId !== null && rows.some(r => r.memberId !== expectMemberId))
      return { rows, changed: [], refused: true };
    const changed = [];
    for (const row of rows) {
      await tx.query(UPDATE_SQL, [row.id, state, storeAccountId, at]);
      if (row.state === state) continue;
      const eventId = `cev-${randomUUID()}`;
      await tx.query(EVENT_SQL, [
        eventId,
        row.id,
        state === "connected" ? "connected" : "stopped",
        state === "connected" ? null : reason,
        at
      ]);
      changed.push({ connectionId: row.id, memberId: row.memberId, before: row.state, after: state, eventId });
    }
    return { rows, changed, refused: false };
  });
  for (const c of result.changed)
    publish(c.memberId, { event: "connection.changed", payload: { connectionId: c.connectionId, state: c.after } });
  return result;
}
