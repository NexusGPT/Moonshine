/* SQL pieces shared by the two pool reads. Every piece is text; values always travel as parameters.

   fold(expr)  the name key: lower case, accents removed, hyphens and apostrophes as spaces, spaces
               collapsed. "Aurélie Nguyên-Lefèvre" and "Aurelie Nguyen Lefevre" give one key.
   iso(expr)   a timestamptz as ISO UTC with Z (jsonb would print +00:00).
   day(expr)   a date as YYYY-MM-DD.
   POOL_CTES   the pool lines with every value a line shows; $1 is the caller's member id. */

import { STAGES } from "../../../../src/contracts/index.mjs";

const FOLD_FROM = "ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖòóôõöÙÚÛÜùúûüÇçÑñÝýÿ-’'";
const FOLD_TO = "AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYyy   ";
if ([...FOLD_FROM].length !== [...FOLD_TO].length) throw new Error("fold: the two letter lists differ in length");

const lit = (/** @type {string} */ s) => `'${s.replace(/'/g, "''")}'`;
export const fold = (/** @type {string} */ expr) =>
  `btrim(regexp_replace(lower(translate(${expr}, ${lit(FOLD_FROM)}, ${lit(FOLD_TO)})), '\\s+', ' ', 'g'))`;
export const iso = (/** @type {string} */ expr) =>
  `to_char((${expr}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
export const day = (/** @type {string} */ expr) => `to_char(${expr}, 'YYYY-MM-DD')`;

const STAGE_ARRAY = `array[${STAGES.map(lit).join(", ")}]::text[]`;
const LINKEDIN_SOURCES = `('campaign search', 'LinkedIn inbound', 'LinkedIn job post')`;
/** The person a row of another table counts for: the winner of an active merge, else itself. */
const res = (/** @type {string} */ col) => `coalesce(mg.winner, ${col})`;

/** The CTEs of every pool line, merges applied. Ends with `lines` (one row per line, with `nkey`) and `dups`. */
export const POOL_CTES = `
mg as (select merged_person_id as id, winner_person_id as winner from person_merge where not undone),
psrc as (
  select ${res("s.person_id")} as person_id, s.kind, s.at from source s left join mg on mg.id = s.person_id
  union all
  select ${res("cp.person_id")}, cp.source_kind, cp.at from campaign_person cp left join mg on mg.id = cp.person_id
),
sfirst as (select person_id, kind, min(at) as first_at from psrc group by person_id, kind),
sagg as (
  select person_id, jsonb_agg(kind order by first_at, kind) as sources, bool_or(kind in ${LINKEDIN_SOURCES}) as li
  from sfirst group by person_id
),
blink as (
  select distinct on (${res("s.person_id")}) ${res("s.person_id")} as person_id, b.id as crm_id
  from source s join crm_record b on b.id = s.detail left join mg on mg.id = s.person_id
  where s.kind = 'CRM' order by ${res("s.person_id")}, s.at, b.id
),
lastm as (
  select distinct on (winner_person_id) winner_person_id as wid, merged_person_id as mid, facts_kept as fk
  from person_merge where not undone order by winner_person_id, at desc, id
),
mfrom as (select winner_person_id as person_id, jsonb_agg(id order by at, id) as ids from person_merge where not undone group by winner_person_id),
prow as (
  select 'person'::text as ref_kind, p.id as ref_id, p.id as person_id, bl.crm_id,
    case when lm.fk ? 'name' then mp.first_name else p.first_name end as first_name,
    case when lm.fk ? 'name' then mp.last_name else p.last_name end as last_name,
    case when lm.fk ? 'role' then mp.headline else coalesce(p.headline, mp.headline) end as role,
    case when lm.fk ? 'location' then mp.location->>'city' else coalesce(p.location->>'city', mp.location->>'city') end as city,
    coalesce(sa.sources, '[]'::jsonb) as sources,
    (p.profile_url is not null or mp.profile_url is not null or coalesce(sa.li, false)) as li,
    (p.sample or coalesce(mp.sample, false)) as sample
  from person p
  left join mg on mg.id = p.id
  left join lastm lm on lm.wid = p.id
  left join person mp on mp.id = lm.mid
  left join sagg sa on sa.person_id = p.id
  left join blink bl on bl.person_id = p.id
  where mg.id is null
),
brow as (
  select 'crm'::text, b.id, null::text, b.id,
    split_part(b.name, ' ', 1), btrim(substr(b.name, length(split_part(b.name, ' ', 1)) + 1)),
    null::text, null::text, '["CRM"]'::jsonb, false, true
  from crm_record b
  where not exists (select 1 from source s where s.kind = 'CRM' and s.detail = b.id)
),
allr as (select * from prow union all select * from brow),
lc as (
  select distinct on (${res("t.person_id")}) ${res("t.person_id")} as person_id, m.at, t.owner_member_id, bd.name as member_name, t.channel, m.direction
  from message m join thread t on t.id = m.thread_id left join member bd on bd.id = t.owner_member_id left join mg on mg.id = t.person_id
  order by ${res("t.person_id")}, m.at desc, m.id
),
st as (
  select distinct on (${res("pe.person_id")}) ${res("pe.person_id")} as person_id, pe.stage
  from pipeline_entry pe left join mg on mg.id = pe.person_id
  order by ${res("pe.person_id")}, array_position(${STAGE_ARRAY}, pe.stage) desc, pe.id
),
sc as (
  select distinct on (${res("x.person_id")}) ${res("x.person_id")} as person_id, x.value
  from score x left join mg on mg.id = x.person_id order by ${res("x.person_id")}, x.computed_at desc, x.id
),
ln as (
  select distinct on (${res("cp.person_id")}) ${res("cp.person_id")} as person_id, n.id as need_id,
    nullif(btrim(substr(split_part(btrim(n.client_text), E'\\n', 1), 1, 80)), '') as need_label, cl.name as client_name
  from campaign_person cp join campaign c on c.id = cp.campaign_id join need n on n.id = c.need_id
  left join client cl on cl.id = n.client_id left join mg on mg.id = cp.person_id
  order by ${res("cp.person_id")}, cp.at desc, cp.id
),
cps as (
  select ${res("cp.person_id")} as person_id, jsonb_agg(distinct cp.campaign_id) as ids
  from campaign_person cp left join mg on mg.id = cp.person_id group by ${res("cp.person_id")}
),
ro as (
  select distinct ${res("r.person_id")} as person_id from ruled_out r left join mg on mg.id = r.person_id where r.brought_back is null
),
lines as (
  select r.*, b.kind as crm_kind, b.unit as crm_unit, b.bench_end, b.last_interview,
    lc.at as lc_at, lc.owner_member_id as lc_member, lc.member_name as lc_member_name, lc.channel as lc_channel, lc.direction as lc_direction,
    st.stage, sc.value as score, ln.need_id, ln.need_label, ln.client_name,
    coalesce(cps.ids, '[]'::jsonb) as campaign_ids, coalesce(mfrom.ids, '[]'::jsonb) as merged_from,
    (ro.person_id is not null) as ruled_out,
    ${fold("r.first_name || ' ' || r.last_name")} as nkey
  from allr r
  left join crm_record b on b.id = r.crm_id
  left join lc on lc.person_id = r.person_id
  left join st on st.person_id = r.person_id
  left join sc on sc.person_id = r.person_id
  left join ln on ln.person_id = r.person_id
  left join cps on cps.person_id = r.person_id
  left join mfrom on mfrom.person_id = r.person_id
  left join ro on ro.person_id = r.person_id
),
dups as (
  select l1.ref_kind, l1.ref_id,
    (array_agg(jsonb_build_object('kind', l2.ref_kind, 'id', l2.ref_id) order by l2.ref_kind, l2.ref_id))[1] as other
  from lines l1 join lines l2 on l2.nkey = l1.nkey and (l2.ref_kind, l2.ref_id) <> (l1.ref_kind, l1.ref_id)
  where l1.nkey <> ''
  group by l1.ref_kind, l1.ref_id
)`;

/** One pool line as the wire object (poolRowSchema), from `lines l` left-joined to `dups d`. */
export const LINE_JSON = `jsonb_build_object(
  'ref', jsonb_build_object('kind', l.ref_kind, 'id', l.ref_id),
  'personId', l.person_id, 'firstName', l.first_name, 'lastName', l.last_name, 'role', l.role, 'city', l.city,
  'sources', l.sources,
  'records', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from unnest(array[
      case when l.li then 'LinkedIn' end, case when l.crm_id is not null then 'CRM' end,
      case when not l.li and l.crm_id is null then 'Moonshine' end]) as k where k is not null),
  'crm', case when l.crm_id is null then null else jsonb_build_object('id', l.crm_id, 'kind', l.crm_kind,
      'unit', l.crm_unit, 'benchEnd', ${day("l.bench_end")}, 'lastInterview', ${day("l.last_interview")}, 'sample', true) end,
  'freeFrom', ${day("l.bench_end")},
  'lastNeed', case when l.need_id is null then null else jsonb_build_object('needId', l.need_id, 'needLabel', l.need_label, 'clientName', l.client_name) end,
  'lastContact', case when l.lc_at is null then null else jsonb_build_object('at', ${iso("l.lc_at")}, 'memberId', l.lc_member,
      'memberName', l.lc_member_name, 'channel', l.lc_channel, 'direction', l.lc_direction) end,
  'stage', l.stage, 'score', l.score, 'ruledOut', l.ruled_out, 'campaignIds', l.campaign_ids, 'mergedFrom', l.merged_from,
  'twoRecords', d.other, 'sample', l.sample)`;
