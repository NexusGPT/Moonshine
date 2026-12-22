/* The one database read of every People and candidate screen: ONE statement.

   In: db, { memberId (the signed-in person), needId (or null: the latest open need the caller may see),
   personId (or null), withRecord (true: also the candidate record of personId) }.
   Out: the raw jsonb values { need, people, crm, needs, views } and, with a record,
   { person, sources, atAgency, notes, activity, mentionable }. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @import { PipelineEntry } from "../../../../src/contracts/types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-people.mjs").peopleReadSchema>} ListData */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-people.mjs").candidateReadSchema>} CandidateData */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-people.mjs").candidateNotesReadSchema>} NotesData */
/** One person of the need as PEOPLE_JSON writes it: the row's own fields, before the rank, the status and the counts.
    @typedef {Pick<ListData["rows"][number], "person" | "reasonLine" | "score" | "marks" | "sources" | "decision" | "stage" | "lastContactAt" |
      "lastContactBy" | "sample" | "decisionReason" | "decisionBy" | "decisionAt" | "traits" | "factorMarks" | "crm"> & {
      stageDates: PipelineEntry["stageDates"], interviewAt: string | null,
      ruledOut: Omit<NonNullable<ListData["rows"][number]["ruledOut"]>, "ruleText"> | null }} RawPerson
    A member as MEMBER_REF writes it. @typedef {{ id: string, name: string }} MemberRef
    The raw events of the person's record (ACTIVITY_JSON).
    @typedef {{ decisions: { at: string, kind: string, reason: string | null, by: MemberRef | null }[],
      ruledOut: { at: string, rule: string, reason: string, broughtBack: { by: string, at: string, why: string } | null, byName: string | null } | null,
      messages: { at: string, direction: string, sendMode: string | null, channel: string, by: MemberRef | null }[] }} Activity
    What the one statement answers; the record's values are there when the read asked for the record.
    @typedef {{ need: ListData["need"], people: RawPerson[], crm: ListData["crm"], needs: ListData["needs"], views: ListData["views"] }} ListRaw
    @typedef {{ person: CandidateData["person"] | null, sources: CandidateData["sources"], atAgency: CandidateData["atAgency"],
      notes: (NotesData["notes"][number] & { mentions: MemberRef[] })[], activity: Activity, mentionable: NotesData["mentionable"] }} RecordRaw
    The values the reads take: asked for by a member of the people part.
    @typedef {{ memberId: string, needId: string | null, personId?: string | null }} PeopleArgs */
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

/**
 * @overload
 * @param {Database} db
 * @param {PeopleArgs & { withRecord: true }} args
 * @returns {Promise<ListRaw & RecordRaw>}
 */
/**
 * @overload
 * @param {Database} db
 * @param {PeopleArgs & { withRecord?: false }} args
 * @returns {Promise<ListRaw>}
 */
/**
 * @param {Database} db
 * @param {PeopleArgs & { withRecord?: boolean }} args
 */
export async function readPeopleData(db, { memberId, needId, personId = null, withRecord = false }) {
  /** @type {Rows<ListRaw & RecordRaw>} */
  const { rows } = withRecord
    ? await db.query(RECORD_SQL, [memberId, needId, personId])
    : await db.query(LIST_SQL, [memberId, needId]);
  return rows[0];
}
