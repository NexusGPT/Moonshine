/* listMessages — the messages of one LinkedIn chat of the member's own account, as `message`
   records (messageSchema). The caller passes the Moonshine thread id it keeps for this chat.
   Route: GET /api/v1/chats/{chat_id}/messages?limit=&cursor= (ChatsController_listChatMessages),
   answer { object: "MessageList", items: Message[], cursor }.
   Message `is_sender` 1 → direction out: it left from LinkedIn itself (send mode live, its Unipile id);
   0 → direction in (no send mode, its Unipile id). `text` null → "". `timestamp` → `at`. */

import { messageSchema } from "../../../../src/contracts/index.ts";
import { Message, itemsOf } from "./answers.ts";
import { callUnipile } from "./client.ts";
import { PAGE_SIZE } from "./constants.ts";
import { UnipileAdapterError } from "./errors.ts";
import { accountById } from "./ownership.ts";
import { toIsoTime } from "./time.ts";
import { productName } from "../../../../server/settings/load.ts";

export async function listMessages(
  {
    memberId,
    accounts,
    connectionId,
    unipileChatId,
    threadId,
    cursor = null
  }: {
    memberId: string;
    accounts: object[];
    connectionId: string;
    unipileChatId: string;
    threadId: string;
    cursor?: string | null;
  },
  env = process.env
) {
  const account = accountById(memberId, accounts, connectionId);
  if (typeof unipileChatId !== "string" || unipileChatId === "")
    throw new UnipileAdapterError("invalid", "A Unipile chat id is required");
  if (typeof threadId !== "string" || threadId === "")
    throw new UnipileAdapterError("invalid", `The ${productName()} thread id is required`);
  const answer = await callUnipile(
    `/api/v1/chats/${encodeURIComponent(unipileChatId)}/messages`,
    {
      query: { limit: PAGE_SIZE, cursor: cursor ?? undefined },
      label: `the messages of a chat of your ${account.product} account`
    },
    env
  );
  const items = itemsOf(answer, Message);
  if (!items) throw new UnipileAdapterError("internal", "Unipile answered the messages without a list");
  const messages = items.map(m => {
    if (m.account_id !== account.unipileAccountId)
      throw new UnipileAdapterError("forbidden", "Unipile answered a message of another account; it is not shown");
    const out = m.is_sender === 1 || m.is_sender === true;
    return messageSchema.parse({
      id: m.id,
      connectionId: account.id,
      threadId,
      text: m.text ?? "",
      at: toIsoTime(m.timestamp),
      sample: false,
      direction: out ? "out" : "in",
      sendMode: out ? "live" : null,
      providerMessageId: m.id
    });
  });
  return { messages, cursor: typeof answer.cursor === "string" ? answer.cursor : null };
}
