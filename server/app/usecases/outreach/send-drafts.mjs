/* Use case: send approved drafts (action send-message). The person asks a dry run; the messaging connector decides.
   In: { draftIds, confirm, sendMode } (schema-checked by the route), the caller, now, and the port
   `send({ channel, to, text })`: send() of the messaging connector the settings name (./messaging.mjs, checked
   against server/connectors/contracts/messaging.mjs), answering { id, state: "dry-run" | "sent" }.
   1. Refused before any read: sendMode live; a confirm by someone else than the caller.
   2. Two reads: the drafts (own open need, person, block, the caller's thread with the person, the
      pipeline row, the source) and the caller's account rows.
   3. Refused as a whole: a draft not the caller's, not approved, already sent, a blocked person,
      a channel other than LinkedIn, more than 25, no LinkedIn line, a line not connected, fewer
      Recruiter credits than messages.
   4. send() once per message, in order. "dry-run" (real sending off, the default): nothing left this machine.
      "sent": the connector sent it for real (the server's live switch is on).
      The first error stops the sends; the messages answered before it are still recorded (one may have gone).
   5. ONE transaction for the messages answered: thread (reused or new), message out with send mode 'dry run' and
      no provider id, or 'live' and the connector's id; draft sent; pipeline Sourced/none → Contacted.
      Out: { changes, events, sentAt }; after a send error, the error is thrown once the answered ones are written. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { Connection, Change, PipelineEntry } from "../../../../src/contracts/types.ts" */
/** @import { RuleOfContact } from "./block-sql.mjs" */
/** A draft with its person, block, thread and pipeline row (DRAFTS_SQL).
    @typedef {{ id: string, needId: string, personId: string, channel: string, text: string, status: string, firstName: string,
      lastName: string, profileUrl: string | null, rule: RuleOfContact | null, saidNo: string | null, threadId: string | null,
      sourceKind: string | null, entryId: string | null, stage: PipelineEntry["stage"] | null, stageDates: PipelineEntry["stageDates"] | null }} DraftRow */
import { randomUUID } from "node:crypto";
import { PER_SEND_MAX, SAY, SAID_NO_MONTHS } from "./constants.mjs";
import { ruleSql, saidNoSql, blockOf } from "./block-sql.mjs";
import { monthsBefore } from "./language.mjs";
import { accountProblem } from "./rows.mjs";
import { OutreachError } from "./errors.mjs";
import { sendError } from "./messaging.mjs";

const DRAFTS_SQL = `select d.id, d.need_id, d.person_id, d.channel, d.text, d.status, p.first_name, p.last_name, p.profile_url,
    ${ruleSql("p", "$3")} as rule, ${saidNoSql("p", "$4")} as said_no,
    (select t.id from thread t where t.person_id = p.id and t.owner_member_id = $1 and t.connection_id = $5 order by t.id limit 1) as thread_id,
    (select s.kind from source s where s.person_id = p.id order by s.at desc, s.id limit 1) as source_kind,
    pe.id as entry_id, pe.stage, pe.stage_dates
  from message_draft d join need n on n.id = d.need_id and n.owner_member_id = $1 and n.status = 'open'
  join person p on p.id = d.person_id
  left join pipeline_entry pe on pe.person_id = d.person_id and pe.need_id = d.need_id
  where d.id = any($2::text[])`;
const ACCOUNTS_SQL = "select * from connection where member_id = $1 order by id";

/**
 * @param {Database} db
 * @param {{ draftIds: string[], confirm: { confirmed: true, by: string, at: string }, sendMode: 'dry run'|'live' }} input
 * @param {{ memberId: string, teamId: string|null, now: Date, send: (input: { channel: string, to: string, text: string }) => Promise<{ id: string, state: 'sent'|'dry-run' }> }} deps
 */
