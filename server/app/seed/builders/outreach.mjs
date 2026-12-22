/* Conversations of the test states: drafts in Outreach, threads with their messages, rules of
   contact. Every outgoing message is a dry run (no Unipile id); an incoming one carries a Unipile id. */

import { row } from "../rows.mjs";
import { connectionId } from "./connections.mjs";
import { templateId } from "./templates.mjs";

/** @param {{ id: string, personId: string, needId: string, text: string, step?: number, channel?: string, status?: string, kase?: string, language?: string }} args */
export const draft = ({
  id,
  personId,
  needId,
  text,
  step = 1,
  channel = "LinkedIn",
  status = "draft",
  kase = "specific mission",
  language = "en"
}) =>
  row("message-draft", {
    id,
    personId,
    needId,
    step,
    channel,
    text,
    status,
    templateId: templateId(kase, language),
    sample: true
  });

/** A thread on a member's LinkedIn line with its messages: [{ direction, text, at }]. */
/** @param {{ id: string, memberId: string, personId: string, status?: string, sourceKind?: string, messages: { direction: string, text: string, at: string }[], channel?: string, key?: string }} args */
export function thread({
  id,
  memberId,
  personId,
  status = "open",
  sourceKind = "campaign search",
  messages,
  channel = "LinkedIn",
  key = "li"
}) {
  const conn = connectionId(memberId, key);
  return [
    row("thread", {
      id,
      connectionId: conn,
      personId,
      channel,
      sourceKind,
      ownerMemberId: memberId,
      status,
      sample: true
    }),
    ...messages.map((m, i) =>
      row(
        "message",
        m.direction === "in"
          ? {
              id: `${id}-m${i + 1}`,
              connectionId: conn,
              threadId: id,
              text: m.text,
              at: m.at,
              sample: true,
              direction: "in",
              sendMode: null,
              providerMessageId: `sample-unipile-${id}-m${i + 1}`
            }
          : {
              id: `${id}-m${i + 1}`,
              connectionId: conn,
              threadId: id,
              text: m.text,
              at: m.at,
              sample: true,
              direction: "out",
              sendMode: "dry run",
              providerMessageId: null
            }
      )
    )
  ];
}

/** A firm rule of contact on one person. */
/** @param {{ id: string, personId: string, reason: string, setBy: string, at: string }} args */
export const doNotContact = ({ id, personId, reason, setBy, at }) =>
  row("rule-of-contact", {
    id,
    target: { kind: "person", personId },
    reason,
    scope: "firm",
    teamId: null,
    setBy,
    at,
    sample: true
  });
