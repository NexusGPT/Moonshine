/* Use case: answer a conversation from the Inbox (reply-message), for a messaging connector that offers reply()
   (server/connectors/contracts/messaging.ts). The message goes from the caller's OWN account only: the conversation's
   account must be the caller's connection, never a colleague's, even for a conversation the caller holds. It goes into the
   service's own thread of the conversation, kept by the messaging events job when the person's reply landed
   (keepServiceThread below, schedule/messaging-events.ts); a conversation with none kept is refused, never guessed.
   Refused before any request: a sample conversation, a text that is the sample letter written to an invented person
   (outreach/sample-text.ts), and a person a send-message would not write to either, read in the same
   statement as the conversation: a rule of contact on them or their client (outreach/block-sql.ts ruleSql, the firm's or the
   caller's team's), a "no" of theirs in the last SAID_NO_MONTHS (saidNoSql), both in blockOf's words; or the CRM's "Do not
   contact" mark on the CRM person of the same LinkedIn handle.
   With real sending off the connector answers a dry run: nothing is written, and the screen keeps its own dry-run line.
   Sent: the message is written to the conversation (out, live, the service's id), keyed by account and the service's id, so
   the same key asked again (the service answers the same send) writes it once. After the write: `message.sent` to the caller.
   A connector's error is said in this file's words (SAY_REPLY); a refusal keeps the connector's own reason, which says what to do. */

import type { Queryable, Rows } from "../../db/database.ts";
import type { Publish } from "../types.ts";
import type { Event } from "../../../connectors/contracts/messaging.ts";
import type { RuleOfContact } from "../outreach/block-sql.ts";
/** The messaging connector (its contract's own type): reply() is optional. */
export type Messaging = import("../../../connectors/contracts/messaging.ts").MessagingConnector;
export type Conversation = {
  id: string;
  status: string;
  sample: boolean;
  connectionId: string;
  memberId: string;
  accountId: string | null;
  kept: { threadId?: unknown; accountId?: unknown } | null;
  rule: RuleOfContact | null;
  saidNo: string | null;
  crmDoNotContact: boolean;
};
import { InboxError } from "./receive-message.ts";
import { faultOf } from "../../db/database.ts";
import { messageIdFor } from "./ids.ts";
import messaging from "../../../connectors/contracts/messaging.ts";
import { ruleSql, saidNoSql, blockOf } from "../outreach/block-sql.ts";
import { SAY, SAID_NO_MONTHS, monthsBefore } from "../outreach/constants.ts";
import { isSampleText } from "../outreach/sample-text.ts";
import { handleSql } from "../../found/identity.ts";

/** The app_state row that keeps a conversation's thread at the messaging service: SERVICE_THREAD + the conversation's id. A key
    starting "@" never reaches the screens' state (routes/v3/state.ts). */
export const SERVICE_THREAD = "@server/messaging-thread.";
/** The app_state row of a sent message the service holds or did not send: MESSAGE_STATE + the message's id; none once it went. */
export const MESSAGE_STATE = "@server/message-state.";
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
/* $1 the conversation, $2 its kept thread's key, $3 the caller's team, $4 the start of the said-no window; crm: the CRM copy is there */
const threadSql = (
  crm: boolean
) => `select t.id, t.status, t.sample, t.connection_id, c.member_id, c.provider_account_id as account_id, s.value as kept,
    ${ruleSql("p", "$3")} as rule, ${saidNoSql("p", "$4")} as said_no,
    ${crm ? `exists (select 1 from crm_person b where b.do_not_contact and ${handleSql("b.linkedin_url")} = ${handleSql("p.profile_url")})` : "false"} as crm_do_not_contact
  from thread t join connection c on c.id = t.connection_id join person p on p.id = t.person_id left join app_state s on s.key = $2 where t.id = $1`;
const LOG = "[app:inbox]";

export const SAY_REPLY = {
  notHere: "This conversation is not in your Inbox.",
  colleague: "Not sent: this conversation is on a colleague's account. Only they can answer it from here.",
  noReply: "Not sent: this messaging connection does not answer conversations from the Inbox.",
  sample: "Not sent: a sample conversation sends nothing.",
  sampleText: "Not sent: this is a sample text. Write your own message.",
  crmDoNotContact: "Not sent: the CRM marks this person Do not contact.",
  noThread:
    "Not sent: this conversation is not linked to its LinkedIn thread yet. Answer it on LinkedIn, or here after their next reply.",
  notConnected: "Not sent: your LinkedIn account is not connected. Sign in again on Connections.",
  tooMany: "Not sent: too many messages at once. Try again in a few minutes.",
  unavailable: "Not sent: the messaging service did not answer. Try again in a few minutes.",
  gone: "Not sent: this conversation is no longer on your LinkedIn account.",
  outsideContract: "Not sent: the messaging connector answered outside its contract."
};
/* no words: the connector's own */
const ERROR_OF: { [code: string]: [import("../../router.ts").ErrorCode, string | null] | undefined } = {
  "not-connected": ["refused", SAY_REPLY.notConnected],
  refused: ["refused", null],
  invalid: ["refused", null],
  unavailable: ["unavailable", SAY_REPLY.unavailable],
  "rate-limited": ["unavailable", SAY_REPLY.tooMany],
  busy: ["unavailable", SAY_REPLY.tooMany],
  "not-found": ["not-found", SAY_REPLY.gone]
};

