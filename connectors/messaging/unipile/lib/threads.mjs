/* listThreads — the LinkedIn chats of one of the member's own accounts, as thread drafts with the
   contract's field names (threadSchema: connectionId, channel). Unipile does not know the Moonshine
   person, owner or status: the caller matches `attendeeProviderId` to a person and adds them.
   Route: GET /api/v1/chats?account_id=&limit=&cursor= (ChatsController_listAllChats),
   answer { object: "ChatList", items: Chat[], cursor }. Chat `content_type: "inmail"` → channel InMail. */

import { z } from "zod";
import { threadSchema } from "../../../../src/contracts/index.mjs";
import { callUnipile } from "./client.mjs";
import { PAGE_SIZE } from "./constants.mjs";
import { UnipileAdapterError } from "./errors.mjs";
import { accountById } from "./ownership.mjs";
import { toIsoTime } from "./time.mjs";

export const threadDraftSchema = threadSchema
  .pick({ connectionId: true, channel: true })
  .extend({
    unipileChatId: z.string().min(1),
    attendeeProviderId: z.string().nullable(),
    title: z.string().nullable(),
    lastAt: z.string().datetime().nullable(),
    unreadCount: z.number().int().nonnegative()
  })
  .strict();

/**
 * @param {{ memberId: string, accounts: object[], connectionId: string, cursor?: string|null }} input
 * @returns {Promise<{ threads: Array<z.infer<typeof threadDraftSchema>>, cursor: string|null }>}
 */
export async function listThreads({ memberId, accounts, connectionId, cursor = null } = {}, env = process.env) {
  const account = accountById(memberId, accounts, connectionId);
  if (account.provider !== "linkedin")
    throw new UnipileAdapterError("invalid", "Chats are read from a LinkedIn account; mail is read with listEmails");
  const answer = await callUnipile(
    "/api/v1/chats",
    {
      query: { account_id: account.unipileAccountId, limit: PAGE_SIZE, cursor: cursor ?? undefined },
      label: `the chats of your ${account.product} account`
    },
    env
  );
  if (!Array.isArray(answer.items))
    throw new UnipileAdapterError("internal", "Unipile answered the chats without a list");
  const threads = answer.items.map(chat => {
    if (chat.account_id !== account.unipileAccountId)
      throw new UnipileAdapterError("internal", "Unipile answered a chat of another account");
    return threadDraftSchema.parse({
      connectionId: account.id,
      channel: chat.content_type === "inmail" ? "InMail" : "LinkedIn",
      unipileChatId: chat.id,
      attendeeProviderId: typeof chat.attendee_provider_id === "string" ? chat.attendee_provider_id : null,
      title: typeof chat.name === "string" ? chat.name : null,
      lastAt: chat.timestamp ? toIsoTime(chat.timestamp) : null,
      unreadCount: Number.isInteger(chat.unread_count) ? chat.unread_count : 0
    });
  });
  return { threads, cursor: typeof answer.cursor === "string" ? answer.cursor : null };
}
