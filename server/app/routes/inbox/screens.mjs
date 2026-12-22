/* Screen reads of the Inbox part: inbox, inbox-mail, candidate-conversation. Thin: who calls, one use case. */
/** @import { Ctx } from "../../router.mjs" */
import { readInbox, readThread, readConversation, readLimits } from "../../usecases/inbox/index.mjs";
import { caller, nowIso } from "./_http.mjs";
import { productName } from "../../../settings/load.mjs";

const envelope = (/** @type {string} */ screen, /** @type {unknown} */ data) => ({ screen, at: nowIso(), data });

async function inbox(/** @type {Ctx} */ ctx) {
  const me = await caller(ctx);
  if (!me) return undefined;
  const threadId = ctx.query.get("thread");
  const applicationId = ctx.query.get("application");
  const data = await readInbox(
    { db: ctx.db },
    { memberId: me.member.id, now: nowIso(), limits: readLimits(), threadId, applicationId }
  );
  if (threadId && !data.openThread) return ctx.fail("not-found", "This conversation is not in your Inbox.", "thread");
  if (applicationId && !data.openApplication)
    return ctx.fail("not-found", "This application is not in the Inbox.", "application");
  return envelope("inbox", data);
}

async function inboxMail(/** @type {Ctx} */ ctx) {
  const me = await caller(ctx);
  if (!me) return undefined;
  const threadId = ctx.query.get("thread");
  if (!threadId) return ctx.fail("invalid", "Name the conversation to open.", "thread");
  const data = await readThread(
    { db: ctx.db },
    { memberId: me.member.id, now: nowIso(), limits: readLimits(), threadId }
  );
  if (!data.thread) return ctx.fail("not-found", "This conversation is not in your Inbox.", "thread");
  return envelope("inbox-mail", data);
}

async function candidateConversation(/** @type {Ctx} */ ctx) {
  const me = await caller(ctx);
  if (!me) return undefined;
  const personId = ctx.query.get("person");
  if (!personId) return ctx.fail("invalid", "Name the person.", "person");
  const data = await readConversation(
    { db: ctx.db },
    { memberId: me.member.id, now: nowIso(), limits: readLimits(), personId }
  );
  if (!data.person) return ctx.fail("not-found", `${productName()} does not know this person.`, "person");
  return envelope("candidate-conversation", data);
}

export const routes = [
  { method: "GET", path: "/api/screens/inbox", handler: inbox },
  { method: "GET", path: "/api/screens/inbox-mail", handler: inboxMail },
  { method: "GET", path: "/api/screens/candidate-conversation", handler: candidateConversation }
];