export async function sendDrafts(db, input, { memberId, teamId, now, send }) {
  if (input.sendMode !== "dry run") throw new OutreachError("refused", SAY.liveOff, "sendMode");
  if (input.confirm.by !== memberId) throw new OutreachError("refused", SAY.confirmNotYours, "confirm");
  const ids = [...new Set(input.draftIds)];
  if (ids.length > PER_SEND_MAX) throw new OutreachError("refused", SAY.perSend, "draftIds");

  /** @type {Rows<Connection>} */
  const { rows: accounts } = await db.query(ACCOUNTS_SQL, [memberId]);
  const line = accounts.find(a => a.product === "LinkedIn") ?? null;
  const problem = accountProblem(line, SAY);
  if (!line || problem) throw new OutreachError("refused", problem ?? SAY.connectFirst, null);
  const recruiter = accounts.find(a => a.product === "LinkedIn Recruiter");
  const credits = recruiter?.inmailCreditsLeft ?? null;
  if (credits !== null && credits < ids.length)
    throw new OutreachError("refused", SAY.creditsLeft(credits), "draftIds");

  /** @type {Rows<DraftRow>} */
  const { rows } = await db.query(DRAFTS_SQL, [memberId, ids, teamId, monthsBefore(now, SAID_NO_MONTHS), line.id]);
  const missing = ids.find(id => !rows.some(r => r.id === id));
  if (missing) throw new OutreachError("not-found", `${SAY.noDraft}: ${missing}`, "draftIds");
  for (const r of rows) {
    const who = `${r.firstName} ${r.lastName}`;
    const block = blockOf(r.rule, r.saidNo, SAY);
    if (block) throw new OutreachError("refused", `${who}: ${block.label}`, "draftIds");
    if (r.status === "sent") throw new OutreachError("conflict", `${who}: ${SAY.alreadySent}`, "draftIds");
    if (r.status !== "approved") throw new OutreachError("refused", `${who}: ${SAY.approveFirst}`, "draftIds");
    if (r.channel !== "LinkedIn") throw new OutreachError("refused", `${who}: ${SAY.onlyLinkedIn}`, "draftIds");
  }

  /** @type {{ r: DraftRow, mode: "live" | "dry run", ref: string | null }[]} */
  const answered = [];
  let failure = null;
  for (const r of rows) {
    try {
      const answer = await send({ channel: r.channel, to: r.profileUrl ?? r.personId, text: r.text });
      answered.push({
        r,
        mode: answer.state === "sent" ? "live" : "dry run",
        ref: answer.state === "sent" ? answer.id : null
      });
    } catch (err) {
      failure = err;
      break;
    }
  }

  const at = now.toISOString();
  /** @type {Change[]} */
  const changes = [];
  /** @type {{ event: string, payload: { [key: string]: string | null } }[]} */
  const events = [];
  if (answered.length)
    await db.transaction(async (/** @type {Queryable} */ tx) => {
      for (const { r, mode, ref } of answered) {
        let threadId = r.threadId;
        if (!threadId) {
          threadId = `thread-${randomUUID()}`;
          await tx.query(
            "insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample) values ($1, $2, $3, 'LinkedIn', $4, $5, 'waiting', false)",
            [threadId, line.id, r.personId, r.sourceKind ?? null, memberId]
          );
          changes.push({ record: "thread", id: threadId, field: "status", before: null, after: "waiting" });
        }
        const messageId = `msg-${randomUUID()}`;
        await tx.query(
          "insert into message (id, connection_id, thread_id, text, at, sample, direction, send_mode, provider_message_id) values ($1, $2, $3, $4, $5, false, 'out', $6, $7)",
          [messageId, line.id, threadId, r.text, at, mode, ref]
        );
        changes.push({ record: "message", id: messageId, field: "sendMode", before: null, after: mode });
        await tx.query("update message_draft set status = 'sent' where id = $1", [r.id]);
        changes.push({ record: "message-draft", id: r.id, field: "status", before: r.status, after: "sent" });
        events.push({ event: "message.sent", payload: { threadId, messageId, sendMode: mode } });

        const moved = await moveToContacted(tx, r, memberId, at);
        if (moved) {
          changes.push({
            record: "pipeline-entry",
            id: moved.entryId,
            field: "stage",
            before: moved.from,
            after: "Contacted"
          });
          events.push({
            event: "pipeline-entry.moved",
            payload: {
              entryId: moved.entryId,
              needId: r.needId,
              personId: r.personId,
              from: moved.from,
              to: "Contacted"
            }
          });
        }
      }
    });
  if (failure) throw sendError(failure);
  return { changes, events, sentAt: at };
}

/** Sourced or no row → Contacted, with the stage date. A later stage is left as it is. */
async function moveToContacted(
  /** @type {Queryable} */ tx,
  /** @type {DraftRow} */ r,
  /** @type {string} */ memberId,
  /** @type {string} */ at
) {
  if (r.entryId && r.stage !== "Sourced") return null;
  if (r.entryId) {
    await tx.query(
      "update pipeline_entry set stage = 'Contacted', stage_dates = stage_dates || $2::jsonb where id = $1",
      [r.entryId, JSON.stringify({ Contacted: at })]
    );
    return { entryId: r.entryId, from: "Sourced" };
  }
  const entryId = `entry-${randomUUID()}`;
  await tx.query(
    "insert into pipeline_entry (id, person_id, need_id, member_id, stage, stage_dates, interview_at, notes, sample) values ($1, $2, $3, $4, 'Contacted', $5::jsonb, null, null, false)",
    [entryId, r.personId, r.needId, memberId, JSON.stringify({ Contacted: at })]
  );
  return { entryId, from: null };
}
