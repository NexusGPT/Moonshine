/* The screen read of the Inbox part: inbox. Thin: who calls, one use case. */
import type { Ctx } from "../../router.ts";
import { readInbox, readLimits } from "../../usecases/inbox/index.ts";
import { caller, nowIso } from "./_http.ts";

const envelope = (screen: string, data: unknown) => ({ screen, at: nowIso(), data });

async function inbox(ctx: Ctx) {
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

export const routes = [{ method: "GET", path: "/api/screens/inbox", handler: inbox }];
