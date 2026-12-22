/* Use case: the read of screen `outreach`, in ONE statement.
   In: the caller's member id and team id, optional person ids (People › Contact) and need id, now.
   The batch: the people whose latest decision is Keep on an open need the caller owns, plus every
   person with a draft on such a need, whose stage is none, Sourced, Contacted or Replied.
   Per person: facts, language, source, stage, reason line and marks, block, colleague warning, draft.
   Page: the templates, the caller's LinkedIn line, the Recruiter credits, the signature. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { Preference, PipelineEntry } from "../../../../src/contracts/types.ts" */
/** @import { RuleOfContact, Colleague } from "./block-sql.mjs" */
/** A draft of one person with its template (the keys written in the SQL).
    @typedef {{ id: string, step: number, channel: string, text: string, status: string, templateId: string | null,
      templateCase: string | null, templateLanguage: string | null, sample: boolean }} DraftJson
    One person of the batch (row_to_json keeps the columns' own snake_case names).
    @typedef {{ need_id: string, id: string, first_name: string, last_name: string, headline: string | null,
      location: { city?: string | null, country?: string | null } | null, languages: { name: string, level: string | null }[], sample: boolean,
      stage: PipelineEntry["stage"] | null, draft: DraftJson | null, rule: RuleOfContact | null, said_no: string | null, colleague: Colleague | null,
      source_kind: string | null, evaluation: { reasonLine: string | null, marks: object[] } | null, replied: boolean }} OutreachRow */
import { OUTREACH_STAGES, PER_SEND_MAX, STEP_LABELS, SAY, SAID_NO_MONTHS } from "./constants.mjs";
import { ruleSql, saidNoSql, colleagueSql, blockOf } from "./block-sql.mjs";
import { personLanguage, languageName, monthStartOf, monthsBefore } from "./language.mjs";
import { personFacts, accountOf } from "./rows.mjs";

const SQL = `with mine as (
  select n.id from need n where n.owner_member_id = $1 and n.status = 'open' and ($3::text is null or n.id = $3)
), latest as (
  select distinct on (d.need_id, d.person_id) d.need_id, d.person_id, d.kind
  from decision d where d.need_id in (select id from mine) order by d.need_id, d.person_id, d.at desc, d.id desc
), batch as (
  select need_id, person_id from latest where kind = 'keep'
  union select need_id, person_id from message_draft where need_id in (select id from mine)
), r as (
  select b.need_id, p.id, p.first_name, p.last_name, p.headline, p.location, p.languages, p.sample, pe.stage,
    (select json_build_object('id', d.id, 'step', d.step, 'channel', d.channel, 'text', d.text, 'status', d.status,
        'templateId', t.id, 'templateCase', t."case", 'templateLanguage', t.language, 'sample', d.sample)
      from message_draft d left join template t on t.id = d.template_id
      where d.person_id = p.id and d.need_id = b.need_id order by d.step, d.id desc limit 1) as draft,
    ${ruleSql("p", "$5")} as rule,
    ${saidNoSql("p", "$6")} as said_no,
    ${colleagueSql("p", "$1", "$4")} as colleague,
    (select s.kind from source s where s.person_id = p.id order by s.at desc, s.id limit 1) as source_kind,
    (select json_build_object('reasonLine', e.reason_line, 'marks', e.marks) from evaluation e where e.need_id = b.need_id and e.person_id = p.id limit 1) as evaluation,
    exists (select 1 from thread t join message m on m.thread_id = t.id where t.person_id = p.id and m.direction = 'in') as replied
  from batch b join person p on p.id = b.person_id
  left join pipeline_entry pe on pe.person_id = b.person_id and pe.need_id = b.need_id
  where ($2::text[] is null or b.person_id = any($2::text[])) and coalesce(pe.stage, 'Sourced') = any($7::text[])
)
select
  (select coalesce(json_agg(r order by (r.draft is null), r.last_name, r.first_name, r.id), '[]'::json) from r) as rows,
  (select coalesce(json_agg(json_build_object('id', t.id, 'case', t."case", 'language', t.language) order by t."case", t.language), '[]'::json) from template t) as templates,
  (select json_build_object('connectionId', c.id, 'product', c.product, 'state', c.state) from connection c where c.member_id = $1 and c.product = 'LinkedIn' order by c.id limit 1) as account,
  (select c.inmail_credits_left from connection c where c.member_id = $1 and c.product = 'LinkedIn Recruiter' order by c.id limit 1) as credits_left,
  (select pr.signature from preference pr where pr.member_id = $1) as signature,
  (select pr.language from preference pr where pr.member_id = $1) as member_language`;

/** @param {Queryable} db @param {{ memberId: string, teamId: string|null, personIds: string[]|null, needId: string|null, now: Date }} input */
export async function readOutreach(db, { memberId, teamId, personIds, needId, now }) {
  const params = [
    memberId,
    personIds,
    needId,
    monthStartOf(now),
    teamId,
    monthsBefore(now, SAID_NO_MONTHS),
    OUTREACH_STAGES
  ];
  /** @type {Rows<{ rows: OutreachRow[], templates: { id: string, case: string, language: string }[], account: { connectionId: string, product: string, state: string } | null,
      creditsLeft: number | null, signature: string | null, memberLanguage: Preference["language"] | null }>} */
  const {
    rows: [page]
  } = await db.query(SQL, params);
  const fallback = page.memberLanguage ?? "en";
  const rows = page.rows.map(r => {
    const lang = personLanguage(r.languages, fallback);
    const block = blockOf(r.rule, r.said_no, SAY);
    const draft = r.draft && !(block && r.draft.status !== "sent") ? draftOf(r.draft) : null;
    return {
      person: personFacts(r),
      needId: r.need_id,
      personLanguage: lang.language,
      personLanguageName: languageName(lang.language),
      languageGuessed: lang.guessed,
      source: r.source_kind ?? null,
      stage: r.stage ?? null,
      replied: r.replied || r.stage === "Replied",
      reasonLine: r.evaluation?.reasonLine ?? null,
      marks: r.evaluation?.marks ?? [],
      block,
      warning: r.colleague ? { label: SAY.colleague, memberName: r.colleague.memberName, at: r.colleague.at } : null,
      draft,
      sample: r.sample
    };
  });
  return {
    rows,
    counts: {
      drafts: rows.filter(r => r.draft && r.draft.status !== "sent").length,
      approved: rows.filter(r => r.draft?.status === "approved").length,
      blocked: rows.filter(r => r.block).length,
      warned: rows.filter(r => r.warning).length
    },
    steps: STEP_LABELS,
    templates: page.templates,
    account: accountOf(page.account),
    creditsLeft: page.creditsLeft ?? null,
    perSendMax: PER_SEND_MAX,
    signature: page.signature ?? null
  };
}

function draftOf(/** @type {DraftJson} */ d) {
  const template = d.templateId ? { id: d.templateId, case: d.templateCase, language: d.templateLanguage } : null;
  const language = template?.language ?? null;
  return {
    id: d.id,
    step: d.step,
    channel: d.channel,
    text: d.text,
    status: d.status,
    template,
    language,
    languageName: languageName(language),
    sample: d.sample
  };
}
