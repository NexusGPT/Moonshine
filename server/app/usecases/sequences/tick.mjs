/*
   It WRITES the follow-up drafts that are due and one alert each. It SENDS NOTHING: each follow-up waits
   for a member's click in Follow-ups due (signed choice 8); this file imports no send function.

   In: { at }, the ports { writeMessage, publish }.
   1. ONE read: every open enrolment (stopped null) due at `at` (nextDueAt <= at) of a PUBLISHED sequence,
      with its step (number = currentStep), the person (current role and company: the open experience), the need's criteria, the owner's signature and
      language, the template case of the person's first draft, the blocks of api-outreach (rule of contact,
      a no within 6 months: its SQL imported, never copied), the follow-up draft and alert already written.
   2. Per enrolment: no step left → stopped 'done'. Said no → stopped 'refused'. A rule of contact →
      skipped, untouched. A draft already written (a repeat tick) → no new draft; its alert is raised only
      when missing. Else the write-message port writes the text in the person's language (an answer in
      another language is a failure of that person only), the signature appended (api-outreach's rule).
   3. ONE transaction: insert each draft (id `fu-<enrolment>-<step>`, step = the step number, status draft,
      on conflict do nothing) and the stops. The draft is the ledger, written BEFORE the alert.
   4. After the commit: raiseAlert 'follow-up due' (id `alert-fu-<enrolment>-<step>`) to the owner for each
      new draft and each draft whose alert is missing; record.changed to the owner.
   Out: { changes, written, stopped, skipped, failed }. A failed person stays due: the next tick retries. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { WriteMessage, WriteMessageInput } from "../outreach/write-step.mjs" */
/** @import { Publish } from "../types.ts" */
/** @import { Change } from "../../../../src/contracts/types.ts" */
/** @import { RuleOfContact } from "../outreach/block-sql.mjs" */
/** An open enrolment due at the tick, with its step, person, owner and blocks (SQL below).
    @typedef {{ id: string, personId: string, sequenceId: string, currentStep: number, needId: string, ownerMemberId: string,
      channel: WriteMessageInput["channel"] | null, stepText: string | null, firstName: string, lastName: string, headline: string | null,
      languages: { name: string, level: string | null }[], currentRole: string | null, currentCompany: string | null,
      signature: string | null, ownerLanguage: "nl" | "en" | "fr" | null, firstCase: WriteMessageInput["template"]["case"] | null, criteria: string[],
      rule: RuleOfContact | null, saidNo: string | null, draftId: string | null, alerted: boolean }} DueEnrolment */
import { raiseAlert } from "../settings/index.mjs";
import { ruleSql, saidNoSql } from "../outreach/block-sql.mjs";
import { personLanguage, monthsBefore } from "../outreach/language.mjs";
import { withSignature } from "../outreach/write-drafts.mjs";
import { DEFAULT_CASE_WITH_NEED, IDS, SAID_NO_MONTHS } from "./constants.mjs";
import { teamOfSql } from "./sql.mjs";

const SQL = `select e.id, e.person_id, e.sequence_id, e.current_step, s.need_id, s.owner_member_id,
  st.channel, st.text as step_text,
  p.first_name, p.last_name, p.headline, p.languages,
  (select x->>'title' from jsonb_array_elements(p.experiences) x where x->>'endDate' is null limit 1) as current_role,
  (select x->>'company' from jsonb_array_elements(p.experiences) x where x->>'endDate' is null limit 1) as current_company,
  pr.signature, pr.language as owner_language,
  (select t."case" from message_draft d join template t on t.id = d.template_id
     where d.person_id = e.person_id and d.need_id = s.need_id and d.step = 1 order by d.id limit 1) as first_case,
  (select coalesce(json_agg(c.text order by c.priority, c.id), '[]'::json) from criterion c where c.need_id = s.need_id) as criteria,
  ${ruleSql("p", "tm.team_id")} as rule, ${saidNoSql("p", "$2")} as said_no,
  (select d.id from message_draft d where d.id = 'fu-' || e.id || '-' || e.current_step) as draft_id,
  exists (select 1 from alert a where a.id = 'alert-fu-' || e.id || '-' || e.current_step) as alerted
from sequence_enrolment e
join sequence s on s.id = e.sequence_id and s.status = 'published'
join person p on p.id = e.person_id
left join sequence_step st on st.sequence_id = s.id and st.number = e.current_step
left join preference pr on pr.member_id = s.owner_member_id
left join lateral (select ${teamOfSql("s.owner_member_id")} as team_id) tm on true
where e.stopped is null and e.next_due_at <= $1
order by e.next_due_at, e.id`;

/**
 * @param {Database} db
 * @param {{ at: string }} input
 * @param {{ writeMessage: WriteMessage, publish: Publish, log?: (line: string) => void }} ports
 */
