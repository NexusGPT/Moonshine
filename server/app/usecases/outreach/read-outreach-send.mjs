/* Use case: the read of screen `outreach-send`, in ONE statement.
   Recipients: the caller's approved drafts on open needs they own, plus drafts sent in the last
   SENT_SHOWN_HOURS (shown with their dry-run line). `me`: the caller, whose member id signs the confirm. Per recipient: who, the text, the channel, the
   stage, the language, the colleague warning, the block. Page: the LinkedIn line it leaves from and
   what stops it, the Recruiter credits (shared number credits-left), the checks. */

/** @import { Queryable, Rows } from "../../db/database.mjs" */
/** @import { PipelineEntry } from "../../../../src/contracts/types.ts" */
/** @import { RuleOfContact, Colleague } from "./block-sql.mjs" */
/** One recipient: an approved or recently sent draft with its person (row_to_json keeps the columns' own names).
    @typedef {{ draft_id: string, need_id: string, channel: string, text: string, status: string, language: string | null, id: string,
      first_name: string, last_name: string, headline: string | null, location: { city?: string | null, country?: string | null } | null,
      sample: boolean, stage: PipelineEntry["stage"] | null, sent: { at: string, sendMode: string } | null,
      rule: RuleOfContact | null, said_no: string | null, colleague: Colleague | null }} Recipient */
import { PER_SEND_MAX, SAY, SAID_NO_MONTHS, SENT_SHOWN_HOURS, ISO } from "./constants.mjs";
import { ruleSql, saidNoSql, colleagueSql, blockOf } from "./block-sql.mjs";
import { languageName, monthStartOf, monthsBefore, clockIn } from "./language.mjs";
import { personFacts, accountOf, accountProblem } from "./rows.mjs";

const SQL = `with d as (
  select d.id as draft_id, d.need_id, d.channel, d.text, d.status, t.language, p.id, p.first_name, p.last_name, p.headline, p.location, p.sample, pe.stage,
    (select json_build_object('at', ${ISO("m.at")}, 'sendMode', m.send_mode) from message m join thread th on th.id = m.thread_id
      where th.person_id = p.id and th.owner_member_id = $1 and m.direction = 'out' and m.at >= $5 order by m.at desc, m.id limit 1) as sent,
    ${ruleSql("p", "$2")} as rule,
    ${saidNoSql("p", "$4")} as said_no,
    ${colleagueSql("p", "$1", "$3")} as colleague
  from message_draft d join need n on n.id = d.need_id and n.owner_member_id = $1 and n.status = 'open'
  join person p on p.id = d.person_id
  left join template t on t.id = d.template_id
  left join pipeline_entry pe on pe.person_id = d.person_id and pe.need_id = d.need_id
  where d.status in ('approved', 'sent')
)
select
  (select coalesce(json_agg(d order by d.last_name, d.first_name, d.draft_id), '[]'::json) from d where d.status = 'approved' or d.sent is not null) as recipients,
  (select json_build_object('connectionId', c.id, 'product', c.product, 'state', c.state) from connection c where c.member_id = $1 and c.product = 'LinkedIn' order by c.id limit 1) as account,
  (select c.inmail_credits_left from connection c where c.member_id = $1 and c.product = 'LinkedIn Recruiter' order by c.id limit 1) as credits_left`;

/** @param {Queryable} db @param {{ memberId: string, memberName: string, teamId: string|null, now: Date }} input */
export async function readOutreachSend(db, { memberId, memberName, teamId, now }) {
  const since = new Date(now.getTime() - SENT_SHOWN_HOURS * 3_600_000).toISOString();
  /** @type {Rows<{ recipients: Recipient[], account: { connectionId: string, product: string, state: string } | null, creditsLeft: number | null }>} */
  const {
    rows: [page]
  } = await db.query(SQL, [memberId, teamId, monthStartOf(now), monthsBefore(now, SAID_NO_MONTHS), since]);
  const recipients = page.recipients.map(r => ({
    draftId: r.draft_id,
    needId: r.need_id,
    person: personFacts(r),
    channel: r.channel,
    text: r.text,
    status: r.status,
    stage: r.stage ?? null,
    languageName: languageName(r.language),
    warning: r.colleague ? { label: SAY.colleague, memberName: r.colleague.memberName, at: r.colleague.at } : null,
    block: blockOf(r.rule, r.said_no, SAY),
    sent: r.status === "sent" && r.sent ? { at: r.sent.at, sendMode: r.sent.sendMode, line: sentLine(r.sent) } : null
  }));
  const account = accountOf(page.account);
  return {
    me: { memberId, name: memberName },
    recipients,
    account,
    accountProblem: accountProblem(account, SAY),
    creditsLeft: page.creditsLeft ?? null,
    perSendMax: PER_SEND_MAX,
    checks: {
      approved: recipients.filter(r => r.status === "approved").length,
      sent: recipients.filter(r => r.sent).length,
      blocked: recipients.filter(r => r.block).length,
      warned: recipients.filter(r => r.warning).length
    },
    sendMode: "dry run"
  };
}

/** "Not sent: dry run. Would go from your LinkedIn at 15:42" (fixed words), or the live time. */
export const sentLine = (/** @type {{ at: string, sendMode: string }} */ sent) =>
  sent.sendMode === "dry run" ? SAY.dryRunLine.replace("{time}", clockIn(sent.at)) : `Sent ${clockIn(sent.at)}`;
