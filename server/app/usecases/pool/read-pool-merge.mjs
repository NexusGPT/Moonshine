/* Use case: read "Two records of one person" (screen `pool-merge`) in ONE SQL statement.

   In: db, which pair: a merge id (left = the merged person, right = the winner), or two refs
   { kind: person|crm, id }, or one ref (its other record), or nothing (the first pair the pool
   flags with "2 records", the person line on the left).
   Computation (SQL): the two raw records with their facts, sources and CRM link; the latest merge
   between their person rows. Then (here, no I/O):
     - winner: the side holding a CRM record when exactly one does ("CRM wins"), else null (the
       member picks; default left);
     - one row per fact of MERGE_FACTS: both values, same or not; `choice` false when the values are
       the same or when the fact is a CRM fact and a side holds CRM; `keep` = the side that stays;
     - the signals: name (folded), town, employers (one company in common), phone (no record holds
       one: null).
   Out: the `pool-merge` payload (poolMergePayloadSchema). */

import { POOL_CTES, fold, iso, day } from "./sql-parts.mjs";
import { MERGE_FACTS, CRM_FACTS, MERGE_UNDO_MINUTES } from "../../../../src/contracts/screens/api-pool.mjs";

const LINKEDIN_KINDS = ["campaign search", "LinkedIn inbound", "LinkedIn job post"];

export const POOL_MERGE_SQL = `with ${POOL_CTES},
m0 as (select * from person_merge where id = $1::text),
a as (
  select 'person'::text as kind, merged_person_id as id from m0
  union all select $2::text, $3::text where $1::text is null and $3::text is not null
  union all (select d.ref_kind, d.ref_id from dups d join lines l on l.ref_kind = d.ref_kind and l.ref_id = d.ref_id
             where $1::text is null and $3::text is null order by (l.crm_id is not null), d.ref_kind desc, d.ref_id limit 1)
),
b as (
  select 'person'::text as kind, winner_person_id as id from m0
  union all select $4::text, $5::text where $1::text is null and $5::text is not null
  union all (select d.other->>'kind', d.other->>'id' from dups d join a on d.ref_kind = a.kind and d.ref_id = a.id
             where $1::text is null and $5::text is null limit 1)
),
side as (select 'left'::text as side, kind, id from (select * from a limit 1) x
         union all select 'right', kind, id from (select * from b limit 1) y),
rec as (
  select s.side, s.kind, s.id, p.id as person_id,
    coalesce(p.id, (select z.person_id from source z where z.kind = 'CRM' and z.detail = s.id order by z.at, z.id limit 1)) as pid,
    p.first_name, p.last_name, p.headline, p.location->>'city' as city, p.experiences, p.profile_url, p.fetched_at, p.sample as psample,
    (select string_agg(x->>'name', ', ' order by o) from jsonb_array_elements(coalesce(p.languages, '[]')) with ordinality as e(x, o)) as languages,
    bo.id as crm_id, bo.name as bname, bo.bench_end, bo.last_interview, bo.interview_notes,
    case when s.kind = 'crm' then '["CRM"]'::jsonb else (
      select coalesce(jsonb_agg(k order by f, k), '[]'::jsonb) from (
        select kind as k, min(at) as f from (
          select kind, at from source where person_id = p.id union all select source_kind, at from campaign_person where person_id = p.id
        ) u group by kind) v) end as sources
  from side s
  left join person p on s.kind = 'person' and p.id = s.id
  left join lateral (select z.detail from source z where z.kind = 'CRM' and z.person_id = p.id order by z.at, z.id limit 1) lk on true
  left join crm_record bo on bo.id = case when s.kind = 'crm' then s.id else lk.detail end
  where p.id is not null or (s.kind = 'crm' and bo.id is not null)
),
ms as (
  select pm.*, bd.name as by_name from person_merge pm left join member bd on bd.id = pm."by"
  where pm.id = $1::text or ($1::text is null and exists (
    select 1 from rec r1 join rec r2 on r1.side = 'left' and r2.side = 'right'
    where (pm.winner_person_id = r1.pid and pm.merged_person_id = r2.pid) or (pm.winner_person_id = r2.pid and pm.merged_person_id = r1.pid)))
  order by pm.at desc, pm.id limit 1
)
select jsonb_build_object(
  'records', (select coalesce(jsonb_agg(jsonb_build_object(
      'side', r.side, 'kind', r.kind, 'id', r.id, 'personId', r.person_id, 'pid', r.pid,
      'name', case when r.crm_id is not null then r.bname else btrim(r.first_name || ' ' || r.last_name) end,
      'nkey', ${fold("case when r.crm_id is not null then r.bname else r.first_name || ' ' || r.last_name end")},
      'role', r.headline, 'city', r.city, 'since', r.experiences->0->>'startDate',
      'employers', coalesce((select jsonb_agg(x->>'company') from jsonb_array_elements(coalesce(r.experiences, '[]')) as e(x)), '[]'::jsonb),
      'languages', r.languages,
      'freeFrom', case when r.crm_id is not null then ${day("r.bench_end")} else r.experiences->0->>'endDate' end,
      'lastInterview', ${day("r.last_interview")}, 'notes', r.interview_notes, 'crmId', r.crm_id,
      'profileUrl', r.profile_url, 'fetchedAt', ${iso("r.fetched_at")}, 'sources', r.sources,
      'sample', coalesce(r.psample, true)) order by r.side), '[]'::jsonb) from rec r),
  'merge', (select jsonb_build_object('id', id, 'winnerPersonId', winner_person_id, 'mergedPersonId', merged_person_id,
      'factsKept', facts_kept, 'by', "by", 'byName', by_name, 'at', ${iso("at")}, 'undone', undone,
      'undoUntil', ${iso(`at + interval '${MERGE_UNDO_MINUTES} minutes'`)}) from ms)
) as data`;

