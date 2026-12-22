/* sendMessage — one LinkedIn message from the member's own LinkedIn account.
   In an existing chat: POST /api/v1/chats/{chat_id}/messages, multipart { text } → 201 { object: "MessageSent", message_id }.
   To a person with no chat: POST /api/v1/chats, multipart { account_id, text, attendees_ids } → 201 { object: "ChatStarted", chat_id, message_id }.
   Ownership is checked, then the send gate; only a confirmed live send makes a request. */

import { callUnipile } from "./client.ts";
import { UnipileAdapterError } from "./errors.ts";
import { accountById } from "./ownership.ts";
import { gateSend, requireText } from "./send-gate.ts";

export async function sendMessage(
  input: {
    memberId: string;
    accounts: object[];
    connectionId: string;
    unipileChatId?: string | null;
    attendeeProviderId?: string | null;
    text: string;
    mode: "dry run" | "live";
    confirm: object | null;
  },
  env = process.env
) {
  const {
    memberId,
    accounts,
    connectionId,
    unipileChatId = null,
    attendeeProviderId = null,
    text,
    mode,
    confirm
  } = input ?? {};
  const account = accountById(memberId, accounts, connectionId);
  if (account.product !== "LinkedIn")
    throw new UnipileAdapterError("invalid", "Not sent: a LinkedIn message leaves from your LinkedIn account");
  requireText(text, "the message");
  const target = unipileChatId ?? attendeeProviderId;
  if (typeof target !== "string" || target === "")
    throw new UnipileAdapterError("invalid", "Not sent: a chat or a person is required");

  const dry = gateSend({ mode, confirm }, { channel: "LinkedIn", connectionId: account.id, target, text }, env);
  if (dry) return dry;

  const label = "a LinkedIn message";
  const answer = unipileChatId
    ? await callUnipile(
        `/api/v1/chats/${encodeURIComponent(unipileChatId)}/messages`,
        { method: "POST", form: { text }, label },
        env
      )
    : await callUnipile(
        "/api/v1/chats",
        {
          method: "POST",
          form: { account_id: account.unipileAccountId, text, attendees_ids: [attendeeProviderId] },
          label
        },
        env
      );
  return {
    sent: true,
    mode: "live",
    channel: "LinkedIn",
    connectionId: account.id,
    target,
    unipileId: answer.message_id ?? null,
    unipileChatId: answer.chat_id ?? unipileChatId
  };
}
