/* Actions of the Inbox part: take-application, take-thread, close-thread, reply-message. Thin: parse with the
   contract, who calls, one use case, then the ActionResult. Each use case publishes after its write.
   reply-message reads the messaging connector the settings name, as the server's start loaded it. */
/** @import { Ctx } from "../../router.mjs" */
/** @import { Database } from "../../db/database.mjs" */
/** @import { ActionNameKey } from "../../../../src/contracts/index.mjs" */
/** What a use case is handed to reach the database and the stream. @typedef {{ db: Database, publish: typeof publish }} Ports */
import { parseActionInput, ACTIONS } from "../../../../src/contracts/index.mjs";
import { publish } from "../../stream/index.mjs";
import { takeApplication, takeThread, closeThread } from "../../usecases/inbox/index.mjs";
import { replyMessage } from "../../usecases/inbox/reply-message.mjs";
import { loadSettings } from "../../../settings/load.mjs";
import { currentConnectors } from "../../../connectors/registry.mjs";
import { caller, nowIso, actionError, answerError } from "./_http.mjs";

/** @template {ActionNameKey} N @param {N} action
    @param {(ports: Ports, memberId: string, input: import("zod").output<(typeof ACTIONS)[N]["input"]>, now: string, teamId: string | null) => Promise<{ changes: unknown }>} exec */
const run = (action, exec) => async (/** @type {Ctx} */ ctx) => {
  const parsed = parseActionInput(action, await ctx.readJson());
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    actionError(ctx, action, "invalid", issue.message, issue.path.join(".") || null);
    return undefined;
  }
  const me = await caller(ctx);
  if (!me) return undefined;
  const at = nowIso();
  try {
    const { changes } = await exec({ db: ctx.db, publish }, me.member.id, parsed.data, at, me.team?.id ?? null);
    return { ok: true, action, at, changes, undoId: null, screens: [...ACTIONS[action].screens] };
  } catch (e) {
    answerError(ctx, action, e);
    return undefined;
  }
};

export const routes = [
  {
    method: "POST",
    path: "/api/actions/take-application",
    handler: run("take-application", (ports, memberId, input, now) =>
      takeApplication(ports, { memberId, applicationId: input.applicationId, now })
    )
  },
  {
    method: "POST",
    path: "/api/actions/take-thread",
    handler: run("take-thread", (ports, memberId, input) => takeThread(ports, { memberId, threadId: input.threadId }))
  },
  {
    method: "POST",
    path: "/api/actions/close-thread",
    handler: run("close-thread", (ports, memberId, input) =>
      closeThread(ports, { memberId, threadId: input.threadId, refused: input.refused })
    )
  },
  {
    method: "POST",
    path: "/api/actions/reply-message",
    handler: run("reply-message", async (ports, memberId, input, now, teamId) =>
      replyMessage(
        { ...ports, messaging: (await currentConnectors(loadSettings())).messaging.connector },
        { memberId, teamId, threadId: input.threadId, text: input.text, key: input.key }
      )
    )
  }
];
