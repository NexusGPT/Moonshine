/* The one database read of every People and candidate screen: ONE statement.

   In: db, { memberId (the signed-in person), needId (or null: the latest open need the caller may see),
   personId (or null), withRecord (true: also the candidate record of personId) }.
   Out: the raw jsonb values { need, people, crm, needs, views } and, with a record,
   { person, sources, atAgency, notes, activity, mentionable }. */

import { NEED_CTES, NEED_JSON, PEOPLE_JSON, CRM_JSON, NEEDS_JSON, VIEWS_JSON } from "./sql.mjs";
import {
  CANDIDATE_CTES,
  PERSON_JSON,
  SOURCES_JSON,
  AT_AGENCY_JSON,
  NOTES_JSON,
  ACTIVITY_JSON,
  MENTIONABLE_JSON
} from "./sql-candidate.mjs";

const LIST_COLUMNS = `${NEED_JSON} as need, ${PEOPLE_JSON} as people, ${CRM_JSON} as crm, ${NEEDS_JSON} as needs, ${VIEWS_JSON} as views`;
const RECORD_COLUMNS = `${PERSON_JSON} as person, ${SOURCES_JSON} as sources, ${AT_AGENCY_JSON} as at_agency,
  ${NOTES_JSON} as notes, ${ACTIVITY_JSON} as activity, ${MENTIONABLE_JSON} as mentionable`;

export const LIST_SQL = `with ${NEED_CTES} select ${LIST_COLUMNS}`;
export const RECORD_SQL = `with ${NEED_CTES}${CANDIDATE_CTES} select ${LIST_COLUMNS}, ${RECORD_COLUMNS}`;

export async function readPeopleData(db, { memberId, needId, personId = null, withRecord = false }) {
  const { rows } = withRecord
    ? await db.query(RECORD_SQL, [memberId, needId, personId])
    : await db.query(LIST_SQL, [memberId, needId]);
  return rows[0];
}
