/* Use case: the palette's one search over needs and people, limited to what the caller may see.
   In: { db, memberId, text, scope }. One SQL statement. Out: the palette payload (screens/api-search.mjs).
   - needs: the needs the caller may see (VISIBLE_NEEDS_CTE) whose client name or client text holds the text.
   - people: the shared pool (every person, merged-away people left out) whose name or headline holds the
     text; each carries its best context among the caller's visible needs (Replied first, then score).
   No text: the caller's open needs, the people of visible needs who need them (Replied first, then
   score). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-search.mjs").paletteReadSchema>} Data */
import { VISIBLE_NEEDS_CTE, fold, foldSql, needTitleSql } from "./sql.mjs";
import { GO_TO, IDLE_GO, IDLE_DO, LIMITS, commands, NO_RESULT_LINE, noResultChoices } from "./palette-catalogue.mjs";

const FULL_NAME = "p.first_name || ' ' || p.last_name";

export const PALETTE_SQL = `
with ${VISIBLE_NEEDS_CTE},
need_stats as (
  select vn.id, vn.owner_member_id, vn.status, vn.deadline, vn.created_at, vn.sample, c.name as client,
    coalesce(${needTitleSql("vn")}, c.name, 'Need') as title,
    (select count(*) from score s where s.need_id = vn.id)::int as found,
    (select count(*) from score s where s.need_id = vn.id
       and not exists (select 1 from last_decision ld where ld.need_id = vn.id and ld.person_id = s.person_id))::int as to_review,
    (select count(*) from last_decision ld where ld.need_id = vn.id and ld.kind = 'keep')::int as kept,
    (select count(*) from pipeline_entry pe where pe.need_id = vn.id and pe.stage = 'Replied')::int as replied,
    ${foldSql("c.name")} || ' ' || ${foldSql("vn.client_text")} as hay
  from vis_need vn left join client c on c.id = vn.client_id
),
need_hits as (
  select ns.*, row_number() over (order by (ns.status = 'open') desc, (ns.owner_member_id = $1) desc, ns.created_at desc, ns.id) as rn
  from need_stats ns
  where ($2 = '' and ns.status = 'open') or ($2 <> '' and position($2 in ns.hay) > 0)
),
person_ctx as (
  select distinct on (s.person_id) s.person_id, s.need_id, s.value as score, pe.stage, ld.kind as decision, e.reason_line
  from score s join vis_need vn on vn.id = s.need_id
  left join pipeline_entry pe on pe.need_id = s.need_id and pe.person_id = s.person_id
  left join last_decision ld on ld.need_id = s.need_id and ld.person_id = s.person_id
  left join evaluation e on e.need_id = s.need_id and e.person_id = s.person_id
  order by s.person_id, (pe.stage = 'Replied') desc nulls last, s.value desc, s.need_id
),
person_all as (
  select p.id, p.first_name, p.last_name, p.headline, p.location, p.sample, pc.need_id, pc.score, pc.stage, pc.decision, pc.reason_line,
    (pc.person_id is not null) as in_need,
    ${foldSql(FULL_NAME)} as fname, ${foldSql("p.headline")} as fhead
  from person p left join person_ctx pc on pc.person_id = p.id
  where not exists (select 1 from person_merge pm where pm.merged_person_id = p.id and not pm.undone)
),
person_hits as (
  select pa.*, row_number() over (order by
      ($2 = '' and pa.stage = 'Replied') desc,
      ($2 <> '' and (pa.fname like $2 || '%' or pa.fname like '% ' || $2 || '%')) desc,
      pa.score desc nulls last, pa.fname, pa.id) as rn
  from person_all pa
  where ($2 = '' and pa.in_need) or ($2 <> '' and (position($2 in pa.fname) > 0 or position($2 in pa.fhead) > 0))
)
select
  (select coalesce(json_agg(json_build_object(
      'needId', x.id, 'title', x.title, 'client', x.client, 'deadline', to_char(x.deadline, 'YYYY-MM-DD'), 'status', x.status,
      'found', x.found, 'toReview', x.to_review, 'kept', x.kept, 'replied', x.replied, 'sample', x.sample) order by x.rn), '[]'::json)
     from need_hits x where x.rn <= (case when $2 = '' then $4 else $3 end)::int) as needs,
  (select count(*) from need_hits)::int as needs_total,
  (select coalesce(json_agg(json_build_object(
      'personId', x.id, 'name', btrim(x.first_name || ' ' || x.last_name), 'headline', x.headline, 'city', x.location->>'city',
      'needId', x.need_id, 'score', x.score, 'stage', x.stage, 'decision', x.decision, 'reasonLine', x.reason_line, 'sample', x.sample) order by x.rn), '[]'::json)
     from person_hits x where x.rn <= (case when $2 = '' then $6 else $5 end)::int) as people,
  (select count(*) from person_hits)::int as people_total,
  (select coalesce(sum(ns.to_review), 0) from need_stats ns where ns.owner_member_id = $1 and ns.status = 'open')::int as my_to_review,
  (select coalesce(sum(ns.kept), 0) from need_stats ns where ns.owner_member_id = $1 and ns.status = 'open')::int as my_kept`;

/** @type {Record<string, string>} */
const SCOPE_PREFIX = { "@": "people", "#": "needs", ">": "commands" };

/** Reads a typed text: a leading `@`, # or > sets the scope (the drawing's scope keys). */
/** @param {unknown} raw @param {string | null | undefined} scope */
export function readQuery(raw, scope) {
  const text = String(raw ?? "").trim();
  const prefix = SCOPE_PREFIX[text[0]];
  if (prefix) return { text: text.slice(1).trim(), scope: prefix };
  return { text, scope: scope ?? "all" };
}

/** @param {{ db: Database, memberId: string, text: string | null, scope: string }} args */
export async function searchPalette({ db, memberId, text, scope }) {
  const q = fold(text);
  /** @type {Rows<{ needs: Omit<Data["needs"][number], "open">[], needsTotal: number, people: Omit<Data["people"][number], "open">[], peopleTotal: number, myToReview: number, myKept: number }>} */
  const { rows } = await db.query(PALETTE_SQL, [
    memberId,
    q,
    LIMITS.needs,
    LIMITS.idleNeeds,
    LIMITS.people,
    LIMITS.idlePeople
  ]);
  const r = rows[0];
  const inScope = (/** @type {string} */ group) => scope === "all" || scope === group;
  const matches = (/** @type {{ label: string }} */ row) => !q || fold(row.label).includes(q);
  const goTo = inScope("commands") ? (q ? GO_TO.filter(matches) : GO_TO.slice(0, IDLE_GO)) : [];
  const allCommands = commands({ toReview: r.myToReview, kept: r.myKept });
  const cmd = inScope("commands") ? (q ? allCommands.filter(matches) : allCommands.slice(0, IDLE_DO)) : [];
  const people = inScope("people") ? r.people.map(p => ({ ...p, open: { screen: "candidate", id: p.personId } })) : [];
  const needs = inScope("needs") ? r.needs.map(n => ({ ...n, open: { screen: "need-page", id: n.needId } })) : [];
  const found =
    goTo.length + cmd.length + (inScope("people") ? r.peopleTotal : 0) + (inScope("needs") ? r.needsTotal : 0);
  return {
    query: String(text ?? ""),
    scope,
    goTo,
    people,
    needs,
    commands: cmd,
    found,
    noResult: text && found === 0 ? { line: NO_RESULT_LINE, alternatives: noResultChoices(text) } : null
  };
}
