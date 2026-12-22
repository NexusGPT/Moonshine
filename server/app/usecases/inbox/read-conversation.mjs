/* $5 the person id. Null `person` = unknown id. */
import { iso, personJson, messageJson, meJson, limitsJson, blockEnd } from "./read-sql.mjs";

export const CONVERSATION_SQL = `
with pt as (select t.* from thread t where t.person_id = $5),
  st as (select pt.id, pt.status,
           max(m.at) filter (where m.direction = 'in') as last_in_at,
           count(m.id) filter (where m.direction = 'out' and m.at > coalesce(
             (select max(m2.at) from message m2 where m2.thread_id = pt.id and m2.direction = 'in'), '-infinity'::timestamptz))::int as unanswered
         from pt left join message m on m.thread_id = pt.id group by pt.id, pt.status),
  blocks as (select ${blockEnd("st.last_in_at")} as until from st
              where st.status = 'refused' and st.last_in_at is not null and ${blockEnd("st.last_in_at")} > $2::timestamptz)
select json_build_object(
  'me', (select ${meJson} from member me where me.id = $1),
  'limits', ${limitsJson},
  'person', (select ${personJson("p")} from person p where p.id = $5),
  'messages', coalesce((select json_agg(${messageJson} order by m.at, m.id)
      from message m join pt mt on mt.id = m.thread_id join connection mc on mc.id = m.connection_id left join member mb on mb.id = mc.member_id
      where mc.member_id = $1 or mt.owner_member_id = $1 or m.direction = 'out'), '[]'::json),
  'contact', json_build_object('unanswered', coalesce((select max(unanswered) from st), 0),
      'silenceWarning', coalesce((select max(unanswered) from st), 0) >= $3::int,
      'blockedUntil', (select ${iso("max(until)")} from blocks))
) as data`;

/** @param {{ db: import("../../db/database.mjs").Database }} ports @param {{ memberId: string, now: string, limits: import("./limits.mjs").Limits, personId: string }} input */
export async function readConversation({ db }, { memberId, now, limits, personId }) {
  /** @type {import("../../db/database.mjs").Rows<{ data: { contact: { unanswered: number, silenceWarning: boolean, blockedUntil: string | null }, [field: string]: unknown } }>} */
  const { rows } = await db.query(CONVERSATION_SQL, [
    memberId,
    now,
    limits.silenceCount,
    limits.noBlockMonths,
    personId
  ]);
  return rows[0].data;
}
