/* Use case: write one first-message draft per person (action write-message-draft).
   In: { personIds, needId, templateId, channel }, the caller, now, and the port `writeMessage(input)`.
   1. ONE read: the need (must be the caller's), each person with its block, its current role and company
      (both from the open experience, the one with no end date) and its open step-1 draft, the need's criteria, the caller's signature and language, the templates.
   2. A blocked person gets no draft. Template: the one picked, else "specific mission" in the
      person's language. The task writes in the template's language; an answer in another language
      is refused. The text ends with the signature (appended when the task left it out).
   3. ONE transaction: an open step-1 draft is rewritten (status back to draft), else a new one.
   Out: { changes, written: [{ draftId, personId }], blocked: [{ personId, label }] }. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { WriteMessage, WriteMessageInput } from "./write-step.mjs" */
/** @import { Change, Preference } from "../../../../src/contracts/types.ts" */
/** @import { RuleOfContact } from "./block-sql.mjs" */
/** The one row of SQL: the need, the criteria texts, the caller's preference, the templates and the people.
    @typedef {{ id: string, case: WriteMessageInput["template"]["case"], language: WriteMessageInput["language"], text: string }} Template
    @typedef {{ id: string, firstName: string, lastName: string, headline: string | null, languages: { name: string, level: string | null }[],
      currentRole: string | null, currentCompany: string | null, rule: RuleOfContact | null, saidNo: string | null,
      draft: { id: string, text: string, status: string, templateId: string | null, channel: string } | null }} Candidate
    @typedef {{ need: { id: string } | null, criteria: string[], preference: { signature: string | null, language: Preference["language"] } | null,
      templates: Template[], people: Candidate[] }} Read */
import { randomUUID } from "node:crypto";
import { DEFAULT_CASE_WITH_NEED, SAY, SAID_NO_MONTHS } from "./constants.mjs";
import { ruleSql, saidNoSql, blockOf } from "./block-sql.mjs";
import { personLanguage, monthsBefore } from "./language.mjs";
import { OutreachError } from "./errors.mjs";

const SQL = `select
  (select json_build_object('id', n.id) from need n where n.id = $2 and n.owner_member_id = $1) as need,
  (select coalesce(json_agg(c.text order by c.priority, c.id), '[]'::json) from criterion c where c.need_id = $2) as criteria,
  (select json_build_object('signature', pr.signature, 'language', pr.language) from preference pr where pr.member_id = $1) as preference,
  (select coalesce(json_agg(json_build_object('id', t.id, 'case', t."case", 'language', t.language, 'text', t.text)), '[]'::json) from template t) as templates,
  (select coalesce(json_agg(json_build_object(
      'id', p.id, 'firstName', p.first_name, 'lastName', p.last_name, 'headline', p.headline, 'languages', p.languages,
      'currentRole', (select e->>'title' from jsonb_array_elements(p.experiences) e where e->>'endDate' is null limit 1),
      'currentCompany', (select e->>'company' from jsonb_array_elements(p.experiences) e where e->>'endDate' is null limit 1),
      'rule', ${ruleSql("p", "$4")}, 'saidNo', ${saidNoSql("p", "$5")},
      'draft', (select json_build_object('id', d.id, 'text', d.text, 'status', d.status, 'templateId', d.template_id, 'channel', d.channel)
        from message_draft d where d.person_id = p.id and d.need_id = $2 and d.step = 1 order by d.id limit 1))), '[]'::json)
    from person p where p.id = any($3::text[])) as people`;

/**
 * @param {Database} db
 * @param {{ personIds: string[], needId: string|null, templateId: string|null, channel: WriteMessageInput["channel"] }} input
 * @param {{ memberId: string, teamId: string|null, now: Date, writeMessage: WriteMessage }} deps
 */
