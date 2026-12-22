/* Use case: one incoming message (a LinkedIn or Outlook message Unipile delivers) lands in the Inbox.
   In ONE transaction: the message (keyed by account + Unipile id), its thread (account + person +
   channel; owner = the account's member, signed choice 10) and one source row for the thread. A repeated
   delivery of the same Unipile id writes nothing and publishes nothing. After the commit: one
   `message.received` event to the account's member. */
/** @import { Queryable } from "../../db/database.mjs" */
import { z } from "zod";
import {
  idSchema,
  isoTimeSchema,
  filledTextSchema,
  personSchema,
  SOURCE_KINDS,
  CHANNELS
} from "../../../../src/contracts/index.mjs";
import { threadIdFor, messageIdFor, sourceIdFor } from "./ids.mjs";
import { REPLY_SOURCE } from "./constants.mjs";

export const incomingMessageSchema = z
  .object({
    connectionId: idSchema,
    providerMessageId: filledTextSchema,
    channel: z.enum(CHANNELS),
    text: z.string(),
    at: isoTimeSchema,
    /** The person the caller matched the sender to; `newPerson` is inserted when it is not known yet. */
    personId: idSchema,
    newPerson: personSchema.nullable(),
    sourceKind: z.enum(SOURCE_KINDS).nullable(),
    sample: z.boolean()
  })
  .strict();

export class InboxError extends Error {
  /** @param {import("../../router.mjs").ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "InboxError";
    this.code = code;
    this.field = field;
  }
}

/** The refusal of an input outside incomingMessageSchema: its first fault, and the path to it. */
/** @param {import("zod").ZodError} error */
export function refusalOf(error) {
  const issue = error.issues[0];
  return new InboxError("invalid", `incoming message refused: ${issue.message}`, issue.path.join(".") || null);
}

/**
 * @param {{ db: { transaction: Function }, publish: (to: string, ev: { event: string, payload: object }) => unknown }} ports
 * @param {unknown} input
 * @returns {Promise<{ written: boolean, threadId: string, messageId: string, memberId: string }>}
 */
export async function receiveMessage({ db, publish }, input) {
  const parsed = incomingMessageSchema.safeParse(input);
  if (!parsed.success) throw refusalOf(parsed.error);
  const m = parsed.data;
  if (m.newPerson && m.newPerson.id !== m.personId)
    throw new InboxError("invalid", "newPerson.id must equal personId", "newPerson");
  const threadId = threadIdFor(m.connectionId, m.personId, m.channel);
  const messageId = messageIdFor(m.connectionId, m.providerMessageId);

  const result = await db.transaction(async (/** @type {Queryable} */ tx) => {
    const conn = await tx.query("select member_id from connection where id = $1", [m.connectionId]);
    if (conn.rows.length === 0) throw new InboxError("not-found", `no account ${m.connectionId}`, "connectionId");
    const memberId = conn.rows[0].memberId;
    const ins = await tx.query(
      `insert into message (id, connection_id, thread_id, text, at, sample, direction, send_mode, provider_message_id)
       values ($1, $2, $3, $4, $5, $6, 'in', null, $7) on conflict do nothing returning id`,
      [messageId, m.connectionId, threadId, m.text, m.at, m.sample, m.providerMessageId]
    );
    if (ins.rows.length === 0) return { written: false, memberId };
    if (m.newPerson) {
      const p = m.newPerson;
      await tx.query(
        `insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) on conflict (id) do nothing`,
        [
          p.id,
          p.firstName,
          p.lastName,
          p.headline,
          p.location === null ? null : JSON.stringify(p.location),
          p.profileUrl,
          JSON.stringify(p.languages),
          JSON.stringify(p.experiences),
          JSON.stringify(p.education),
          p.notice,
          p.fetchedAt,
          p.sample
        ]
      );
    }
    await tx.query(
      `insert into thread (id, connection_id, person_id, channel, source_kind, owner_member_id, status, sample)
       values ($1, $2, $3, $4, $5, $6, 'open', $7)
       on conflict (id) do update set status = case when thread.status in ('waiting', 'closed') then 'open' else thread.status end`,
      [threadId, m.connectionId, m.personId, m.channel, m.sourceKind, memberId, m.sample]
    );
    await tx.query(
      `insert into source (id, person_id, thread_id, kind, detail, at, sample) values ($1, $2, $3, $4, null, $5, $6)
       on conflict (id) do nothing`,
      [sourceIdFor(threadId), m.personId, threadId, m.sourceKind ?? REPLY_SOURCE, m.at, m.sample]
    );
    return { written: true, memberId };
  });

  if (result.written) {
    publish(result.memberId, { event: "message.received", payload: { threadId, messageId, personId: m.personId } });
  }
  return { ...result, threadId, messageId };
}
