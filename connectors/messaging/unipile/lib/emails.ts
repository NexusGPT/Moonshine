/* listEmails — the mails of the member's own Outlook account, as `message` records (messageSchema)
   of one Moonshine thread. Route: GET /api/v1/emails?account_id=&limit=&cursor=&thread_id=
   (MailsController_listMails), answer { object: "EmailList", items: Email[], cursor }.
   Email `role` "sent" → direction out (send mode live); any other role → in. `body_plain` → text,
   `date` → at, `id` → id and Unipile id. */

import { messageSchema } from "../../../../src/contracts/index.ts";
import { Mail, itemsOf } from "./answers.ts";
import { callUnipile } from "./client.ts";
import { PAGE_SIZE } from "./constants.ts";
import { UnipileAdapterError } from "./errors.ts";
import { accountFor } from "./ownership.ts";
import { toIsoTime } from "./time.ts";
import { productName } from "../../../../server/settings/load.ts";

export async function listEmails(
  {
    memberId,
    accounts,
    threadId,
    unipileThreadId = null,
    cursor = null
  }: {
    memberId: string;
    accounts: object[];
    threadId: string;
    unipileThreadId?: string | null;
    cursor?: string | null;
  },
  env = process.env
) {
  const account = accountFor(memberId, accounts, "Outlook");
  if (typeof threadId !== "string" || threadId === "")
    throw new UnipileAdapterError("invalid", `The ${productName()} thread id is required`);
  const answer = await callUnipile(
    "/api/v1/emails",
    {
      query: {
        account_id: account.unipileAccountId,
        limit: PAGE_SIZE,
        cursor: cursor ?? undefined,
        thread_id: unipileThreadId ?? undefined
      },
      label: "the mails of your Outlook account"
    },
    env
  );
  const items = itemsOf(answer, Mail);
  if (!items) throw new UnipileAdapterError("internal", "Unipile answered the mails without a list");
  const messages = items.map(m => {
    if (m.account_id !== account.unipileAccountId)
      throw new UnipileAdapterError("forbidden", "Unipile answered a mail of another account; it is not shown");
    const out = m.role === "sent";
    return messageSchema.parse({
      id: m.id,
      connectionId: account.id,
      threadId,
      text: m.body_plain ?? "",
      at: toIsoTime(m.date),
      sample: false,
      direction: out ? "out" : "in",
      sendMode: out ? "live" : null,
      providerMessageId: m.id
    });
  });
  return { messages, cursor: typeof answer.cursor === "string" ? answer.cursor : null };
}
