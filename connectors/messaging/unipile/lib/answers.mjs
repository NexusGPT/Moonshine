/* What Unipile answers, as far as the adapter reads it (connectors/_lib/outside.mjs: a missing field is undefined, never a
   refusal). A field kept raw is judged where it is read: a time may come as text or as a number, is_sender as 1 or true. */

import { z } from "zod";
import { bool, maybe, num, raw, str } from "../../../_lib/outside.mjs";

const Source = z.object({ status: str }).catch({});
export const Account = z
  .object({
    id: str,
    type: raw,
    sources: maybe(z.array(Source)),
    connection_params: maybe(z.object({ im: maybe(z.object({ premiumFeatures: maybe(z.array(z.unknown())) })) }))
  })
  .catch({});
/** @typedef {z.infer<typeof Account>} AccountRead */
export const Chat = z
  .object({
    id: str,
    account_id: raw,
    attendee_provider_id: str,
    name: str,
    content_type: raw,
    timestamp: raw,
    unread_count: num
  })
  .catch({});
export const Message = z.object({ id: str, account_id: raw, is_sender: raw, text: str, timestamp: raw }).catch({});
const Attendee = z.object({ display_name: str, identifier: raw });
export const Mail = z
  .object({
    id: raw,
    account_id: raw,
    thread_id: str,
    date: raw,
    role: raw,
    body_plain: str,
    from_attendee: maybe(Attendee),
    to_attendees: maybe(z.array(maybe(Attendee)))
  })
  .catch({});
/** A person of a Recruiter search; a row that is no record refuses the answer. */
export const Hit = z.object({ id: raw, name: str, headline: str });
export const Profile = z
  .object({
    provider_id: str,
    network_distance: str,
    is_relationship: bool,
    invitation: maybe(z.object({ type: raw, status: raw }))
  })
  .catch({});

/** The items of a list, each read by its schema; null when the answer holds no list.
    @template T @param {Record<string, unknown>} answer @param {z.ZodType<T>} schema */
export const itemsOf = (answer, schema) =>
  Array.isArray(answer.items) ? answer.items.map(x => schema.parse(x)) : null;
