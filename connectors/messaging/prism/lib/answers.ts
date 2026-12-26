/* What the messaging service answers, as far as this connector reads it (connectors/_lib/outside.ts: a missing field is
   undefined, never a refusal). */

import { z } from "zod";
import { asText, bool, maybe, num, raw, str, text } from "../../../_lib/outside.ts";

export const Account = z
  .object({ id: str, status: raw, resting_until: raw, daily_limit: raw, message_daily_limit: raw })
  .catch({});
/** Anything made or changed: its id and its status, with why a send failed. */
export const Made = z.object({ id: str, status: raw, error: maybe(z.object({ code: str })) }).catch({});
export type MadeRead = z.infer<typeof Made>;
export const Started = z.object({ campaign: Made }).catch({ campaign: {} });
export const Link = z.object({ id: str, url: str, expires_at: text, status: str, account_id: str }).catch({});

/** A page of a list: its records, read by the schema of each. */
export const Page = z.object({ data: maybe(z.array(z.unknown())), next_cursor: str, has_more: bool }).catch({});

export const Message = z
  .object({
    id: str,
    message_id: str,
    from: str,
    at: raw,
    sent_at: raw,
    direction: str,
    text: raw,
    intent: str,
    attachments: maybe(z.array(z.object({ name: str }).catch({})))
  })
  .catch({});
/** What a message says: its words, then the files sent with it by name (the service gives no file itself). */
export const wordsOf = (m: z.infer<typeof Message>) => {
  const files = (m.attachments ?? []).map(f => f.name?.trim() || "no name");
  return [
    asText(m.text) ?? "",
    files.length ? `Sent ${files.length === 1 ? "a file" : `${files.length} files`}: ${files.join(", ")}` : ""
  ]
    .filter(Boolean)
    .join("\n\n");
};
const Participant = z.object({ name: str, person: str, profile_url: str });
export const Thread = z
  .object({
    id: str,
    account_id: text,
    updated_at: text,
    participant: maybe(Participant),
    last_message: Message.optional()
  })
  .catch({});
export type ThreadParticipant = z.infer<typeof Participant>;

const EventData = z
  .object({ id: str, account_id: text, thread_id: str, message_id: str, campaign_id: str, connect_link_id: str })
  .catch({});
export type EventDataRead = z.infer<typeof EventData>;
export const ServiceEvent = z
  .object({ id: str, created_at: str, type: raw, data: EventData.optional() })
  .catch({ type: undefined });

export const CampaignPerson = z
  .object({
    id: str,
    person: raw,
    status: str,
    reason: str,
    step: num,
    created_at: str,
    accepted_at: str,
    current_send: maybe(z.object({ status: str, sent_at: str }))
  })
  .catch({});
export type CampaignPersonRead = z.infer<typeof CampaignPerson>;
export const Campaign = z
  .object({ id: str, status: raw, metadata: maybe(z.record(z.string(), z.unknown())) })
  .catch({});
/* a row that is no record refuses the answer: who was added is not guessed */
export const AddedRow = z.object({ id: text, person: text });
export const SkippedRow = z.object({ person: text, reason: text });
export const Added = z
  .object({
    added: maybe(z.array(z.unknown())),
    skipped: maybe(z.array(z.unknown()))
  })
  .catch({});
