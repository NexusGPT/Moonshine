/* Twin-only door for an incoming message (J14: "two mails pushed by the twin"). On the hosted app the
   same use case is fed by the Unipile sync (not built: handoff question 2). Registered only with APP_TWIN=1. */
/** @import { Ctx } from "../../router.mjs" */
import { publish } from "../../stream/index.mjs";
import { receiveMessage, incomingMessageSchema, refusalOf, InboxError } from "../../usecases/inbox/index.mjs";

/* The body is read with the use case's own schema and refused in its words; receiveMessage checks it again for its other callers. */
async function incoming(/** @type {Ctx} */ ctx) {
  try {
    const asked = incomingMessageSchema.safeParse(await ctx.readJson());
    if (!asked.success) throw refusalOf(asked.error);
    return await receiveMessage({ db: ctx.db, publish }, asked.data);
  } catch (e) {
    if (e instanceof InboxError) return ctx.fail(e.code, e.message, e.field);
    throw e;
  }
}

export const routes = [{ method: "POST", path: "/api/test/inbox-incoming", handler: incoming, twin: true }];
