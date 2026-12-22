/* The `home` read: every Home item in ONE statement. A figure whose tables hold no row reads 0.
   Binds: $1 caller member id, $2 scope of the team part ('team', or 'me' with no team), $3 team id, $4 now.
   - newPeople: shared number new-people per campaign the caller is a member of (campaign_member). With a need:
     campaign_person rows of the campaign whose person has no decision for that need. No need: rows taken
     in at or after the campaign's last run.
   - campaigns[].people: every person of the campaign; faces: the names of up to 3 of its new people, newest first.
   - replyFirst: the person of the newest thread counted in repliesWaiting, or null. keptNames: up to 3 names of keptNotContacted.
   - repliesWaiting: shared number (threads owned by the caller, open, latest message in).
   - interviews: shared number interviews-this-week of the caller (team part's WEEK_CTE, Brussels).
   - stageCounts: shared number stage-count, scope the caller. stuck: the caller's cards with no move for 7 days.
   - keptNotContacted: the caller's cards at Sourced whose person has no message (shared number last-contact: none).
     lastContactAt: the latest last-contact over the caller's pipeline people.
   - accounts / warnings: the caller's connections; a warning per line stopped or out of date, with the
     latest connection_event of kind stopped (its time and reason).
   - setup: the three first sign-in steps (missing = open); open = a step not done; accountsMissing = products
     with no connected line.
   - notices: unread alerts of kind remind, with the partner who sent it (alert.target {record member, id}).
   - team (partner with a team only): decisions waiting = the dashboard part's `waiting` CTE, team scope;
     under the day's pace = the team part's member_rows `week.underPace` rule; accounts stopped = lines of
     the team's members in state stopped. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Me, Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-pipeline.mjs").homeReadSchema>} HomeData */
import { SCOPE_CTES, iso, needTitle } from "../dashboard/scope-sql.mjs";
import { WEEK_CTE, INFORCE_CTE, MOVES_CTE, memberRowsCte, DEFAULT_INTERVIEW_TARGET } from "../team/sql-parts.mjs";
import { STAGES, PRODUCTS } from "../../../../src/contracts/base.mjs";
import { STUCK_DAYS } from "../../../../src/contracts/screens/api-pipeline.mjs";

