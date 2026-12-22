/* Use case: "I take it" on a thread with no owner (take-thread). The caller must hold the account the
   thread arrived on (signed choice 10). One statement decides the owner (only while owner is null);
   the other person gets `conflict` with the owner's name. After the write: `thread.taken`. */
import type { Queryable } from "../../db/database.ts";
import type { Publish } from "../types.ts";
import { InboxError } from "./receive-message.ts";
import { TAKEN_BY_COLLEAGUE, NOT_YOURS_THREAD } from "./constants.ts";

export async function takeThread(
  { db, publish }: { db: Queryable; publish: Publish },
  { memberId, threadId }: { memberId: string; threadId: string }
) {
  const { rows } = await db.query(
    `with won as (
       update thread t set owner_member_id = $2 from connection c
        where t.id = $1 and t.owner_member_id is null and c.id = t.connection_id and c.member_id = $2 returning t.id)
     select (select count(*)::int from won) as won, t.owner_member_id, c.member_id as account_member_id
       from thread t left join connection c on c.id = t.connection_id where t.id = $1`,
    [threadId, memberId]
  );
  if (rows.length === 0) throw new InboxError("not-found", `no thread ${threadId}`, "threadId");
  const r = rows[0];
  if (r.won === 1) {
    publish(memberId, { event: "thread.taken", payload: { threadId, by: memberId } });
    return { changes: [{ record: "thread", id: threadId, field: "ownerMemberId", before: null, after: memberId }] };
  }
  if (r.accountMemberId !== memberId) throw new InboxError("forbidden", NOT_YOURS_THREAD, "threadId");
  const now = await db.query(
    "select t.owner_member_id, b.name from thread t left join member b on b.id = t.owner_member_id where t.id = $1",
    [threadId]
  );
  const owner = now.rows[0];
  if (owner?.ownerMemberId === memberId) return { changes: [] };
  throw new InboxError(
    "conflict",
    `${TAKEN_BY_COLLEAGUE} Taken by ${owner?.name ?? owner?.ownerMemberId}.`,
    "threadId"
  );
}
