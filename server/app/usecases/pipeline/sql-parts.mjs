/* SQL pieces of the pipeline part. Each screen read stays ONE statement: these are CTE texts put in
   front of the read's own select.

   Scope: the dashboard part's SCOPE_CTES (imported, never copied). Parameters every scoped statement
   binds: $1 caller member id, $2 scope (me | team | all), $3 caller team id, $4 now (ISO UTC), then
   $5 the need id filter (null = every need).

   cards: one row per pipeline_entry in scope, with its person, need, client, member, latest decision,
   CRM record and score. A person merged away by an active person_merge is left out (the pool's
   rule). A card is STOPPED when the latest decision for its person and need is a Skip (its reason is
   the "Lost" reason); STUCK when not stopped and its latest stage date is STUCK_DAYS days old or more.
   The CRM record of a person = the crm_record named by its latest `source` row of kind CRM
   (pool's link rule), else the row whose id is the Moonshine person id (the CRM sample adapter's key). */

import { SCOPE_CTES, iso, needTitle, personName } from "../dashboard/scope-sql.mjs";
import { STUCK_DAYS } from "../../../../src/contracts/screens/api-pipeline.mjs";

export { iso, needTitle, personName };

/** A date as YYYY-MM-DD inside a json value. */
export const day = (/** @type {string} */ expr) => `to_char(${expr}, 'YYYY-MM-DD')`;

export const CARD_CTES = `${SCOPE_CTES},
cards as (
  select pe.id, pe.person_id, pe.need_id, pe.member_id, pe.stage, pe.stage_dates, pe.interview_at, pe.notes, pe.sample,
         p.first_name, p.last_name, p.headline, n.client_text, n.client_id, c.name as client_name, b.name as member_name,
         (select max(v::timestamptz) from jsonb_each_text(pe.stage_dates) as x(k, v)) as last_move,
         d.kind as d_kind, d.reason as d_reason, d.at as d_at,
         coalesce(bs.detail, pe.person_id) as crm_id, br.id as br_id, br.recorded_at as br_recorded_at,
         br.last_interview as br_last_interview, br.sample as br_sample, sc.value as score
    from pe
    join person p on p.id = pe.person_id
    join need n on n.id = pe.need_id
    left join client c on c.id = n.client_id
    left join member b on b.id = pe.member_id
    left join ld d on d.need_id = pe.need_id and d.person_id = pe.person_id
    left join lateral (select s.detail from source s where s.person_id = pe.person_id and s.kind = 'CRM' and s.detail is not null
                        order by s.at desc, s.id desc limit 1) bs on true
    left join crm_record br on br.id = coalesce(bs.detail, pe.person_id)
    left join score sc on sc.need_id = pe.need_id and sc.person_id = pe.person_id
   where not exists (select 1 from person_merge m where m.merged_person_id = pe.person_id and not m.undone)
     and ($5::text is null or pe.need_id = $5::text)
),
card_json as (
  select cards.*, (d_kind = 'skip') as is_stopped,
         (coalesce(d_kind, 'keep') <> 'skip' and last_move <= $4::timestamptz - interval '${STUCK_DAYS} days') as is_stuck,
         jsonb_build_object(
           'entryId', id, 'personId', person_id, 'name', ${personName("cards")}, 'headline', headline,
           'needId', need_id, 'needTitle', ${needTitle("cards")}, 'clientName', client_name,
           'member', jsonb_build_object('id', member_id, 'name', coalesce(member_name, member_id)),
           'stage', stage, 'stageDates', stage_dates, 'lastMoveAt', ${iso("last_move")},
           'daysInStage', greatest(0, floor(extract(epoch from ($4::timestamptz - last_move)) / 86400))::int,
           'stuck', (coalesce(d_kind, 'keep') <> 'skip' and last_move <= $4::timestamptz - interval '${STUCK_DAYS} days'),
           'interviewAt', ${iso("interview_at")}, 'notes', notes, 'score', score,
           'crm', case when br_recorded_at is null then null else jsonb_build_object(
             'crmId', br_id, 'recordedAt', ${iso("br_recorded_at")}, 'lastInterview', ${day("br_last_interview")},
             'label', 'In CRM ' || to_char(br_recorded_at at time zone 'Europe/Brussels', 'FMDD Mon') || case when br_sample then ' · sample' else '' end,
             'sample', br_sample) end,
           'stopped', case when d_kind = 'skip' then jsonb_build_object('reason', d_reason, 'at', ${iso("d_at")}) else null end,
           'sample', sample
         ) as card
    from cards
)`;

/** @typedef {(typeof import("../../../../src/contracts/screens/api-pipeline.mjs").PIPELINE_SCOPES)[number]} Scope */
/** @import { Me } from "../types.ts" */

/** Bind list of a card statement: the scope parameters, then the need filter.
    @param {{ me: Me, scope: Scope, now: string, needId?: string | null }} args */
export const cardParams = ({ me, scope, now, needId }) => [
  me.member.id,
  scope,
  me.team?.id ?? null,
  now,
  needId ?? null
];
