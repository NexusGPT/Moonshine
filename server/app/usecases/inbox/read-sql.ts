/* SQL pieces of the inbox read. The read is ONE statement that returns one row
   with one json column `data`; keys inside are the wire (camelCase) names of the payload schema.
   Its parameters: $1 the caller's member id, $2 now (ISO), $3 silenceCount, $4 noBlockMonths. */
import { MESSAGE_STATE } from "./reply-message.ts";

/** A timestamptz as ISO UTC with Z (the contract's moment). */
export const iso = (expr: string) => `to_char((${expr}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/** The person object of a row or pane, from alias `p`. */
export const personJson = (
  p = "p"
) => `json_build_object('id', ${p}.id, 'firstName', ${p}.first_name, 'lastName', ${p}.last_name,
  'name', btrim(${p}.first_name || ' ' || ${p}.last_name), 'headline', ${p}.headline, 'city', ${p}.location ->> 'city', 'sample', ${p}.sample)`;

/** Threads the caller may read (signed choice 10): owned by them, or on one of their own accounts.
    Columns: thread, account, last incoming time, unanswered count, last message, contact state. */
export const VISIBLE_THREADS = `
  vt as (
    select t.*, c.member_id as account_member_id, c.product, c.state as connection_state
      from thread t join connection c on c.id = t.connection_id
     where t.owner_member_id = $1 or c.member_id = $1),
  tstat as (
    select vt.id,
           max(m.at) filter (where m.direction = 'in') as last_in_at,
           count(m.id) filter (where m.direction = 'out'
             and m.at > coalesce((select max(m2.at) from message m2 where m2.thread_id = vt.id and m2.direction = 'in'), '-infinity'::timestamptz))::int as unanswered
      from vt left join message m on m.thread_id = vt.id group by vt.id),
  tlast as (
    select distinct on (m.thread_id) m.thread_id, m.id, m.text, m.at, m.direction, m.send_mode
      from message m join vt on vt.id = m.thread_id order by m.thread_id, m.at desc, m.id desc)`;

/** The end of a refusal's block: the "no" plus $4 months, counted in UTC, so a summer or winter time change between the two never moves the end by an hour. */
export const blockEnd = (noAt: string) =>
  `(((${noAt}) at time zone 'UTC') + make_interval(months => $4::int)) at time zone 'UTC'`;

/** The contact state of thread alias `vt` with stats alias `s`: the messages without an answer, the warning and the end of a refusal's block. */
export const contactJson = `json_build_object('unanswered', coalesce(s.unanswered, 0),
  'silenceWarning', coalesce(s.unanswered, 0) >= $3::int,
  'blockedUntil', case when vt.status = 'refused' and s.last_in_at is not null
                        and ${blockEnd("s.last_in_at")} > $2::timestamptz
                       then ${iso(blockEnd("s.last_in_at"))} end)`;

/** A taker object for member alias `b` and a time expression. */
export const takerJson = (b: string, at = "null") =>
  `case when ${b}.id is null then null else json_build_object('memberId', ${b}.id, 'name', ${b}.name, 'at', ${at}) end`;

/** What the messaging service said later of a message sent from here that did not go; null once it went. */
export const undeliveredJson = (id: string) =>
  `(select k.value from app_state k where k.key = '${MESSAGE_STATE}' || ${id})`;

/** One message row json, message alias `m`, its thread `mt`, account `mc`, author member `mb`. */
export const messageJson = `json_build_object('id', m.id, 'threadId', m.thread_id, 'direction', m.direction, 'text', m.text,
  'at', ${iso("m.at")}, 'sendMode', m.send_mode, 'channel', mt.channel, 'connectionId', m.connection_id,
  'author', case when m.direction = 'out' then ${takerJson("mb")} end, 'mine', mc.member_id = $1, 'sample', m.sample,
  'undelivered', ${undeliveredJson("m.id")})`;

/** The open thread pane for thread alias `vt` (a row of VISIBLE_THREADS) and stats `s`. */
export const openThreadJson = `json_build_object(
  'threadId', vt.id, 'person', ${personJson("p")}, 'channel', vt.channel, 'source', coalesce(vt.source_kind, 'reply'),
  'status', vt.status, 'owner', ${takerJson("ob")}, 'ownedByMe', vt.owner_member_id = $1, 'connectionId', vt.connection_id,
  'product', vt.product, 'connectionState', vt.connection_state,
  'messages', coalesce((select json_agg(${messageJson} order by m.at, m.id) from message m join thread mt on mt.id = m.thread_id
      join connection mc on mc.id = m.connection_id left join member mb on mb.id = mc.member_id where m.thread_id = vt.id), '[]'::json),
  'colleagueMessages', coalesce((select json_agg(${messageJson} order by m.at, m.id) from message m join thread mt on mt.id = m.thread_id
      join connection mc on mc.id = m.connection_id left join member mb on mb.id = mc.member_id
      where mt.person_id = vt.person_id and mt.id <> vt.id and m.direction = 'out' and mc.member_id <> $1), '[]'::json),
  'contact', ${contactJson},
  'notes', coalesce((select json_agg(json_build_object('id', n.id, 'text', n.text, 'author', ${takerJson("nb", iso("n.at"))},
      'at', ${iso("n.at")}, 'sample', n.sample) order by n.at, n.id) from note n join member nb on nb.id = n.author_id
      where (n.subject ->> 'kind' = 'thread' and n.subject ->> 'id' = vt.id)
         or (n.subject ->> 'kind' = 'person' and n.subject ->> 'id' = vt.person_id)), '[]'::json),
  'stages', coalesce((select json_agg(json_build_object('needId', pe.need_id, 'needTitle', split_part(nd.client_text, E'\\n', 1),
      'stage', pe.stage, 'memberId', pe.member_id) order by pe.need_id) from pipeline_entry pe join need nd on nd.id = pe.need_id
      where pe.person_id = vt.person_id), '[]'::json),
  'draft', (select json_build_object('id', d.id, 'text', d.text, 'channel', d.channel, 'status', d.status, 'step', d.step, 'sample', d.sample)
      from message_draft d where d.person_id = vt.person_id and d.status in ('draft', 'approved') order by d.step desc, d.id desc limit 1),
  'sample', vt.sample)`;

/** The `me` object from member alias `me` and membership role. */
export const meJson = `json_build_object('memberId', me.id, 'name', me.name, 'role', (select ms.role from membership ms
  where ms.member_id = me.id and ms.effective_from <= current_date order by ms.effective_from desc, ms.id desc limit 1))`;

export const limitsJson = `json_build_object('silenceCount', $3::int, 'noBlockMonths', $4::int)`;
