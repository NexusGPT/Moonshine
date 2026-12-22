/* The scope of a Dashboard read, as SQL common table expressions shared by the four screen reads.
   Parameters every statement binds in this order: $1 the caller's member id, $2 the scope
   ('me' | 'team' | 'all'), $3 the caller's team id (null for none), $4 now (ISO UTC).

   - mem:   each member's membership in force (latest effective_from on or before today, ties by id).
   - sb:    the member ids in scope. me = the caller; team = every member whose membership in force is the
            caller's team; all = every member.
   - pe:    the pipeline_entry rows of the members in scope (shared number "stage-count").
   - ld:    the latest decision per need and person (a decision is a history: the latest row wins).
   - ldo:   ld with its owner (the pipeline entry's member, else the deciding member), owners in scope only.
   - waiting: ldo rows of kind keep with no team_decision row for that need and person
            (the seed's reading of "waiting for a team decision", seed handoff finding 4). */

/** @typedef {(typeof import("../../../../src/contracts/screens/api-dashboard.mjs").DASH_SCOPES)[number]} Scope */
/** @import { Me } from "../types.ts" */

export const SCOPE_CTES = `
mem as (
  select distinct on (member_id) member_id, team_id from membership
  where effective_from <= current_date order by member_id, effective_from desc, id desc
),
sb as (
  select b.id from member b left join mem on mem.member_id = b.id
  where $2::text = 'all' or ($2::text = 'me' and b.id = $1::text) or ($2::text = 'team' and mem.team_id = $3::text)
),
pe as (select * from pipeline_entry where member_id in (select id from sb)),
ld as (
  select distinct on (need_id, person_id) id, need_id, person_id, member_id, kind, reason, at from decision
  order by need_id, person_id, at desc, id desc
),
ldo as (
  select ld.*, coalesce(p.member_id, ld.member_id) as owner_id, p.stage from ld
  left join pipeline_entry p on p.need_id = ld.need_id and p.person_id = ld.person_id
  where coalesce(p.member_id, ld.member_id) in (select id from sb)
),
waiting as (
  select * from ldo where kind = 'keep'
  and not exists (select 1 from team_decision t where t.need_id = ldo.need_id and t.person_id = ldo.person_id)
)`;

/** An ISO UTC time with Z, as the contract wants it, from a timestamptz SQL expression. */
export const iso = (/** @type {string} */ expr) =>
  `to_char((${expr}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/** The title of a need: the first non-empty line of its client text, at most 80 characters. */
export const needTitle = (/** @type {string} */ alias) =>
  `left(coalesce(nullif(btrim(split_part(btrim(${alias}.client_text), E'\\n', 1)), ''), 'Need without a title'), 80)`;

/** A person's display name. */
export const personName = (/** @type {string} */ alias) => `btrim(${alias}.first_name || ' ' || ${alias}.last_name)`;

/** The parameter list of a scoped statement. @param {{ me: Me, scope: Scope, now: string }} args */
export const scopeParams = ({ me, scope, now }) => [me.member.id, scope, me.team?.id ?? null, now];
