/* sendInMail — one InMail from the member's OWN Recruiter seat; a member with none gets
   "No Recruiter seat on your account" and no colleague's seat is used (signed choice 10).
   Route: POST /api/v1/chats, multipart { account_id, text, subject, attendees_ids, linkedin[api]=recruiter }
   → 201 { object: "ChatStarted", chat_id, message_id }. */

import { callUnipile } from "./client.ts";
import { UnipileAdapterError } from "./errors.ts";
import { accountFor } from "./ownership.ts";
import { gateSend, requireText } from "./send-gate.ts";

export async function sendInMail(
  input: {
    memberId: string;
    accounts: object[];
    attendeeProviderId: string;
    subject: string;
    text: string;
    mode: "dry run" | "live";
    confirm: object | null;
  },
  env = process.env
) {
  const { memberId, accounts, attendeeProviderId, subject, text, mode, confirm } = input ?? {};
  const account = accountFor(memberId, accounts, "LinkedIn Recruiter");
  requireText(text, "the InMail");
  requireText(subject, "the InMail subject");
  if (typeof attendeeProviderId !== "string" || attendeeProviderId === "")
    throw new UnipileAdapterError("invalid", "Not sent: the person is required");

  const dry = gateSend(
    { mode, confirm },
    { channel: "InMail", connectionId: account.id, target: attendeeProviderId, text, subject },
    env
  );
  if (dry) return dry;

  const answer = await callUnipile(
    "/api/v1/chats",
    {
      method: "POST",
      form: {
        account_id: account.unipileAccountId,
        text,
        subject,
        attendees_ids: [attendeeProviderId],
        linkedin: { api: "recruiter" }
      },
      label: "an InMail"
    },
    env
  );
  return {
    sent: true,
    mode: "live",
    channel: "InMail",
    connectionId: account.id,
    target: attendeeProviderId,
    unipileId: answer.message_id ?? null,
    unipileChatId: answer.chat_id ?? null
  };
}