const SQL = `with ${SCOPE_CTES}, ${WEEK_CTE}, ${INFORCE_CTE}, ${MOVES_CTE}, ${memberRowsCte("i.team_id = $3::text")},
mine as (select * from pipeline_entry x
          where x.member_id = $1::text
            and not exists (select 1 from person_merge m where m.merged_person_id = x.person_id and not m.undone)),
camp as (
  select c.id, c.need_id, n.client_text,
         case when c.need_id is not null then
           (select count(*)::int from campaign_person cp where cp.campaign_id = c.id
             and not exists (select 1 from decision d where d.need_id = c.need_id and d.person_id = cp.person_id))
         else
           (select count(*)::int from campaign_person cp where cp.campaign_id = c.id
             and cp.at >= (select max(r.at) from campaign_run r where r.campaign_id = c.id))
         end as n,
         (select count(*)::int from campaign_person cp where cp.campaign_id = c.id) as people,
         (select coalesce(jsonb_agg(q.name), '[]'::jsonb) from (
            select btrim(p.first_name || ' ' || p.last_name) as name
              from campaign_person cp join person p on p.id = cp.person_id
             where cp.campaign_id = c.id and (
               (c.need_id is not null and not exists (select 1 from decision d where d.need_id = c.need_id and d.person_id = cp.person_id))
               or (c.need_id is null and cp.at >= (select max(r.at) from campaign_run r where r.campaign_id = c.id)))
             order by cp.at desc, p.id limit 3) q) as faces
    from campaign c
    join campaign_member cb on cb.campaign_id = c.id and cb.member_id = $1::text
    left join need n on n.id = c.need_id
),
lastc as (
  select max(ms.at) as at from message ms join thread th on th.id = ms.thread_id
   where th.person_id in (select person_id from mine)
)
select
  (select jsonb_build_object('memberId', b.id, 'name', b.name) from member b where b.id = $1::text) as me,
  coalesce((select jsonb_agg(jsonb_build_object('campaignId', camp.id, 'needId', camp.need_id,
              'title', case when camp.need_id is null then 'Pool search' else ${needTitle("camp")} end, 'count', camp.n,
              'people', camp.people, 'faces', camp.faces) order by camp.id) from camp), '[]'::jsonb) as campaigns,
  (select jsonb_build_object('threadId', th.id, 'personId', p.id, 'name', btrim(p.first_name || ' ' || p.last_name))
     from thread th join person p on p.id = th.person_id
    where th.owner_member_id = $1::text and th.status = 'open'
      and (select ms.direction from message ms where ms.thread_id = th.id order by ms.at desc, ms.id desc limit 1) = 'in'
    order by (select max(ms.at) from message ms where ms.thread_id = th.id) desc, th.id limit 1) as reply_first,
  coalesce((select jsonb_agg(q.name) from (
     select btrim(p.first_name || ' ' || p.last_name) as name from mine join person p on p.id = mine.person_id
      where mine.stage = 'Sourced'
        and not exists (select 1 from message ms join thread th on th.id = ms.thread_id where th.person_id = mine.person_id)
      order by p.last_name, p.id limit 3) q), '[]'::jsonb) as kept_names,
  (select count(*)::int from thread th where th.owner_member_id = $1::text and th.status = 'open'
     and (select ms.direction from message ms where ms.thread_id = th.id order by ms.at desc, ms.id desc limit 1) = 'in') as replies_waiting,
  (select count(*)::int from mine, wk where mine.interview_at >= wk.week_start and mine.interview_at < wk.week_end) as interviews,
  coalesce((select (p.weekly_targets->>'interviews')::int from preference p where p.member_id = $1::text), ${DEFAULT_INTERVIEW_TARGET}) as target,
  coalesce((select jsonb_object_agg(stage, n) from (select stage, count(*)::int as n from mine group by stage) s), '{}'::jsonb) as stage_counts,
  (select count(*)::int from mine
    where (select max(v::timestamptz) from jsonb_each_text(mine.stage_dates) as x(k, v)) <= $4::timestamptz - interval '${STUCK_DAYS} days'
      and coalesce((select d.kind from ld d where d.need_id = mine.need_id and d.person_id = mine.person_id), 'keep') <> 'skip') as stuck,
  (select count(*)::int from need n where n.owner_member_id = $1::text and n.status = 'open') as open_needs,
  (select count(*)::int from mine where mine.stage = 'Sourced'
     and not exists (select 1 from message ms join thread th on th.id = ms.thread_id where th.person_id = mine.person_id)) as kept_not_contacted,
  (select ${iso("at")} from lastc) as last_contact_at,
  (select count(*)::int from connection c where c.member_id = $1::text and c.state = 'connected') as acc_connected,
  (select count(*)::int from connection c where c.member_id = $1::text) as acc_total,
  (select ${iso("max(c.last_test_at)")} from connection c where c.member_id = $1::text) as acc_last_test,
  coalesce((select jsonb_agg(jsonb_build_object('connectionId', c.id, 'product', c.product, 'state', c.state,
              'since', ${iso("ev.at")}, 'reason', ev.reason) order by c.product)
     from connection c
     left join lateral (select e.at, e.reason from connection_event e where e.connection_id = c.id and e.kind = 'stopped'
                         order by e.at desc, e.id desc limit 1) ev on true
    where c.member_id = $1::text and c.state in ('stopped', 'out of date')), '[]'::jsonb) as warnings,
  coalesce((select jsonb_object_agg(o.step::text, o.status) from onboarding_step o where o.member_id = $1::text), '{}'::jsonb) as steps,
  coalesce((select jsonb_agg(distinct c.product) from connection c where c.member_id = $1::text and c.state = 'connected'), '[]'::jsonb) as products_connected,
  coalesce((select jsonb_agg(jsonb_build_object('alertId', a.id, 'kind', a.kind,
              'from', case when a.target->>'record' = 'member' then jsonb_build_object('id', a.target->>'id', 'name', coalesce(fb.name, a.target->>'id')) else null end,
              'at', ${iso("a.at")}) order by a.at desc, a.id)
     from alert a left join member fb on fb.id = a.target->>'id'
    where a.member_id = $1::text and a.kind = 'remind' and not a.read), '[]'::jsonb) as notices,
  (select count(*)::int from alert a where a.member_id = $1::text and not a.read) as unread_alerts,
  (select count(*)::int from waiting) as decisions_waiting,
  coalesce((select jsonb_agg(jsonb_build_object('id', mr.member_id, 'name', mr.row->>'name') order by mr.row->>'name')
     from member_rows mr where (mr.row->'week'->>'underPace')::boolean), '[]'::jsonb) as under_pace,
  (select count(*)::int from connection c where c.state = 'stopped' and c.member_id in (select id from sb)) as team_stopped`;

