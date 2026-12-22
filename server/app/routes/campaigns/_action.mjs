/* Helper of the campaign action routes (not a route file): the action envelope of docs/CONTRACT.md.
   Who calls (requireRole member; a partner passes), parse the input with the contract (strict), run the use case,
   check the answer, THEN publish `record.changed` to the caller, send the ActionResult. A refusal answers its
   error status with { ok: false, action, error }. `tx: false` runs the use case outside one transaction (a run
   manages its own transactions). */

/** @import { Ctx, ErrorCode } from "../../router.mjs" */
/** @import { Database, Queryable } from "../../db/database.mjs" */
/** @import { ActionNameKey } from "../../../../src/contracts/index.mjs" */
/** What a campaign use case is given. @template {ActionNameKey} N
    @typedef {{ memberId: string, input: import("zod").output<(typeof ACTIONS)[N]["input"]>, now: string, nowDate: Date, db: Database }} Args */
/** What it answers: the changes, and the record event to publish. @typedef {{ changes: unknown, event?: { record: string, id: string } }} Out */
import { ACTIONS, parseActionInput, actionResultSchema, ERROR_STATUS } from "../../../../src/contracts/index.mjs";
import { requireRole } from "../../identity/index.mjs";
import { publish } from "../../stream/index.mjs";
import { CampaignRefusal } from "../../usecases/campaigns/refusal.mjs";
import { NeedActionError } from "../../usecases/need/need-access.mjs";
import { faultOf } from "../../db/database.mjs";
import { nowOf, isoSecond } from "./_http.mjs";

/** @param {Ctx} ctx @param {string} action @param {ErrorCode} code @param {string} message @param {string | null | undefined} field */
function refuse(ctx, action, code, message, field) {
  ctx.json(ERROR_STATUS[code], { ok: false, action, error: { code, message, field } });
}

/** @template {ActionNameKey} N @param {N} action @param {(db: Queryable, args: Args<N>) => Promise<Out>} run @param {{ tx?: boolean }} [options] */
export const actionRoute = (action, run, { tx = true } = {}) => ({
  method: "POST",
  path: `/api/actions/${action}`,
  async handler(/** @type {Ctx} */ ctx) {
    const me = await requireRole(ctx, "member");
    if (!me) return;
    let body;
    try {
      body = await ctx.readJson();
    } catch (e) {
      return refuse(ctx, action, "invalid", faultOf(e).message ?? "", null);
    }
    const parsed = parseActionInput(action, body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return refuse(ctx, action, "invalid", issue.message, issue.path.length ? String(issue.path[0]) : null);
    }
    const now = nowOf(ctx);
    const args = { memberId: me.member.id, input: parsed.data, now: isoSecond(now), nowDate: now, db: ctx.db };
    let out;
    try {
      out = tx ? await ctx.db.transaction(t => run(t, args)) : await run(ctx.db, args);
    } catch (e) {
      if (e instanceof CampaignRefusal || e instanceof NeedActionError)
        return refuse(ctx, action, e.code, e.message, e.field);
      throw e;
    }
    const result = actionResultSchema.parse({
      ok: true,
      action,
      at: isoSecond(now),
      changes: out.changes,
      undoId: null,
      screens: [...ACTIONS[action].screens]
    });
    if (out.event) {
      try {
        publish(me.member.id, {
          event: "record.changed",
          payload: { ...out.event, screens: [...ACTIONS[action].screens] }
        });
      } catch (e) {
        console.error(`[app:campaigns] ${action}: the stream event was not published: ${faultOf(e).message}`);
      }
    }
    return result;
  }
});
