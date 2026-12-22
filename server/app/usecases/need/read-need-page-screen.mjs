/* Screen `need-page`: where one need stands, in ONE statement.
   In: needId (null: the latest open need the caller may see, own first: TARGET_NEED), the caller's member id.
   Out: needPageReadSchema payload, or null when no need matches.
   - criteria: must-haves first; metCount = evaluations of this need whose mark for the criterion is `met`.
   - found, kept, stageCounts, campaign, owners: see COUNTS (sql-fragments.mjs).
   - presented: people whose pipeline_entry for this need is Presented or Accepted.
   - bestPeople: the 5 highest `score.value` of this need, ties by person id. */

/** @import { NeedHeadRow } from "./derive.mjs" */
/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-need.mjs").needPageReadSchema>} Data */
import { NEED_FROM, NEED_HEAD_COLUMNS, COUNTS, TARGET_NEED, VISIBLE_NEEDS } from "./sql-fragments.mjs";
import { needHeadOf, stageCountsOf } from "./derive.mjs";

export const BEST_PEOPLE = 5;
export const CRITERIA_JSON = (
  /** @type {string} */ n
) => `(select coalesce(json_agg(json_build_object('id', cr.id, 'text', cr.text, 'priority', cr.priority,
     'factor', cr.factor, 'origin', cr.origin, 'quote', cr.quote, 'confirmedByClient', cr.confirmed_by_client, 'sample', cr.sample,
     'metCount', (select count(*)::int from evaluation e, jsonb_array_elements(e.marks) mk
        where e.need_id = ${n}.id and mk->>'criterionId' = cr.id and mk->>'status' = 'met'))
     order by cr.priority = 'nice-to-have', cr.origin = 'added', cr.id), '[]'::json) from criterion cr where cr.need_id = ${n}.id)`;
const PERSON_NAME = `btrim(pe.first_name || ' ' || pe.last_name)`;

export const NEED_PAGE_SQL = `with ${VISIBLE_NEEDS} select ${NEED_HEAD_COLUMNS}, ${COUNTS("n")},
  ${CRITERIA_JSON("n")} as criteria,
  (select coalesce(json_agg(json_build_object('personId', pe.id, 'name', ${PERSON_NAME}, 'headline', pe.headline, 'stage', p.stage)
     order by p.stage, pe.id), '[]'::json)
     from pipeline_entry p join person pe on pe.id = p.person_id where p.need_id = n.id and p.stage in ('Presented', 'Accepted')) as presented,
  (select coalesce(json_agg(json_build_object('personId', x.id, 'name', x.name, 'headline', x.headline, 'score', x.value)
     order by x.value desc, x.id), '[]'::json) from (
       select pe.id, ${PERSON_NAME} as name, pe.headline, s.value from score s join person pe on pe.id = s.person_id
       where s.need_id = n.id order by s.value desc, pe.id limit ${BEST_PEOPLE}) x) as best_people
  from ${NEED_FROM}
  where ${TARGET_NEED}`;

/** @param {{ db: Database, needId: string | null, memberId: string }} args */
export async function readNeedPageScreen({ db, needId, memberId }) {
  /** @type {Rows<NeedHeadRow & Pick<Data, "owners" | "criteria" | "found" | "kept" | "presented" | "bestPeople" | "campaign"> & { stageCounts: { [stage: string]: number } }>} */
  const { rows } = await db.query(NEED_PAGE_SQL, [memberId, needId ?? null]);
  const r = rows[0];
  if (!r) return null;
  return {
    need: needHeadOf(r),
    owners: r.owners,
    criteria: r.criteria,
    found: r.found,
    kept: r.kept,
    stageCounts: stageCountsOf(r.stageCounts),
    presented: r.presented,
    bestPeople: r.bestPeople,
    campaign: r.campaign ?? null
  };
}
