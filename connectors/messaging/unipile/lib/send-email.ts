/* sendEmail — one mail from the member's own Outlook account.
   Route: POST /api/v1/emails, multipart { account_id, to: '[{"display_name","identifier"}]', subject, body }
   → 201 { object: "EmailSent", tracking_id, provider_id }. `to` is a JSON text, as in the vendor's examples. */

import { callUnipile } from "./client.ts";
import { UnipileAdapterError } from "./errors.ts";
import { accountFor } from "./ownership.ts";
import { gateSend, requireText } from "./send-gate.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function sendEmail(
  input: {
    memberId: string;
    accounts: object[];
    to: { email: string; name?: string | null };
    subject: string;
    text: string;
    mode: "dry run" | "live";
    confirm: object | null;
  },
  env = process.env
) {
  const { memberId, accounts, to, subject, text, mode, confirm } = input ?? {};
  const account = accountFor(memberId, accounts, "Outlook");
  if (!to || typeof to.email !== "string" || !EMAIL_RE.test(to.email))
    throw new UnipileAdapterError("invalid", "Not sent: a valid address is required");
  requireText(subject, "the subject");
  requireText(text, "the mail");

  const dry = gateSend(
    { mode, confirm },
    { channel: "email", connectionId: account.id, target: to.email, text, subject },
    env
  );
  if (dry) return dry;

  const answer = await callUnipile(
    "/api/v1/emails",
    {
      method: "POST",
      form: {
        account_id: account.unipileAccountId,
        to: JSON.stringify([{ display_name: to.name ?? to.email, identifier: to.email }]),
        subject,
        body: text
      },
      label: "an email"
    },
    env
  );
  return {
    sent: true,
    mode: "live",
    channel: "email",
    connectionId: account.id,
    target: to.email,
    unipileId: answer.provider_id ?? answer.tracking_id ?? null
  };
}
