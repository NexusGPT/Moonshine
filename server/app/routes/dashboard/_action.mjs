/* Helper of the dashboard routes (not loaded by the router: leading "_"): one action route.
   Each action: the caller (requireRole member: a partner passes), the input parsed with the contract
   (parseActionInput, strict), the use case (one transaction), then AFTER the write one
   `record.changed` event per person to tell, then the ActionResult. A refusal answers its contract
   status with { ok: false, action, error }. */

/** @import { Ctx, ErrorCode } from "../../router.mjs" */
/** @import { Database } from "../../db/database.mjs" */
/** @import { ActionNameKey } from "../../../../src/contracts/index.mjs" */
/** What a dashboard use case answers: who to tell, the record, and what changed. @typedef {{ notify: string[], id: string, changes: unknown }} Out */
import { requireRole } from "../../identity/index.mjs";
import { publish } from "../../stream/index.mjs";
import { ACTIONS, ERROR_STATUS, parseActionInput, actionResultSchema } from "../../../../src/contracts/index.mjs";
import { actionApiFor } from "../../../../src/contracts/screens.mjs";
import { ActionRefusal } from "../../usecases/dashboard/action-error.mjs";
import { faultOf } from "../../db/database.mjs";
import { nowIso } from "./_screen.mjs";

const failWith = (
  /** @type {Ctx} */ ctx,
  /** @type {string} */ action,
  /** @type {ErrorCode} */ code,
  /** @type {string} */ message,
  /** @type {string | null | undefined} */ field
) => ctx.json(ERROR_STATUS[code], { ok: false, action, error: { code, message, field } });

/** @template {ActionNameKey} N @param {N} action
    @param {(given: { db: Database, me: import("../../identity/person.mjs").MemberPerson, input: import("zod").output<(typeof ACTIONS)[N]["input"]>, now: string }) => Promise<Out>} run */
export function actionRoute(action, run) {
  return {
    method: "POST",
    path: actionApiFor(action),
    handler: async (/** @type {Ctx} */ ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return undefined;
      const parsed = parseActionInput(action, await ctx.readJson());
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = issue.path.length ? String(issue.path[0]) : null;
        return failWith(ctx, action, "invalid", `${issue.path.join(".") || "input"}: ${issue.message}`, field);
      }
      const at = nowIso();
      let out;
      try {
        out = await run({ db: ctx.db, me, input: parsed.data, now: at });
      } catch (e) {
        if (e instanceof ActionRefusal) {
          console.log(`[dashboard] req=${ctx.requestId} ${action} refused ${e.code}: ${e.message}`);
          return failWith(ctx, action, e.code, e.message, e.field);
        }
        throw e;
      }
      const { record, screens } = ACTIONS[action];
      for (const to of out.notify) {
        try {
          publish(to, { event: "record.changed", payload: { record, id: out.id, screens: [...screens] } });
        } catch (e) {
          console.error(
            `[dashboard] req=${ctx.requestId} ${action} saved, event to ${to} failed: ${faultOf(e).message}`
          );
        }
      }
      const result = { ok: true, action, at, changes: out.changes, undoId: null, screens: [...screens] };
      const checked = actionResultSchema.safeParse(result);
      if (!checked.success)
        throw new Error(`${action} result breaks its contract: ${JSON.stringify(checked.error.issues.slice(0, 3))}`);
      return result;
    }
  };
}
