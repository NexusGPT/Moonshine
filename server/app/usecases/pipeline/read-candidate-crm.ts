/* The `candidate-crm` read (Interview notes and CRM): ONE statement.
   Inputs: personId, needId. The pipeline entry of that person and need must exist (else null: 404).
   CRM record = the crm_record named by the person's latest `source` of kind CRM, else the row whose id
   is the person id (the key the sample adapter writes). Signed choice 17: notes stay in Moonshine
   (pipeline_entry.notes) and go to CRM; once CRM holds a record (recorded_at set) its values win:
   notes.shown = CRM's notes, lastInterview = CRM's. undoUntil = recordedAt + CRM_UNDO_MINUTES. */

import type { Database, Rows } from "../../db/database.ts";
import type { Payload } from "../types.ts";
export type CrmData = Payload<
  typeof import("../../../../src/contracts/screens/api-pipeline.ts").candidateCrmReadSchema
>;
import { iso, day, needTitle, personName } from "./sql-parts.ts";
import { CRM_UNDO_MINUTES, crmUndoAllowed } from "../../../../src/contracts/index.ts";
import { PRESENTED_MAX } from "../../../../src/contracts/screens/api-pipeline.ts";

const SQL = `
select pe.id as entry_id, pe.stage, pe.stage_dates, ${iso("pe.interview_at")} as interview_at, pe.notes as app_notes,
       p.id as person_id, ${personName("p")} as person_name, p.headline,
       n.id as need_id, ${needTitle("n")} as need_title, c.name as client_name,
       coalesce(bs.detail, p.id) as crm_id, br.kind, br.name as crm_name, br.unit, ${day("br.bench_end")} as bench_end,
       ${day("br.last_interview")} as last_interview, br.interview_notes, ${iso("br.recorded_at")} as recorded_at,
       to_char(br.recorded_at at time zone 'Europe/Brussels', 'FMDD Mon') as recorded_day, coalesce(br.sample, true) as crm_sample,
       ${iso(`br.recorded_at + interval '${CRM_UNDO_MINUTES} minutes'`)} as undo_until,
       (select count(*)::int from pipeline_entry x where x.need_id = n.id and x.stage in ('Presented', 'Accepted')) as presented
  from pipeline_entry pe
  join person p on p.id = pe.person_id
  join need n on n.id = pe.need_id
  left join client c on c.id = n.client_id
  left join lateral (select s.detail from source s where s.person_id = p.id and s.kind = 'CRM' and s.detail is not null
                      order by s.at desc, s.id desc limit 1) bs on true
  left join crm_record br on br.id = coalesce(bs.detail, p.id)
 where pe.person_id = $1::text and pe.need_id = $2::text`;

export async function readCandidateCrm({
  db,
  personId,
  needId,
  now
}: {
  db: Database;
  personId: string;
  needId: string;
  now: string;
}) {
  const {
    rows
  }: Rows<{
    entryId: string;
    stage: CrmData["entry"]["stage"];
    stageDates: CrmData["entry"]["stageDates"];
    interviewAt: string | null;
    appNotes: string | null;
    personId: string;
    personName: string;
    headline: string | null;
    needId: string;
    needTitle: string;
    clientName: string | null;
    crmId: string;
    kind: CrmData["crm"]["kind"];
    crmName: string | null;
    unit: string | null;
    benchEnd: string | null;
    lastInterview: string | null;
    interviewNotes: string | null;
    recordedAt: string | null;
    recordedDay: string | null;
    crmSample: boolean;
    undoUntil: string | null;
    presented: number;
  }> = await db.query(SQL, [personId, needId]);
  const r = rows[0];
  if (!r) return null;
  const recorded = r.recordedAt !== null;
  const chip = recorded
    ? {
        crmId: r.crmId,
        recordedAt: r.recordedAt,
        lastInterview: r.lastInterview,
        label: `In CRM ${r.recordedDay}${r.crmSample ? " · sample" : ""}`,
        sample: r.crmSample
      }
    : null;
  return {
    person: { id: r.personId, name: r.personName, headline: r.headline },
    need: { id: r.needId, title: r.needTitle, clientName: r.clientName },
    entry: { id: r.entryId, stage: r.stage, stageDates: r.stageDates, interviewAt: r.interviewAt },
    notes: {
      app: r.appNotes,
      crm: r.interviewNotes,
      shown: recorded ? r.interviewNotes : r.appNotes,
      source: recorded ? "crm" : "app"
    },
    crm: {
      crmId: r.crmId,
      kind: r.kind,
      name: r.crmName,
      unit: r.unit,
      benchEnd: r.benchEnd,
      lastInterview: r.lastInterview,
      recordedAt: r.recordedAt,
      chip,
      undoUntil: recorded && r.recordedAt !== null && crmUndoAllowed(r.recordedAt, now) ? r.undoUntil : null,
      sample: r.crmSample
    },
    presented: { count: r.presented, max: PRESENTED_MAX, full: r.presented >= PRESENTED_MAX }
  };
}
