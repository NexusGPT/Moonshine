/* Use case: the Inbox feed (screen `inbox`) in ONE statement: every thread the caller may read and
   every application (applications reach every member), newest activity first, the counts per source,
   the caller's accounts, and the open thread or application. $5 open thread id, $6 open application id. */
import type { z } from "zod";
import type { contactStateSchema } from "../../../../src/contracts/screens/api-inbox.ts";
import type { Rows, Queryable } from "../../db/database.ts";
import { SOURCE_KINDS } from "../../../../src/contracts/index.ts";
import { SERVICE_THREAD } from "./reply-message.ts";
import {
  VISIBLE_THREADS,
  undeliveredJson,
  contactJson,
  personJson,
  takerJson,
  iso,
  openThreadJson,
  meJson,
  limitsJson
} from "./read-sql.ts";

const SOURCES_SQL = `array[${SOURCE_KINDS.map(s => `'${s.replace(/'/g, "''")}'`).join(", ")}]::text[]`;

const applicationJson = (
  kind: boolean
) => `json_build_object(${kind ? "'kind', 'application', " : ""}'applicationId', a.id, 'person', ${personJson("p")},
  'unit', a.unit, 'yearsExperience', a.years_experience, 'seniority', a.seniority, 'source', a.source, 'arrivedAt', ${iso("a.arrived_at")},
  'taken', case when a.taken is null then null else json_build_object('memberId', a.taken ->> 'by', 'name', coalesce(tb.name, a.taken ->> 'by'),
    'at', ${iso("(a.taken ->> 'at')::timestamptz")}) end,
  'takenByMe', coalesce(a.taken ->> 'by' = $1, false), 'sample', a.sample)`;

export const INBOX_SQL = `
with ${VISIBLE_THREADS},
  items as (
    select coalesce(l.at, '-infinity'::timestamptz) as sort_at, coalesce(vt.source_kind, 'reply') as source,
           (vt.status = 'open' and l.direction = 'in') as waiting,
           json_build_object('kind', 'thread', 'threadId', vt.id, 'person', ${personJson("p")}, 'channel', vt.channel,
             'source', coalesce(vt.source_kind, 'reply'), 'status', vt.status, 'owner', ${takerJson("ob")},
             'ownedByMe', vt.owner_member_id = $1, 'connectionId', vt.connection_id, 'product', vt.product,
             'lastMessage', case when l.thread_id is null then null else json_build_object('text', l.text, 'at', ${iso("l.at")},
               'direction', l.direction, 'sendMode', l.send_mode, 'undelivered', ${undeliveredJson("l.id")}) end,
             'meaning', case when l.direction = 'in' then (select k.value ->> 'meaning' from app_state k where k.key = '${SERVICE_THREAD}' || vt.id) end,
             'waiting', coalesce(vt.status = 'open' and l.direction = 'in', false), 'contact', ${contactJson},
             'noMatchYet', not exists (select 1 from pipeline_entry pe where pe.person_id = vt.person_id),
             'noteCount', (select count(*)::int from note n where n.subject ->> 'kind' = 'thread' and n.subject ->> 'id' = vt.id),
             'sample', vt.sample) as item
      from vt join person p on p.id = vt.person_id left join tstat s on s.id = vt.id
      left join tlast l on l.thread_id = vt.id left join member ob on ob.id = vt.owner_member_id
    union all
    select a.arrived_at, a.source, false, ${applicationJson(true)}
      from application a join person p on p.id = a.person_id left join member tb on tb.id = a.taken ->> 'by')
select json_build_object(
  'me', (select ${meJson} from member me where me.id = $1),
  'limits', ${limitsJson},
  'counts', json_build_object('waiting', (select count(*)::int from items where waiting), 'all', (select count(*)::int from items)),
  'sourceCounts', (select json_agg(json_build_object('source', k.source, 'count', (select count(*)::int from items i where i.source = k.source)) order by k.ord)
                     from unnest(${SOURCES_SQL}) with ordinality as k(source, ord)),
  'items', coalesce((select json_agg(item order by sort_at desc) from items), '[]'::json),
  'accounts', coalesce((select json_agg(json_build_object('connectionId', c.id, 'product', c.product, 'state', c.state,
                 'lastSyncAt', ${iso("c.last_sync_at")}, 'sample', c.sample) order by c.product, c.id) from connection c where c.member_id = $1), '[]'::json),
  'openThread', (select ${openThreadJson} from vt join person p on p.id = vt.person_id left join tstat s on s.id = vt.id
                   left join member ob on ob.id = vt.owner_member_id where vt.id = $5),
  'openApplication', (select ${applicationJson(false)} from application a join person p on p.id = a.person_id
                        left join member tb on tb.id = a.taken ->> 'by' where a.id = $6)
) as data`;

export async function readInbox(
  { db }: { db: Queryable },
  {
    memberId,
    now,
    limits,
    threadId,
    applicationId
  }: {
    memberId: string;
    now: string;
    limits: { silenceCount: number; noBlockMonths: number };
    threadId: string | null;
    applicationId: string | null;
  }
) {
  const {
    rows
  }: Rows<{
    data: {
      openThread: { contact: z.infer<typeof contactStateSchema> } | null;
      openApplication: object | null;
      [field: string]: unknown;
    };
  }> = await db.query(INBOX_SQL, [memberId, now, limits.silenceCount, limits.noBlockMonths, threadId, applicationId]);
  return rows[0].data;
}