/** Keep the service's thread of a conversation (the account it is on, and what the service read in the last reply): the messaging events job, when a reply lands. */
export async function keepServiceThread(
  db: Queryable,
  threadId: string,
  {
    threadId: serviceThread,
    accountId,
    meaning
  }: { threadId: string; accountId: string; meaning?: Extract<Event, { type: "reply" }>["meaning"] }
) {
  await db.query(PUT, [
    SERVICE_THREAD + threadId,
    JSON.stringify({ threadId: serviceThread, accountId, ...(meaning ? { meaning } : {}) }),
    "schedule"
  ]);
}

/** What became of a message sent from here, as the service says it later; false when it is no message of the Inbox (a campaign's step). */
export async function keepSendState(
  db: Queryable,
  {
    accountId,
    messageId,
    state,
    reason
  }: Pick<Extract<Event, { type: "send" }>, "accountId" | "messageId" | "state" | "reason">
) {
  const { rows }: Rows<{ id: string }> = await db.query(
    `select m.id from message m join connection c on c.id = m.connection_id
      where c.provider_account_id = $1 and m.provider_message_id = $2 and m.direction = 'out'`,
    [accountId, messageId]
  );
  for (const { id } of rows)
    if (state === "sent") await db.query("delete from app_state where key = $1", [MESSAGE_STATE + id]);
    else await db.query(PUT, [MESSAGE_STATE + id, JSON.stringify({ state, reason }), "schedule"]);
  return rows.length > 0;
}

export async function replyMessage(
  {
    db,
    publish,
    messaging: connector
  }: { db: Queryable; publish: Publish; messaging: Pick<Messaging, "reply"> | null },
  {
    memberId,
    teamId = null,
    threadId,
    text,
    key,
    now = new Date()
  }: { memberId: string; teamId?: string | null; threadId: string; text: string; key: string; now?: Date }
): Promise<{ changes: object[]; sendMode: "live" | "dry run" }> {
  const crm = (await db.query("select to_regclass('public.crm_person') is not null as crm")).rows[0]?.crm === true;
  const found: Rows<Conversation> = await db.query(threadSql(crm), [
    threadId,
    SERVICE_THREAD + threadId,
    teamId,
    monthsBefore(now, SAID_NO_MONTHS)
  ]);
  const t = found.rows[0];
  if (!t) throw new InboxError("not-found", SAY_REPLY.notHere, "threadId");
  if (t.memberId !== memberId) throw new InboxError("forbidden", SAY_REPLY.colleague, "threadId");
  if (typeof connector?.reply !== "function") throw new InboxError("refused", SAY_REPLY.noReply, null);
  if (t.sample) throw new InboxError("refused", SAY_REPLY.sample, "threadId");
  if (isSampleText(text)) throw new InboxError("refused", SAY_REPLY.sampleText, "text");
  const block = blockOf(t.rule, t.saidNo, SAY);
  if (block) throw new InboxError("refused", `Not sent: ${block.label}.`, "threadId");
  if (t.crmDoNotContact === true) throw new InboxError("refused", SAY_REPLY.crmDoNotContact, "threadId");
  /* the kept thread must be of this very account: a conversation never goes out through a thread another account holds */
  const kept = t.kept && typeof t.kept === "object" ? t.kept : {};
  if (typeof kept.threadId !== "string" || !kept.threadId || !t.accountId || kept.accountId !== t.accountId)
    throw new InboxError("refused", SAY_REPLY.noThread, "threadId");

  let answer;
  try {
    answer = await connector.reply({ account: t.accountId, threadId: kept.threadId, text, key });
  } catch (err) {
    const fault = faultOf(err);
    const w = fault.name === "ConnectorError" ? ERROR_OF[String(fault.code)] : null;
    if (!w) throw err;
    console.error(`${LOG} reply-message ${threadId}: the messaging connector answered ${fault.code}`);
    const own = err instanceof Error ? err.message : "";
    throw new InboxError(w[0], w[1] ?? `${own.startsWith("Not sent: ") ? "" : "Not sent: "}${own}.`, null);
  }
  const got = messaging.functions.reply.output.safeParse(answer);
  if (!got.success) throw new InboxError("internal", SAY_REPLY.outsideContract, null);
  if (got.data.state === "dry-run") return { changes: [], sendMode: "dry run" };

  const messageId = messageIdFor(t.connectionId, got.data.id);
  const ins = await db.query(
    `insert into message (id, connection_id, thread_id, text, at, sample, direction, send_mode, provider_message_id)
     values ($1, $2, $3, $4, $5, false, 'out', 'live', $6) on conflict do nothing returning id`,
    [messageId, t.connectionId, threadId, text, now.toISOString(), got.data.id]
  );
  if (ins.rows.length) publish(memberId, { event: "message.sent", payload: { threadId, messageId, sendMode: "live" } });
  return {
    changes: [{ record: "message", id: messageId, field: "sendMode", before: null, after: "live" }],
    sendMode: "live"
  };
}
