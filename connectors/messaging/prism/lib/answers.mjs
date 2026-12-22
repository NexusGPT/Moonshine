/* What the messaging service answers, as far as this connector reads it (connectors/_lib/outside.mjs: a missing field is
   undefined, never a refusal). */

import { z } from "zod";
import { bool, maybe, num, raw, str } from "../../../_lib/outside.mjs";

export const Account = z.object({ id: str, status: str, daily_limit: num, message_daily_limit: num }).catch({});
/** Anything made or changed: its id and its status, with why a send failed. */
export const Made = z.object({ id: str, status: raw, error: maybe(z.object({ code: str })) }).catch({});
/** @typedef {z.infer<typeof Made>} MadeRead */
export const Started = z.object({ campaign: Made }).catch({ campaign: {} });
export const Link = z.object({ id: str, url: str, expires_at: str, status: str, account_id: str }).catch({});

/** A page of a list: its records, read by the schema of each. */
export const Page = z.object({ data: maybe(z.array(z.unknown())), next_cursor: str, has_more: bool }).catch({});

export const Message = z
  .object({ message_id: str, from: str, at: str, sent_at: str, direction: str, text: str, intent: str })
  .catch({});
const Participant = z.object({ name: str, person: str, profile_url: str });
export const Thread = z
  .object({
    id: str,
    account_id: str,
    updated_at: str,
    participant: maybe(Participant),
    last_message: Message.optional()
  })
  .catch({});
/** @typedef {z.infer<typeof Participant>} ThreadParticipant */

const EventData = z
  .object({ id: str, account_id: str, thread_id: str, message_id: str, campaign_id: str, connect_link_id: str })
  .catch({});
/** @typedef {z.infer<typeof EventData>} EventDataRead */
export const ServiceEvent = z
  .object({ id: str, created_at: str, type: raw, data: EventData.optional() })
  .catch({ type: undefined });

export const CampaignPerson = z
  .object({
    id: str,
    person: str,
    status: str,
    step: num,
    created_at: str,
    current_send: maybe(z.object({ status: str, sent_at: str }))
  })
  .catch({});
export const Campaign = z
  .object({ id: str, status: raw, metadata: maybe(z.record(z.string(), z.unknown())) })
  .catch({});
export const Added = z
  .object({
    added: maybe(z.array(z.object({ id: str, person: str }).catch({}))),
    skipped: maybe(z.array(z.object({ person: str, reason: str }).catch({})))
  })
  .catch({});
