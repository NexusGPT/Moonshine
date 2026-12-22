/* Use case: read the Candidate pool (screen `pool`) in ONE SQL statement.

   In: db, the caller's member id, the list query { sources, tab, q }.
   Computation: every pool line (person rows not merged away, plus CRM records no person holds yet),
   each with its sources, CRM facts, last contact, stage, score, last need, campaigns and the other
   record of the same person; then the counts over the whole pool and the lines the query keeps.
   A line is kept when one of its sources is in `sources` (empty = every source), it belongs to `tab`,
   and `q` is in its folded name, role or need label.
   Out: the `pool` payload (poolPayloadSchema). */

import type { Rows, Queryable } from "../../db/database.ts";
import { POOL_CTES, LINE_JSON, fold } from "./sql-parts.ts";
import { SOURCE_KINDS } from "../../../../src/contracts/index.ts";

const TAB_SQL = `(
  $3 = 'all'
  or ($3 = 'bench' and l.crm_kind = 'consultant')
  or ($3 = 'interviewed' and l.crm_kind = 'past candidate')
  or ($3 = 'sourced' and l.sources ? 'campaign search'))`;

const ORDER_SQL = `case when l.crm_kind = 'consultant' then 0 when l.crm_kind = 'past candidate' then 1 else 2 end,
  l.bench_end nulls last, l.score desc nulls last, l.nkey, l.ref_kind, l.ref_id`;

export const POOL_SQL = `with ${POOL_CTES},
kept as (
  select l.* from lines l
  where (cardinality($2::text[]) = 0 or l.sources ?| $2::text[])
    and ${TAB_SQL}
    and ($4::text is null or ${fold("l.first_name || ' ' || l.last_name || ' ' || coalesce(l.role, '') || ' ' || coalesce(l.need_label, '') || ' ' || coalesce(l.client_name, '')")} like '%' || ${fold("$4::text")} || '%')
),
cam as (
  select c.id, c.need_id, c.state, c.pool_first, cl.name as client_name,
    nullif(btrim(substr(split_part(btrim(n.client_text), E'\\n', 1), 1, 80)), '') as need_label,
    (select count(*)::int from campaign_person x where x.campaign_id = c.id) as people, c.created_at
  from campaign c join campaign_member cb on cb.campaign_id = c.id and cb.member_id = $1
  left join need n on n.id = c.need_id left join client cl on cl.id = n.client_id
),
nwc as (
  select n.id, cl.name as client_name, n.created_at,
    nullif(btrim(substr(split_part(btrim(n.client_text), E'\\n', 1), 1, 80)), '') as need_label
  from need n left join client cl on cl.id = n.client_id
  where n.owner_member_id = $1 and n.status = 'open' and not exists (select 1 from campaign c where c.need_id = n.id)
)
select jsonb_build_object(
  'counts', jsonb_build_object(
    'everyone', (select count(*)::int from lines),
    'bench', (select count(*)::int from lines where crm_kind = 'consultant'),
    'interviewed', (select count(*)::int from lines where crm_kind = 'past candidate'),
    'sourced', (select count(*)::int from lines where sources ? 'campaign search'),
    'bySource', (select jsonb_object_agg(k, (select count(*)::int from lines where sources ? k)) from unnest($5::text[]) as k),
    'crmRecords', (select count(*)::int from crm_record),
    'inView', (select count(*)::int from kept),
    'contactedInView', (select count(*)::int from kept where lc_at is not null),
    'averageScoreInView', (select round(avg(score)::numeric, 1)::float8 from kept),
    'twoRecords', (select count(*)::int from kept k join dups d on d.ref_kind = k.ref_kind and d.ref_id = k.ref_id)),
  'rows', (select coalesce(jsonb_agg(${LINE_JSON} order by ${ORDER_SQL}), '[]'::jsonb)
           from kept l left join dups d on d.ref_kind = l.ref_kind and d.ref_id = l.ref_id),
  'campaigns', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'needId', need_id, 'needLabel', need_label,
      'clientName', client_name, 'state', state, 'poolFirst', pool_first, 'people', people) order by created_at desc, id), '[]'::jsonb) from cam),
  'needsWithoutCampaign', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'needLabel', need_label,
      'clientName', client_name) order by created_at desc, id), '[]'::jsonb) from nwc)
) as data`;

export async function readPool(
  db: Queryable,
  { memberId, sources, tab, q }: { memberId: string; sources: string[]; tab: string; q: string | null }
) {
  const { rows }: Rows<{ data: object }> = await db.query(POOL_SQL, [memberId, sources, tab, q, [...SOURCE_KINDS]]);
  return { query: { sources, tab, q }, ...rows[0].data };
}
