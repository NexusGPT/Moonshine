/* SQL pieces of the People reads. Every piece is text; values always travel as parameters.

   Parameters of every read: $1 = the caller's member id (from the signed-in person, never the request),
   $2 = the need id asked for (null: the caller's latest open need), $3 = the person id asked for (or null).

   NEED_CTES        the need the caller may see ($2, else the latest open one), its criteria, and every
                    person of it with marks, score, sources, decision, stage, last contact, rule out and
                    CRM record.
   NEED_JSON        the need head (jsonb) or null.
   PEOPLE_JSON      the people of the need (jsonb array), unordered: the order is the domain's.
   CRM_JSON       the CRM records of the need's unit no listed person holds (jsonb array).
   NEEDS_JSON       the needs the caller may see, for the need switch.
   VIEWS_JSON       the caller's own saved views. */

import { VISIBLE_NEEDS_CTE, needTitleSql } from "../search/sql.mjs";
import { fold } from "../pool/sql-parts.mjs";

export const iso = (/** @type {string} */ expr) =>
  `to_char((${expr}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const day = (/** @type {string} */ expr) => `to_char(${expr}, 'YYYY-MM-DD')`;
const res = (/** @type {string} */ col) => `coalesce(mg.winner, ${col})`;

export const NEED_CTES = `
  mg as (select merged_person_id as id, winner_person_id as winner from person_merge where not undone),
  ${VISIBLE_NEEDS_CTE.trim()},
  the_need as (
    select v.* from vis_need v
    where case when $2::text is null then v.status = 'open' else v.id = $2::text end
    order by (v.owner_member_id = $1) desc, v.created_at desc, v.id limit 1
  ),
  crit as (select c.* from criterion c join the_need n on n.id = c.need_id),
  ev as (
    select e.* from evaluation e join the_need n on n.id = e.need_id
    where not exists (select 1 from mg where mg.id = e.person_id)
  ),
  dec as (
    select distinct on (${res("d.person_id")}) ${res("d.person_id")} as person_id, d.kind, d.reason, d.at, d.member_id
    from decision d join the_need n on n.id = d.need_id left join mg on mg.id = d.person_id
    order by ${res("d.person_id")}, d.at desc, d.id desc
  ),
  sc as (select s.person_id, s.value from score s join the_need n on n.id = s.need_id),
  pe as (select p.person_id, p.stage, p.stage_dates, p.interview_at from pipeline_entry p join the_need n on n.id = p.need_id),
  ro as (
    select distinct on (r.person_id) r.* from ruled_out r join the_need n on n.id = r.need_id
    order by r.person_id, r.at desc, r.id desc
  ),
  psrc as (
    select ${res("s.person_id")} as person_id, s.kind, s.detail, s.at from source s left join mg on mg.id = s.person_id
    union all
    select ${res("cp.person_id")}, cp.source_kind, null, cp.at from campaign_person cp left join mg on mg.id = cp.person_id
  ),
  sagg as (
    select person_id, jsonb_agg(kind order by first_at, kind) as kinds
    from (select person_id, kind, min(at) as first_at from psrc group by person_id, kind) k group by person_id
  ),
  lc as (
    select distinct on (${res("t.person_id")}) ${res("t.person_id")} as person_id, m.at, bd.name as member_name
    from message m join thread t on t.id = m.thread_id left join member bd on bd.id = t.owner_member_id left join mg on mg.id = t.person_id
    order by ${res("t.person_id")}, m.at desc, m.id
  ),
  bunit as (
    select b.* from crm_record b join the_need n on lower(btrim(b.unit)) = lower(btrim(n.unit))
  ),
  blink as (
    select distinct on (ps.person_id) ps.person_id, b.id as crm_id
    from psrc ps join crm_record b on b.id = ps.detail where ps.kind = 'CRM'
    order by ps.person_id, ps.at, b.id
  ),
  bname as (
    select distinct on (p.id) p.id as person_id, b.id as crm_id
    from ev join person p on p.id = ev.person_id
    join bunit b on ${fold("b.name")} = ${fold("p.first_name || ' ' || p.last_name")}
    order by p.id, b.id
  ),
  pcrm as (
    select x.person_id, b.* from (
      select person_id, crm_id from blink
      union all select person_id, crm_id from bname where person_id not in (select person_id from blink)
    ) x join crm_record b on b.id = x.crm_id
  )`;

export const MEMBER_REF = (/** @type {string} */ alias) =>
  `jsonb_build_object('id', ${alias}.id, 'name', ${alias}.name)`;

export const PERSON_OBJ = (/** @type {string} */ p) => `jsonb_build_object(
  'id', ${p}.id, 'firstName', ${p}.first_name, 'lastName', ${p}.last_name, 'headline', ${p}.headline,
  'location', ${p}.location, 'profileUrl', ${p}.profile_url, 'languages', ${p}.languages,
  'experiences', ${p}.experiences, 'education', ${p}.education, 'notice', ${p}.notice,
  'fetchedAt', ${iso(`${p}.fetched_at`)}, 'sample', ${p}.sample)`;

const CRM_OBJ = (/** @type {string} */ b) => `jsonb_build_object('id', ${b}.id, 'kind', ${b}.kind, 'unit', ${b}.unit,
  'benchEnd', ${day(`${b}.bench_end`)}, 'lastInterview', ${day(`${b}.last_interview`)}, 'sample', true)`;

export const NEED_JSON = `(select jsonb_build_object(
    'id', n.id, 'title', ${needTitleSql("n")}, 'clientName', cl.name, 'unit', n.unit, 'status', n.status,
    'deadline', ${day("n.deadline")}, 'owner', ${MEMBER_REF("ob")}, 'sample', n.sample,
    'criteria', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'text', c.text, 'priority', c.priority, 'factor', c.factor, 'origin', c.origin)
       order by (c.priority = 'must-have') desc, (c.origin = 'added'), c.id) from crit c), '[]'::jsonb))
  from the_need n left join client cl on cl.id = n.client_id join member ob on ob.id = n.owner_member_id)`;

/** One jsonb object per person of the need (merges applied). */
export const PEOPLE_JSON = `coalesce((select jsonb_agg(jsonb_build_object(
    'person', ${PERSON_OBJ("p")},
    'marks', ev.marks, 'traits', ev.traits, 'factorMarks', ev.factor_marks, 'reasonLine', ev.reason_line,
    'score', sc.value,
    'sources', coalesce(sa.kinds, '[]'::jsonb),
    'decision', dec.kind, 'decisionReason', dec.reason, 'decisionAt', ${iso("dec.at")},
    'decisionBy', case when db.id is null then null else ${MEMBER_REF("db")} end,
    'stage', pe.stage, 'stageDates', coalesce(pe.stage_dates, '{}'::jsonb), 'interviewAt', ${iso("pe.interview_at")},
    'lastContactAt', ${iso("lc.at")}, 'lastContactBy', lc.member_name,
    'ruledOut', case when ro.id is null then null else jsonb_build_object(
      'id', ro.id, 'rule', ro.rule, 'reason', ro.reason, 'at', ${iso("ro.at")},
      'broughtBack', case when ro.brought_back is null then null else jsonb_build_object(
        'by', jsonb_build_object('id', ro.brought_back->>'by', 'name', coalesce(bb.name, ro.brought_back->>'by')),
        'at', ro.brought_back->>'at', 'why', ro.brought_back->>'why', 'byYou', (ro.brought_back->>'by') = $1)
      end) end,
    'crm', case when pb.id is null then null else ${CRM_OBJ("pb")} end,
    'sample', (ev.sample and p.sample)))
  from ev join person p on p.id = ev.person_id
  left join sc on sc.person_id = ev.person_id
  left join sagg sa on sa.person_id = ev.person_id
  left join dec on dec.person_id = ev.person_id
  left join member db on db.id = dec.member_id
  left join pe on pe.person_id = ev.person_id
  left join lc on lc.person_id = ev.person_id
  left join ro on ro.person_id = ev.person_id
  left join member bb on bb.id = (ro.brought_back->>'by')
  left join pcrm pb on pb.person_id = ev.person_id), '[]'::jsonb)`;

export const CRM_JSON = `coalesce((select jsonb_agg(jsonb_build_object(
    'crmId', b.id, 'personId', (select bl.person_id from blink bl where bl.crm_id = b.id limit 1), 'name', b.name, 'kind', b.kind, 'unit', b.unit,
    'benchEnd', ${day("b.bench_end")}, 'lastInterview', ${day("b.last_interview")}, 'sources', jsonb_build_array('CRM'), 'sample', true)
    order by b.kind, b.bench_end nulls last, b.last_interview desc nulls last, b.name, b.id)
  from bunit b where b.id not in (select id from pcrm)), '[]'::jsonb)`;

export const NEEDS_JSON = `coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'title', ${needTitleSql("v")}, 'clientName', vc.name, 'status', v.status)
    order by (v.status = 'open') desc, v.created_at desc, v.id)
  from vis_need v left join client vc on vc.id = v.client_id), '[]'::jsonb)`;

export const VIEWS_JSON = `coalesce((select jsonb_agg(jsonb_build_object('id', sv.id, 'name', sv.name, 'list', sv.list, 'sample', sv.sample)
    order by sv.name, sv.id) from saved_view sv where sv.owner_member_id = $1), '[]'::jsonb)`;