export async function tick(db, { at }, { writeMessage, publish, log = console.error }) {
  /** @type {Rows<DueEnrolment>} */
  const { rows } = await db.query(SQL, [at, monthsBefore(new Date(at), SAID_NO_MONTHS)]);
  /** @type {{ r: DueEnrolment, reason: string }[]} */
  const stops = [];
  const skipped = [];
  const failed = [];
  const alertsOwed = [];
  /** @type {(DueEnrolment & { stepText: string, channel: NonNullable<DueEnrolment["channel"]> })[]} */
  const jobs = [];
  for (const r of rows) {
    if (r.stepText === null || r.channel === null) {
      stops.push({ r, reason: "done" });
      continue;
    }
    if (r.saidNo) {
      stops.push({ r, reason: "refused" });
      continue;
    }
    if (r.rule) {
      skipped.push({ enrolmentId: r.id, reason: `Do not contact: ${r.rule.reason}` });
      continue;
    }
    if (r.draftId) {
      if (!r.alerted) alertsOwed.push({ r, draftId: r.draftId });
      continue;
    }
    if (r.stepText.trim() === "") {
      failed.push({ enrolmentId: r.id, reason: `step ${r.currentStep} has no text` });
      continue;
    }
    jobs.push({ ...r, stepText: r.stepText, channel: r.channel });
  }

  const today = at.slice(0, 10);
  const answers = await Promise.all(
    jobs.map(
      /** @returns {Promise<{ ok: true, text: string, sample: boolean } | { ok: false, reason: string }>} */
      async r => {
        const language = personLanguage(r.languages, r.ownerLanguage ?? "en").language;
        try {
          const a = await writeMessage({
            language,
            step: r.currentStep,
            channel: r.channel,
            template: { case: r.firstCase ?? DEFAULT_CASE_WITH_NEED, text: r.stepText },
            person: {
              firstName: r.firstName,
              lastName: r.lastName,
              headline: r.headline ?? null,
              currentRole: r.currentRole ?? null,
              currentCompany: r.currentCompany ?? null
            },
            role: null,
            sector: null, // their source needs a database column that waits for the owner
            criteria: r.criteria,
            signature: r.signature ?? "",
            today
          });
          if (a.language !== language)
            throw new Error(`the AI task "write-message" answered in ${a.language}; it was asked for ${language}`);
          return { ok: true, text: withSignature(a.text, r.signature ?? ""), sample: a.sample === true };
        } catch (err) {
          return { ok: false, reason: err instanceof Error ? err.message : String(err) };
        }
      }
    )
  );

  /** @type {Change[]} */
  const changes = [];
  /** @type {{ draftId: string, enrolmentId: string, personId: string, memberId: string }[]} */
  const written = [];
  await db.transaction(async (/** @type {Queryable} */ tx) => {
    for (const [i, r] of jobs.entries()) {
      const a = answers[i];
      if (!a.ok) {
        failed.push({ enrolmentId: r.id, reason: a.reason });
        continue;
      }
      const id = IDS.followUp(r.id, r.currentStep);
      const ins = await tx.query(
        `insert into message_draft (id, person_id, need_id, step, channel, text, status, template_id, sample)
        values ($1, $2, $3, $4, $5, $6, 'draft', null, $7) on conflict (id) do nothing returning id`,
        [id, r.personId, r.needId, r.currentStep, r.channel, a.text, a.sample]
      );
      if (ins.rowCount === 0) continue;
      changes.push({ record: "message-draft", id, field: "text", before: null, after: a.text });
      written.push({ draftId: id, enrolmentId: r.id, personId: r.personId, memberId: r.ownerMemberId });
      alertsOwed.push({ r, draftId: id });
    }
    for (const { r, reason } of stops) {
      const up = await tx.query(
        "update sequence_enrolment set stopped = $2, next_due_at = null where id = $1 and stopped is null",
        [r.id, reason]
      );
      if (up.rowCount)
        changes.push({ record: "sequence-enrolment", id: r.id, field: "stopped", before: null, after: reason });
    }
  });
  for (const f of failed) log(`[app:sequences] tick ${at} enrolment ${f.enrolmentId} not written: ${f.reason}`);

  for (const { r, draftId } of alertsOwed) {
    const id = IDS.alert(r.id, r.currentStep);
    try {
      await raiseAlert(
        db,
        { id, memberId: r.ownerMemberId, kind: "follow-up due", target: { record: "message-draft", id: draftId }, at },
        { publish }
      );
      changes.push({ record: "alert", id, field: "kind", before: null, after: "follow-up due" });
    } catch (err) {
      failed.push({ enrolmentId: r.id, reason: `alert not written: ${err instanceof Error ? err.message : err}` });
      log(`[app:sequences] tick ${at} alert ${id} not written: ${err instanceof Error ? err.message : err}`);
    }
  }
  return { changes, written, stopped: stops.map(({ r, reason }) => ({ enrolmentId: r.id, reason })), skipped, failed };
}
