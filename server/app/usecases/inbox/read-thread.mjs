/* Use case: one thread (screen `inbox-mail`) in ONE statement. $5 the thread id. Null `thread` =
   no such thread among those the caller may read (signed choice 10). */
import { VISIBLE_THREADS, openThreadJson, meJson, limitsJson } from "./read-sql.mjs";

export const THREAD_SQL = `
with ${VISIBLE_THREADS}
select json_build_object(
  'me', (select ${meJson} from member me where me.id = $1),
  'limits', ${limitsJson},
  'thread', (select ${openThreadJson} from vt join person p on p.id = vt.person_id left join tstat s on s.id = vt.id
               left join member ob on ob.id = vt.owner_member_id where vt.id = $5)
) as data`;

/** @param {{ db: import("../../db/database.mjs").Database }} ports @param {{ memberId: string, now: string, limits: import("./limits.mjs").Limits, threadId: string }} input */
export async function readThread({ db }, { memberId, now, limits, threadId }) {
  /** @type {import("../../db/database.mjs").Rows<{ data: { thread: object | null, [field: string]: unknown } }>} */
  const { rows } = await db.query(THREAD_SQL, [memberId, now, limits.silenceCount, limits.noBlockMonths, threadId]);
  return rows[0].data;
}
