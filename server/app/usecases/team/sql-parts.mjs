/* SQL pieces shared by the four screen reads of the team part. Each read stays ONE statement:
   these are CTE texts the reads put in front of their own select.

   Time zone of the week: Europe/Brussels (the preference record holds no time zone; question in the
   handoff). The week runs Monday 00:00 to Sunday 24:00 there (shared number interviews-this-week). */

export const TIME_ZONE = "Europe/Brussels";
/** preference.weeklyTargets.interviews when a member has no preference row (CONTRACT.md shared numbers). */
export const DEFAULT_INTERVIEW_TARGET = 5;
/** Working days in a week: the pace compares interviews x 5 with target x the weekday (Mon 1 .. Fri 5, weekend 5). */
export const WORKDAYS = 5;

/** A timestamptz as the contract's ISO UTC moment with Z, inside a json value. */
export const iso = (/** @type {string} */ expr) =>
  `to_char((${expr}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
/** A date as YYYY-MM-DD inside a json value. */
export const day = (/** @type {string} */ expr) => `to_char(${expr}, 'YYYY-MM-DD')`;

/** The week bounds and the weekday, in the firm's time zone. */
export const WEEK_CTE = `
wk as (
  select (date_trunc('week', now() at time zone '${TIME_ZONE}') at time zone '${TIME_ZONE}') as week_start,
         ((date_trunc('week', now() at time zone '${TIME_ZONE}') + interval '7 days') at time zone '${TIME_ZONE}') as week_end,
         least(extract(isodow from now() at time zone '${TIME_ZONE}')::int, ${WORKDAYS}) as weekday
)`;

/** The membership in force of each member (same rule as the identity part: latest effective_from on or before today, ties by id). */
export const INFORCE_CTE = `
inforce as (
  select distinct on (m.member_id) m.member_id, m.team_id, m.role, m.effective_from
    from membership m
   where m.effective_from <= current_date
     and not exists (select 1 from member x where x.id = m.member_id and x.identity_kind = 'local-removed') /* removed or withdrawn: no membership in force */
   order by m.member_id, m.effective_from desc, m.id desc
)`;

/** The nearest move set for later, per member. */
export const MOVES_CTE = `
moves as (
  select distinct on (m.member_id) m.member_id, m.team_id, m.effective_from, t.name as team_name
    from membership m
    join team t on t.id = m.team_id
   where m.effective_from > current_date
   order by m.member_id, m.effective_from asc, m.id asc
)`;

/** A name reference { id, name } or json null. */
export const nameRef = (/** @type {string} */ idExpr, /** @type {string} */ nameExpr) =>
  `case when ${idExpr} is null then null else jsonb_build_object('id', ${idExpr}, 'name', coalesce(${nameExpr}, ${idExpr})) end`;

/**
 * The CTE `member_rows(member_id, team_id, pending, row)`: one json row per member whose membership in force
 * matches `where` (a condition on `b` = member and `i` = inforce). Needs WEEK_CTE, INFORCE_CTE and MOVES_CTE before it.
 */
export const memberRowsCte = (/** @type {string} */ where) => `
member_rows as (
  select b.id as member_id, i.team_id, pend.pending,
         jsonb_build_object(
           'memberId', b.id, 'name', b.name, 'unit', b.unit, 'role', i.role, 'since', ${day("i.effective_from")},
           'pending', pend.pending,
           'lastRemindedAt', (select ${iso("max(a.at)")} from alert a where a.member_id = b.id and a.kind = 'remind'),
           'moving', (select jsonb_build_object('teamId', mv.team_id, 'teamName', mv.team_name, 'effectiveFrom', ${day("mv.effective_from")})
                        from moves mv where mv.member_id = b.id and mv.team_id <> i.team_id),
           'industries', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'industry', x.industry, 'focus', x.focus) order by x.industry, x.id)
                                     from member_industry x where x.member_id = b.id), '[]'::jsonb),
           'week', jsonb_build_object(
             'openNeeds', (select count(*) from need n where n.owner_member_id = b.id and n.status = 'open'),
             'interviews', iv.n,
             'interviewTarget', tg.t,
             'underPace', iv.n * ${WORKDAYS} < tg.t * wk.weekday,
             'repliesWaiting', (select count(*) from thread th
                                 where th.owner_member_id = b.id and th.status = 'open'
                                   and (select ms.direction from message ms where ms.thread_id = th.id order by ms.at desc, ms.id desc limit 1) = 'in')),
           'accounts', (select jsonb_build_object('connected', count(*) filter (where c.state = 'connected'), 'total', count(*),
                                                  'needRepair', count(*) filter (where c.state <> 'connected'))
                          from connection c where c.member_id = b.id),
           'sample', b.sample
         ) as row
    from member b
    join inforce i on i.member_id = b.id
   cross join wk
   cross join lateral (select count(*)::int as n from pipeline_entry pe
                        where pe.member_id = b.id and pe.interview_at >= wk.week_start and pe.interview_at < wk.week_end) iv
   cross join lateral (select coalesce((select (p.weekly_targets->>'interviews')::int from preference p where p.member_id = b.id), ${DEFAULT_INTERVIEW_TARGET}) as t) tg
   cross join lateral (select (not exists (select 1 from preference p where p.member_id = b.id)
                               and not exists (select 1 from onboarding_step o where o.member_id = b.id and o.status in ('done', 'skipped'))) as pending) pend
   where ${where}
)`;