/** One side of the pair as the statement writes it (the facts the table shows are text).
    @typedef {{ side: "left" | "right", kind: string, id: string, personId: string | null, pid: string | null, name: string, nkey: string,
      role: string | null, city: string | null, since: string | null, employers: string[], languages: string | null, freeFrom: string | null,
      lastInterview: string | null, notes: string | null, crmId: string | null, profileUrl: string | null, fetchedAt: string | null,
      sources: string[], sample: boolean, location?: undefined }} PoolRecord
    The merge row of the pair, when there is one.
    @typedef {{ id: string, winnerPersonId: string, mergedPersonId: string, factsKept: string[], by: string, byName: string | null,
      at: string, undone: boolean, undoUntil: string }} MergeJson */

const recordKind = (/** @type {PoolRecord} */ r) =>
  r.crmId ? "CRM" : r.profileUrl || r.sources.some(s => LINKEDIN_KINDS.includes(s)) ? "LinkedIn" : "Moonshine";
const norm = (/** @type {string | null | undefined} */ s) => (s ?? "").trim().toLowerCase();

/** The pure part: fact rows, winner and signals from the two raw records. */
/** @param {PoolRecord[]} records @param {MergeJson | null} merge */
export function buildPair(records, merge) {
  const left = records.find(r => r.side === "left");
  const right = records.find(r => r.side === "right");
  if (!left || !right) return null;
  const crmSide = left.crmId && !right.crmId ? "left" : right.crmId && !left.crmId ? "right" : null;
  const winner = merge && !merge.undone ? (merge.winnerPersonId === left.pid ? "left" : "right") : crmSide;
  const kept = new Set(merge?.factsKept ?? []);
  const facts = MERGE_FACTS.map(fact => {
    const l = left[fact] ?? null;
    const r = right[fact] ?? null;
    const same = norm(fact === "name" ? left.nkey : l) === norm(fact === "name" ? right.nkey : r);
    const crmLocked = crmSide !== null && CRM_FACTS.some(c => c === fact);
    const base = winner ?? "left";
    const other = base === "left" ? "right" : "left";
    let keep = base;
    if (crmLocked) keep = crmSide;
    else if (kept.has(fact)) keep = other;
    else if ((base === "left" ? l : r) === null && (other === "left" ? l : r) !== null) keep = other;
    const kr = keep === "left" ? left : right;
    return {
      fact,
      left: l,
      right: r,
      same,
      choice: !same && !crmLocked,
      keep,
      from: l === null && r === null ? null : recordKind(kr)
    };
  });
  const commonEmployer =
    left.employers.length && right.employers.length
      ? left.employers.some(c => right.employers.map(norm).includes(norm(c)))
      : null;
  const signals = [
    { signal: "name", match: left.nkey === right.nkey },
    { signal: "town", match: left.city && right.city ? norm(left.city) === norm(right.city) : null },
    { signal: "employers", match: commonEmployer },
    { signal: "phone", match: null }
  ];
  const rec = (/** @type {PoolRecord} */ r) => ({
    ref: { kind: r.kind, id: r.id },
    personId: r.personId,
    record: recordKind(r),
    sources: r.sources,
    fetchedAt: r.fetchedAt,
    sample: r.sample
  });
  return {
    left: rec(left),
    right: rec(right),
    winner,
    winnerReason: crmSide ? "CRM is the record of truth: its facts stay" : null,
    facts,
    signals,
    merge: merge
      ? {
          id: merge.id,
          winnerPersonId: merge.winnerPersonId,
          mergedPersonId: merge.mergedPersonId,
          factsKept: merge.factsKept,
          by: merge.by,
          byName: merge.byName,
          at: merge.at,
          undone: merge.undone,
          undoUntil: merge.undoUntil
        }
      : null
  };
}

/**
 * @param {import("../../db/database.mjs").Database} db
 * @param {{ mergeId: string | null, a: { kind: string, id: string } | null, b: { kind: string, id: string } | null }} which
 */
export async function readPoolMerge(db, { mergeId, a, b }) {
  /** @type {import("../../db/database.mjs").Rows<{ data: { records: PoolRecord[], merge: MergeJson | null } }>} */
  const { rows } = await db.query(POOL_MERGE_SQL, [
    mergeId,
    a?.kind ?? null,
    a?.id ?? null,
    b?.kind ?? null,
    b?.id ?? null
  ]);
  const { records, merge } = rows[0].data;
  return { pair: buildPair(records, merge) };
}
