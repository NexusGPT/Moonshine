/* SQL pieces shared by the campaign reads. Each read is ONE statement built from these.

   iso(expr)        a timestamptz as ISO UTC with Z.
   bxlDay(expr)     the day of a timestamptz in Europe/Brussels.
   CAMPAIGN_NAME    the campaign's name: the need's title (first line of the client text, ", <client>"),
                    or "Pool, <team>" for a campaign with no need (signed choice 9).
   NEW_SINCE_CTE    per campaign, the moment its last run that took people started ("taken into it by its
                    last run"). New people (shared number `new-people`): rows of campaign_person of the
                    campaign taken at or after that moment (all rows when no such run), whose person has no
                    decision row for the campaign's need (a campaign with no need has no decision).
   RUN_STATE        the run screen's state of one campaign_run row `r`. */

import { CAMPAIGN_TIME_ZONE } from "../../../../src/contracts/screens/api-campaigns.mjs";

export const iso = (/** @type {string} */ expr) =>
  `to_char((${expr}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
export const bxlDay = (/** @type {string} */ expr) => `((${expr}) at time zone '${CAMPAIGN_TIME_ZONE}')::date`;

export const NEED_TITLE = (/** @type {string} */ n, /** @type {string} */ cl) =>
  `left(btrim(substring(btrim(${n}.client_text) from '^[^\\n]*')), 120) || coalesce(', ' || ${cl}.name, '')`;

export const CAMPAIGN_NAME = (
  /** @type {string} */ c,
  /** @type {string} */ n,
  /** @type {string} */ cl,
  /** @type {string} */ t
) =>
  `case when ${c}.need_id is null then 'Pool, ' || coalesce(${t}.name, ${c}.team_id) else coalesce(${NEED_TITLE(n, cl)}, ${c}.need_id) end`;

export const NEW_SINCE_CTE = `
  new_since as (
    select c.id as campaign_id, (select max(r.at) from campaign_run r where r.campaign_id = c.id and r.new_people > 0) as since
    from campaign c
  ),
  new_person as (
    select cp.campaign_id, cp.person_id, cp.at, cp.source_kind
    from campaign_person cp
    join campaign c on c.id = cp.campaign_id
    join new_since ns on ns.campaign_id = cp.campaign_id
    where (ns.since is null or cp.at >= ns.since)
      and (c.need_id is null or not exists (select 1 from decision d where d.need_id = c.need_id and d.person_id = cp.person_id))
  )`;

/** A run is running while its campaign's need holds an open search job started at or after the run. */
export const RUN_STATE = (/** @type {string} */ r, /** @type {string} */ c) => `case
    when ${r}.failure_reason is not null then 'runfailed'
    when ${c}.need_id is not null and ${r}.people_found = 0 and exists (
      select 1 from search_job sj where sj.need_id = ${c}.need_id and sj.status in ('queued', 'running') and sj.started_at >= ${r}.at
    ) then 'running'
    when ${r}.new_people = 0 then 'runnone'
    when ${r}.missed is not null then 'runpartial'
    else 'run' end`;

export const RUN_JSON = (/** @type {string} */ r, /** @type {string} */ c) => `jsonb_build_object(
    'id', ${r}.id, 'campaignId', ${r}.campaign_id, 'at', ${iso(`${r}.at`)}, 'peopleFound', ${r}.people_found,
    'newPeople', ${r}.new_people, 'known', ${r}.people_found - ${r}.new_people, 'asked', ${r}.asked, 'missed', ${r}.missed,
    'failureReason', ${r}.failure_reason, 'state', ${RUN_STATE(r, c)}, 'sample', ${r}.sample)`;

/** The caller's team in force ($1 = the caller's member id). */
export const MY_TEAM_CTE = `
  my_team as (
    select m.team_id from membership m
    where m.member_id = $1 and m.effective_from <= current_date
    order by m.effective_from desc, m.id desc limit 1
  )`;

/** The latest decision of each person for each need. */
export const LATEST_DECISION_CTE = `
  latest_decision as (
    select distinct on (d.need_id, d.person_id) d.need_id, d.person_id, d.kind
    from decision d order by d.need_id, d.person_id, d.at desc, d.id desc
  )`;