const plural = (/** @type {number} */ n, /** @type {string} */ one, /** @type {string} */ many) =>
  `${n} ${n === 1 ? one : many}`;

/** @param {{ db: Database, me: Me, now: string }} args */
export async function readHome({ db, me, now }) {
  const teamId = me.team?.id ?? null;
  /** @type {Rows<{
   *   me: { memberId: string, name: string }, campaigns: HomeData["newPeople"]["campaigns"], repliesWaiting: number,
   *   replyFirst: HomeData["replyFirst"], keptNames: string[], interviews: number, target: number,
   *   stageCounts: { [stage: string]: number }, stuck: number, openNeeds: number, keptNotContacted: number,
   *   lastContactAt: string | null, accConnected: number, accTotal: number, accLastTest: string | null,
   *   warnings: HomeData["warnings"], steps: { [step: string]: string }, productsConnected: string[],
   *   notices: HomeData["notices"], unreadAlerts: number, decisionsWaiting: number,
   *   underPace: { id: string, name: string }[], teamStopped: number
   * }>} */
  const { rows } = await db.query(SQL, [me.member.id, teamId ? "team" : "me", teamId, now]);
  const r = rows[0];
  const steps = [1, 2, 3].map(step => ({ step, status: r.steps[String(step)] ?? "open" }));
  const partner = me.role === "partner" && teamId !== null;
  return {
    me: {
      memberId: r.me.memberId,
      name: r.me.name,
      firstName: r.me.name.split(/\s+/)[0],
      role: me.role ?? null,
      teamId
    },
    newPeople: { total: r.campaigns.reduce((n, c) => n + c.count, 0), campaigns: r.campaigns },
    repliesWaiting: r.repliesWaiting,
    replyFirst: r.replyFirst ?? null,
    keptNames: r.keptNames,
    interviews: { count: r.interviews, target: r.target, label: `${r.interviews} of ${r.target}` },
    stageCounts: STAGES.map(stage => ({ stage, count: r.stageCounts[stage] ?? 0 })),
    stuck: r.stuck,
    openNeeds: r.openNeeds,
    keptNotContacted: r.keptNotContacted,
    lastContactAt: r.lastContactAt,
    accounts: { connected: r.accConnected, total: r.accTotal, lastTestAt: r.accLastTest },
    warnings: r.warnings,
    setup: {
      open: steps.some(s => s.status !== "done"),
      steps,
      accountsMissing: PRODUCTS.filter(p => !r.productsConnected.includes(p))
    },
    notices: r.notices,
    unreadAlerts: r.unreadAlerts,
    team: partner
      ? {
          teamId,
          decisionsWaiting: r.decisionsWaiting,
          decisionsLabel: `${plural(r.decisionsWaiting, "decision waits", "decisions wait")} for the team`,
          underPace: r.underPace,
          underPaceLabel: `${plural(r.underPace.length, "member", "members")} under the day's pace`,
          accountsStopped: r.teamStopped,
          accountsStoppedLabel: `${plural(r.teamStopped, "account", "accounts")} stopped in the team`
        }
      : null
  };
}
