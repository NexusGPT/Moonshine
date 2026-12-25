/* Use case: close a thread (close-thread). `refused: true` records the person's "no": status
   `refused`, which blocks a new message to that person for SAID_NO_MONTHS after the no (outreach/block-sql.ts).
   Only the thread's owner, or the holder of its account, may close it. After the write: record.changed. A "no" of a person who is
   not a sample is also recorded in the do-not-contact outbox (usecases/outreach/opt-out-outbox.ts), in the same transaction as the
   status, so the two are written together or not at all; the entry stays even if the conversation is reopened. */
import type { Database, Queryable, Rows } from "../../db/database.ts";
import type { Publish } from "../types.ts";
import { InboxError } from "./receive-message.ts";
import { NOT_YOURS_THREAD } from "./constants.ts";
import { recordSaidNo } from "../outreach/opt-out-outbox.ts";

export async function closeThread(
  { db, publish }: { db: Pick<Database, "transaction">; publish: Publish },
  { memberId, threadId, refused }: { memberId: string; threadId: string; refused: boolean }
) {
  const after = refused ? "refused" : "closed";
  const rows = await db.transaction(async (tx: Queryable) => {
    const { rows }: Rows<{ status: string; profileUrl: string | null; sample: boolean | null; done: number }> =
      await tx.query(
        `with prev as (select t.id, t.status, t.owner_member_id, c.member_id as account_member_id, p.profile_url, (t.sample or coalesce(p.sample, true)) as sample
                       from thread t left join connection c on c.id = t.connection_id left join person p on p.id = t.person_id where t.id = $1),
            done as (update thread t set status = $3 from prev
                      where t.id = prev.id and (prev.owner_member_id = $2 or prev.account_member_id = $2) returning t.id)
       select prev.status, prev.profile_url, prev.sample, (select count(*)::int from done) as done from prev`,
        [threadId, memberId, after]
      );
    if (rows.length === 0) throw new InboxError("not-found", `no thread ${threadId}`, "threadId");
    if (rows[0].done !== 1) throw new InboxError("forbidden", NOT_YOURS_THREAD, "threadId");
    if (refused && rows[0].sample === false)
      await recordSaidNo(tx, { url: rows[0].profileUrl, why: "said no in a conversation" });
    return rows;
  });
  publish(memberId, {
    event: "record.changed",
    payload: { record: "thread", id: threadId, screens: ["inbox", "candidate-conversation"] }
  });
  return { changes: [{ record: "thread", id: threadId, field: "status", before: rows[0].status, after }] };
}
