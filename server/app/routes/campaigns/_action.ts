/* Helper of the campaign action routes (not a route file): the action envelope of docs/CONTRACT.md.
   Who calls (requireRole member; a partner passes), parse the input with the contract (strict), run the use case,
   check the answer, THEN publish `record.changed` to the caller, send the ActionResult. A refusal answers its
   error status with { ok: false, action, error }. `tx: false` runs the use case outside one transaction (a run
   manages its own transactions). */

import type { Ctx, ErrorCode } from "../../router.ts";
import type { Database, Queryable } from "../../db/database.ts";
import type { ActionNameKey } from "../../../../src/contracts/index.ts";
/** What a campaign use case is given. */
export type Args<N extends ActionNameKey> = {
  memberId: string;
  input: import("zod").output<(typeof ACTIONS)[N]["input"]>;
  now: string;
  nowDate: Date;
  db: Database;
};
/** What it answers: the changes, and the record event to publish. */
export type Out = { changes: unknown; event?: { record: string; id: string } };
import { ACTIONS, parseActionInput, actionResultSchema, ERROR_STATUS } from "../../../../src/contracts/index.ts";
import { requireRole } from "../../identity/index.ts";
import { publish } from "../../stream/index.ts";
import { CampaignRefusal } from "../../usecases/campaigns/refusal.ts";
import { NeedActionError } from "../../usecases/need/need-access.ts";
import { faultOf } from "../../db/database.ts";
import { nowOf, isoSecond } from "./_http.ts";

function refuse(ctx: Ctx, action: string, code: ErrorCode, message: string, field: string | null | undefined) {
  ctx.json(ERROR_STATUS[code], { ok: false, action, error: { code, message, field } });
}

export const actionRoute = <N extends ActionNameKey>(
  action: N,
  run: (db: Queryable, args: Args<N>) => Promise<Out>,
  { tx = true }: { tx?: boolean } = {}
) => ({
  method: "POST",
  path: `/api/actions/${action}`,
  async handler(ctx: Ctx) {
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
