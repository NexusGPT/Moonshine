/* Every statement on campaign_run and on the people a run takes. The caller's right to run the campaign is
   checked before (the tick's guard, or editableCampaign for "Run now").

   openRun: ONE transaction under a per-campaign lock: the same-day guard (a run of this campaign on the same
   Brussels day exists -> no new run; for "Run now", only a run of that day that did not fail counts), then
   the new campaign_run row (counts 0). The run row is written BEFORE the search starts (ledger first).
   takeNeedPeople: the need's evaluated people not yet in the campaign and not ruled out (or brought back),
   taken in at the run's start (source kind = the person's earliest source, else campaign search); then the
   run's counts: found = the need's evaluated people, new = the rows just taken. Written once. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { Profile } from "../../jobs/search-score/sources.mjs" */
import { randomUUID } from "node:crypto";
import { CAMPAIGN_TIME_ZONE } from "../../../../src/contracts/screens/api-campaigns.mjs";

const j = (/** @type {unknown} */ v) => JSON.stringify(v);

const TODAY_RUN_SQL = `select id from campaign_run where campaign_id = $1
  and (at at time zone '${CAMPAIGN_TIME_ZONE}')::date = $2::date and ($3::boolean = false or failure_reason is null)
  order by at desc limit 1`;
const INSERT_RUN_SQL = `insert into campaign_run (id, campaign_id, at, people_found, new_people, asked, missed, failure_reason, sample)
  values ($1, $2, $3, 0, 0, $4, null, null, $5)`;

/** @param {Database} db @param {{ campaignId: string, day: string, at: string, asked: string, manual: boolean, sample: boolean }} args */
export async function openRun(db, { campaignId, day, at, asked, manual, sample }) {
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    await tx.query("select pg_advisory_xact_lock(hashtext('campaign_run:' || $1))", [campaignId]);
    /** @type {Rows<{ id: string }>} */
    const todays = await tx.query(TODAY_RUN_SQL, [campaignId, day, manual]);
    const today = todays.rows[0];
    if (today) return { created: false, runId: today.id };
    const runId = `run-${randomUUID()}`;
    await tx.query(INSERT_RUN_SQL, [runId, campaignId, at, asked, sample]);
    return { created: true, runId };
  });
}

export const failRun = (
  /** @type {Database} */ db,
  /** @type {string} */ runId,
  /** @type {string | undefined} */ reason
) =>
  db.query("update campaign_run set failure_reason = $2 where id = $1", [
    runId,
    String(reason || "the run failed").slice(0, 300)
  ]);

const TAKE_NEED_SQL = `with taken as (
    insert into campaign_person (id, campaign_id, person_id, source_kind, at, sample)
    select 'cp-' || gen_random_uuid(), $1, e.person_id,
      coalesce((select s.kind from source s where s.person_id = e.person_id order by s.at, s.id limit 1), 'campaign search'),
      r.at, e.sample
    from evaluation e cross join campaign_run r
    where r.id = $3 and e.need_id = $2
      and not exists (select 1 from campaign_person cp where cp.campaign_id = $1 and cp.person_id = e.person_id)
      and not exists (select 1 from ruled_out ro where ro.need_id = $2 and ro.person_id = e.person_id and ro.brought_back is null)
    on conflict (campaign_id, person_id) do nothing
    returning 1
  )
  update campaign_run set people_found = (select count(*) from evaluation e where e.need_id = $2),
    new_people = (select count(*) from taken)
  where id = $3 returning people_found, new_people`;

/** @param {Database} db @param {{ campaignId: string, needId: string | null, runId: string }} args */
export async function takeNeedPeople(db, { campaignId, needId, runId }) {
  /** @type {Rows<{ peopleFound: number, newPeople: number }>} */
  const { rows } = await db.query(TAKE_NEED_SQL, [campaignId, needId, runId]);
  return rows[0];
}

const PERSON_SQL = `insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample)
  values ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10, $11, $12) on conflict (id) do nothing`;
const SOURCE_SQL = `insert into source (id, person_id, thread_id, kind, detail, at, sample)
  select $1, $2, null, $3, $4, $5, $6 where not exists (select 1 from source s where s.person_id = $2 and s.kind = $3)`;
const CP_SQL = `insert into campaign_person (id, campaign_id, person_id, source_kind, at, sample)
  values ($1, $2, $3, $4, $5, $6) on conflict (campaign_id, person_id) do nothing returning 1`;

/**
 * A campaign with no need fills the pool (signed choice 9): in ONE transaction with the same-day guard, the
 * run row, then each profile as a person (an existing row is kept), its source (once per kind), and a
 * campaign_person row (people already in the campaign are skipped); found = profiles, new = rows taken.
 * @param {Database} db @param {{ campaignId: string, day: string, at: string, asked: string, manual: boolean, profiles: Profile[] }} args
 */
export async function poolRun(db, { campaignId, day, at, asked, manual, profiles }) {
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    await tx.query("select pg_advisory_xact_lock(hashtext('campaign_run:' || $1))", [campaignId]);
    /** @type {Rows<{ id: string }>} */
    const todays = await tx.query(TODAY_RUN_SQL, [campaignId, day, manual]);
    const today = todays.rows[0];
    if (today) return { created: false, runId: today.id, peopleFound: 0, newPeople: 0 };
    const runId = `run-${randomUUID()}`;
    await tx.query(INSERT_RUN_SQL, [runId, campaignId, at, asked, true]);
    let taken = 0;
    for (const pr of profiles) {
      const p = pr.person;
      await tx.query(PERSON_SQL, [
        p.id,
        p.firstName,
        p.lastName,
        p.headline ?? null,
        p.location ? j(p.location) : null,
        p.profileUrl ?? null,
        j(p.languages ?? []),
        j(p.experiences ?? []),
        j(p.education ?? []),
        p.notice ?? null,
        p.fetchedAt,
        p.sample === true
      ]);
      await tx.query(SOURCE_SQL, [
        `src-${randomUUID()}`,
        p.id,
        pr.sourceKind,
        pr.sourceDetail ?? null,
        at,
        p.sample === true
      ]);
      const cp = await tx.query(CP_SQL, [`cp-${randomUUID()}`, campaignId, p.id, pr.sourceKind, at, p.sample === true]);
      taken += cp.rowCount;
    }
    await tx.query("update campaign_run set people_found = $2, new_people = $3 where id = $1", [
      runId,
      profiles.length,
      taken
    ]);
    return { created: true, runId, peopleFound: profiles.length, newPeople: taken };
  });
}

/** The members of a campaign: who hears that a run finished. */
export async function campaignMemberIds(/** @type {Database} */ db, /** @type {string} */ campaignId) {
  /** @type {Rows<{ memberId: string }>} */
  const { rows } = await db.query(
    "select member_id from campaign_member where campaign_id = $1 order by is_owner desc, member_id",
    [campaignId]
  );
  return rows.map(r => r.memberId);
}