export async function writeDrafts(db, input, { memberId, teamId, now, writeMessage }) {
  if (input.needId === null)
    throw new OutreachError("invalid", "Outreach writes drafts for one of your needs: the need is required", "needId");
  /** @type {Rows<Read>} */
  const {
    rows: [read]
  } = await db.query(SQL, [memberId, input.needId, input.personIds, teamId, monthsBefore(now, SAID_NO_MONTHS)]);
  if (!read.need) throw new OutreachError("not-found", SAY.needYours, "needId");
  const missing = input.personIds.filter(id => !read.people.some(p => p.id === id));
  if (missing.length) throw new OutreachError("not-found", `No person with the id ${missing[0]}`, "personIds");
  const picked = input.templateId ? read.templates.find(t => t.id === input.templateId) : null;
  if (input.templateId && !picked)
    throw new OutreachError("not-found", `No template with the id ${input.templateId}`, "templateId");

  const signature = read.preference?.signature ?? "";
  const fallback = read.preference?.language ?? "en";
  /** @type {{ personId: string, label: string }[]} */
  const blocked = [];
  /** @type {{ person: Candidate, template: Template }[]} */
  const jobs = [];
  for (const p of read.people) {
    const block = blockOf(p.rule, p.saidNo, SAY);
    if (block) {
      blocked.push({ personId: p.id, label: block.label });
      continue;
    }
    if (p.draft?.status === "sent") {
      blocked.push({ personId: p.id, label: SAY.alreadySent });
      continue;
    }
    const language = personLanguage(p.languages, fallback).language;
    const template =
      picked ?? read.templates.find(t => t.case === DEFAULT_CASE_WITH_NEED && t.language === language) ?? null;
    if (!template) throw new OutreachError("internal", `No template "${DEFAULT_CASE_WITH_NEED}" in ${language}`, null);
    jobs.push({ person: p, template });
  }
  if (jobs.length === 0) throw new OutreachError("refused", blocked.map(b => b.label).join("; "), "personIds");

  const today = now.toISOString().slice(0, 10);
  const answers = await Promise.all(
    jobs.map(({ person, template }) =>
      writeMessage({
        language: template.language,
        step: 1,
        channel: input.channel,
        template: { case: template.case, text: template.text },
        person: {
          firstName: person.firstName,
          lastName: person.lastName,
          headline: person.headline ?? null,
          currentRole: person.currentRole ?? null,
          currentCompany: person.currentCompany ?? null
        },
        role: null,
        sector: null, // their source needs a database column that waits for the owner
        criteria: read.criteria,
        signature,
        today
      })
    )
  );
  answers.forEach((a, i) => {
    if (a.language !== jobs[i].template.language) {
      throw new OutreachError(
        "internal",
        `The AI task "write-message" answered in ${a.language}; it was asked for ${jobs[i].template.language}`,
        null
      );
    }
  });

  /** @type {Change[]} */
  const changes = [];
  /** @type {{ draftId: string, personId: string }[]} */
  const written = [];
  await db.transaction(async (/** @type {Queryable} */ tx) => {
    for (const [i, { person, template }] of jobs.entries()) {
      const text = withSignature(answers[i].text, signature);
      const old = person.draft;
      const id = old ? old.id : `draft-${randomUUID()}`;
      if (old) {
        await tx.query(
          "update message_draft set text = $2, status = 'draft', template_id = $3, channel = $4, sample = $5 where id = $1",
          [id, text, template.id, input.channel, answers[i].sample === true]
        );
      } else {
        await tx.query(
          "insert into message_draft (id, person_id, need_id, step, channel, text, status, template_id, sample) values ($1, $2, $3, 1, $4, $5, 'draft', $6, $7)",
          [id, person.id, input.needId, input.channel, text, template.id, answers[i].sample === true]
        );
      }
      changes.push({ record: "message-draft", id, field: "text", before: old ? old.text : null, after: text });
      if (old && old.status !== "draft")
        changes.push({ record: "message-draft", id, field: "status", before: old.status, after: "draft" });
      written.push({ draftId: id, personId: person.id });
    }
  });
  return { changes, written, blocked };
}

/** The draft ends with the member's signature: appended on its own paragraph when the task left it out. */
export function withSignature(/** @type {string} */ text, /** @type {string} */ signature) {
  const body = text.trimEnd();
  const sig = signature.trim();
  if (!sig || body.endsWith(sig)) return body;
  return `${body}\n\n${sig}`;
}
