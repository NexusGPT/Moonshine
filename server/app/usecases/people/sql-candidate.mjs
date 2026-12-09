/* SQL pieces of the candidate record ($3 = the person id asked for). Appended to NEED_CTES, so the
   record and the list of its need come from ONE statement.
   tp_ids        tp's id and the ids merged into it (their rows count for tp).
   PERSON_JSON   tp as the contract's person, or null.
   SOURCES_JSON  every source of tp (kind, detail, at), first arrival first.
   AT_AGENCY_JSON the other needs the caller may see where tp has a stage or a decision.
   NOTES_JSON    the notes on tp, newest first, with author and mentioned names.
   ACTIVITY_JSON raw events: every decision of tp on the need, the rule out and its return, the notes,
                 every message of tp's threads (who sent it: the member of the connection).
   MENTIONABLE_JSON the members of the caller's team in force (else every member), for the @ picker. */

import { iso, PERSON_OBJ, MEMBER_REF } from "./sql.mjs";
import { needTitleSql } from "../search/sql.mjs";

export const CANDIDATE_CTES = `,
  tp as (select p.* from person p where p.id = coalesce((select winner from mg where mg.id = $3::text), $3::text, (
    select ev.person_id from ev join person pp on pp.id = ev.person_id
    left join sc on sc.person_id = ev.person_id left join ro on ro.person_id = ev.person_id
    where (ro.id is null or ro.brought_back is not null) order by sc.value desc nulls last, ev.person_id collate "C" limit 1))),
  tp_ids as (select id from tp union select mg.id from mg join tp on tp.id = mg.winner)`;

export const PERSON_JSON = `(select ${PERSON_OBJ("tp")} from tp)`;

export const SOURCES_JSON = `coalesce((select jsonb_agg(jsonb_build_object('kind', s.kind, 'detail', s.detail, 'at', ${iso("s.at")}) order by s.at, s.id)
  from source s where s.person_id in (select id from tp_ids)), '[]'::jsonb)`;

export const AT_AGENCY_JSON = `coalesce((select jsonb_agg(jsonb_build_object('needId', v.id, 'title', ${needTitleSql("v")}, 'clientName', vc.name,
    'stage', (select pe2.stage from pipeline_entry pe2 where pe2.need_id = v.id and pe2.person_id in (select id from tp_ids) limit 1),
    'decision', (select d2.kind from decision d2 where d2.need_id = v.id and d2.person_id in (select id from tp_ids) order by d2.at desc, d2.id desc limit 1))
    order by v.created_at desc, v.id)
  from vis_need v left join client vc on vc.id = v.client_id
  where v.id not in (select id from the_need)
    and (exists (select 1 from pipeline_entry x where x.need_id = v.id and x.person_id in (select id from tp_ids))
      or exists (select 1 from decision x where x.need_id = v.id and x.person_id in (select id from tp_ids)))), '[]'::jsonb)`;

export const NOTES_JSON = `coalesce((select jsonb_agg(jsonb_build_object(
    'id', nt.id, 'subject', nt.subject, 'author', jsonb_build_object('id', nt.author_id, 'name', coalesce(au.name, nt.author_id)),
    'text', nt.text, 'at', ${iso("nt.at")}, 'sample', nt.sample,
    'mentions', coalesce((select jsonb_agg(jsonb_build_object('id', mx.id, 'name', coalesce(mb.name, mx.id)) order by mx.ord)
       from jsonb_array_elements_text(nt.mentions) with ordinality as mx(id, ord) left join member mb on mb.id = mx.id), '[]'::jsonb))
    order by nt.at desc, nt.id desc)
  from note nt left join member au on au.id = nt.author_id
  where nt.subject->>'kind' = 'person' and nt.subject->>'id' in (select id from tp_ids)), '[]'::jsonb)`;

export const ACTIVITY_JSON = `jsonb_build_object(
  'decisions', coalesce((select jsonb_agg(jsonb_build_object('at', ${iso("d.at")}, 'kind', d.kind, 'reason', d.reason,
      'by', case when b.id is null then null else ${MEMBER_REF("b")} end) order by d.at, d.id)
    from decision d join the_need n on n.id = d.need_id left join member b on b.id = d.member_id
    where d.person_id in (select id from tp_ids)), '[]'::jsonb),
  'ruledOut', (select jsonb_build_object('at', ${iso("r.at")}, 'rule', r.rule, 'reason', r.reason, 'broughtBack', r.brought_back,
      'byName', bb.name)
    from ruled_out r join the_need n on n.id = r.need_id left join member bb on bb.id = (r.brought_back->>'by')
    where r.person_id in (select id from tp_ids) order by r.at desc, r.id desc limit 1),
  'messages', coalesce((select jsonb_agg(jsonb_build_object('at', ${iso("m.at")}, 'direction', m.direction, 'sendMode', m.send_mode,
      'channel', t.channel, 'by', case when cb.id is null then null else ${MEMBER_REF("cb")} end) order by m.at, m.id)
    from message m join thread t on t.id = m.thread_id left join connection c on c.id = m.connection_id left join member cb on cb.id = c.member_id
    where t.person_id in (select id from tp_ids)), '[]'::jsonb))`;

export const MENTIONABLE_JSON = `coalesce(
  (select jsonb_agg(${MEMBER_REF("b")} order by b.name, b.id) from member b join member_team bt on bt.member_id = b.id where bt.team_id in (select team_id from my_team)),
  (select jsonb_agg(${MEMBER_REF("b")} order by b.name, b.id) from member b), '[]'::jsonb)`;
