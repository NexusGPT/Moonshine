/* sendInvitation — one LinkedIn invitation from the member's own LinkedIn account.
   Route: POST /api/v1/users/invite, JSON { provider_id, account_id, message } → 200 { object: "UserInvitationSent", invitation_id, usage }. */

import { callUnipile } from "./client.ts";
import { UnipileAdapterError } from "./errors.ts";
import { accountFor } from "./ownership.ts";
import { gateSend } from "./send-gate.ts";

export async function sendInvitation(
  input: {
    memberId: string;
    accounts: object[];
    providerId: string;
    text?: string | null;
    mode: "dry run" | "live";
    confirm: object | null;
  },
  env = process.env
) {
  const { memberId, accounts, providerId, text = null, mode, confirm } = input ?? {};
  const account = accountFor(memberId, accounts, "LinkedIn");
  if (typeof providerId !== "string" || providerId === "")
    throw new UnipileAdapterError("invalid", "Not sent: the person to invite is required");

  const dry = gateSend(
    { mode, confirm },
    { channel: "LinkedIn", connectionId: account.id, target: providerId, text: text ?? "" },
    env
  );
  if (dry) return { ...dry, kind: "invitation" };

  const answer = await callUnipile(
    "/api/v1/users/invite",
    {
      method: "POST",
      json: { provider_id: providerId, account_id: account.unipileAccountId, ...(text ? { message: text } : {}) },
      label: "a LinkedIn invitation"
    },
    env
  );
  return {
    sent: true,
    mode: "live",
    kind: "invitation",
    channel: "LinkedIn",
    connectionId: account.id,
    target: providerId,
    unipileId: answer.invitation_id ?? null
  };
}
