/* Twin-only door for an incoming message (J14: "two mails pushed by the twin"). On the hosted app the
   same use case is fed by the Unipile sync (not built: handoff question 2). Registered only with APP_TWIN=1. */
import { publish } from "../../stream/index.mjs";
import { receiveMessage } from "../../usecases/inbox/index.mjs";

async function incoming(ctx) {
  try {
    return await receiveMessage({ db: ctx.db, publish }, await ctx.readJson());
  } catch (e) {
    if (e?.name === "InboxError") return ctx.fail(e.code, e.message, e.field);
    throw e;
  }
}

export const routes = [{ method: "POST", path: "/api/test/inbox-incoming", handler: incoming, twin: true }];
