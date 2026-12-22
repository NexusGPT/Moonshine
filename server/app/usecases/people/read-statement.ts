/* The one database read of every People and candidate screen: ONE statement.

   In: db, { memberId (the signed-in person), needId (or null: the latest open need the caller may see),
   personId (or null), withRecord (true: also the candidate record of personId) }.
   Out: the raw jsonb values { need, people, crm, needs, views } and, with a record,
   { person, sources, atAgency, notes, activity, mentionable }. */

import type { Database, Rows } from "../../db/database.ts";
import type { Payload } from "../types.ts";
import type { PipelineEntry } from "../../../../src/contracts/types.ts";
export type ListData = Payload<typeof import("../../../../src/contracts/screens/api-people.ts").peopleReadSchema>;
export type CandidateData = Payload<
  typeof import("../../../../src/contracts/screens/api-people.ts").candidateReadSchema
>;
export type NotesData = Payload<
  typeof import("../../../../src/contracts/screens/api-people.ts").candidateNotesReadSchema
>;
/** One person of the need as PEOPLE_JSON writes it: the row's own fields, before the rank, the status and the counts. */
export type RawPerson = Pick<
  ListData["rows"][number],
  | "person"
  | "reasonLine"
  | "score"
  | "marks"
  | "sources"
  | "decision"
  | "stage"
  | "lastContactAt"
  | "lastContactBy"
  | "sample"
  | "decisionReason"
  | "decisionBy"
  | "decisionAt"
  | "traits"
  | "factorMarks"
  | "crm"
> & {
  stageDates: PipelineEntry["stageDates"];
  interviewAt: string | null;
  ruledOut: Omit<NonNullable<ListData["rows"][number]["ruledOut"]>, "ruleText"> | null;
};
export type MemberRef = { id: string; name: string };
export type Activity = {
  decisions: { at: string; kind: string; reason: string | null; by: MemberRef | null }[];
  ruledOut: {
    at: string;
    rule: string;
    reason: string;
    broughtBack: { by: string; at: string; why: string } | null;
    byName: string | null;
  } | null;
  messages: { at: string; direction: string; sendMode: string | null; channel: string; by: MemberRef | null }[];
};
export type ListRaw = {
  need: ListData["need"];
  people: RawPerson[];
  crm: ListData["crm"];
  needs: ListData["needs"];
  views: ListData["views"];
};
export type RecordRaw = {
  person: CandidateData["person"] | null;
  sources: CandidateData["sources"];
  atAgency: CandidateData["atAgency"];
  notes: (NotesData["notes"][number] & { mentions: MemberRef[] })[];
  activity: Activity;
  mentionable: NotesData["mentionable"];
};
export type PeopleArgs = { memberId: string; needId: string | null; personId?: string | null };
import { NEED_CTES, NEED_JSON, PEOPLE_JSON, CRM_JSON, NEEDS_JSON, VIEWS_JSON } from "./sql.ts";
import {
  CANDIDATE_CTES,
  PERSON_JSON,
  SOURCES_JSON,
  AT_AGENCY_JSON,
  NOTES_JSON,
  ACTIVITY_JSON,
  MENTIONABLE_JSON
} from "./sql-candidate.ts";

const LIST_COLUMNS = `${NEED_JSON} as need, ${PEOPLE_JSON} as people, ${CRM_JSON} as crm, ${NEEDS_JSON} as needs, ${VIEWS_JSON} as views`;
const RECORD_COLUMNS = `${PERSON_JSON} as person, ${SOURCES_JSON} as sources, ${AT_AGENCY_JSON} as at_agency,
  ${NOTES_JSON} as notes, ${ACTIVITY_JSON} as activity, ${MENTIONABLE_JSON} as mentionable`;

export const LIST_SQL = `with ${NEED_CTES} select ${LIST_COLUMNS}`;
export const RECORD_SQL = `with ${NEED_CTES}${CANDIDATE_CTES} select ${LIST_COLUMNS}, ${RECORD_COLUMNS}`;

export function readPeopleData(db: Database, args: PeopleArgs & { withRecord: true }): Promise<ListRaw & RecordRaw>;
export function readPeopleData(db: Database, args: PeopleArgs & { withRecord?: false }): Promise<ListRaw>;
export async function readPeopleData(
  db: Database,
  { memberId, needId, personId = null, withRecord = false }: PeopleArgs & { withRecord?: boolean }
) {
  const { rows }: Rows<ListRaw & RecordRaw> = withRecord
    ? await db.query(RECORD_SQL, [memberId, needId, personId])
    : await db.query(LIST_SQL, [memberId, needId]);
  return rows[0];
}
