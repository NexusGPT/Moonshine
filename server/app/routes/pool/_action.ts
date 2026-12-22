/* Helper of the pool action routes (not a route file): the action envelope of docs/CONTRACT.md.
   Who calls (requireRole), parse the input with the contract (strict, never coerced), run the use
   case in ONE transaction, check the answer, THEN publish the stream event, send
   `{ ok: true, action, at, changes, undoId, screens }`. A refusal or a bad input answers its error
   status with `{ ok: false, action, error }`. Identity answers 401/403 itself (identity part). */

import type { Ctx } from "../../router.ts";
import type { Queryable } from "../../db/database.ts";
import { ACTIONS, parseActionInput, actionResultSchema, ERROR_STATUS } from "../../../../src/contracts/index.ts";
import { requireRole } from "../../identity/index.ts";
import { publish } from "../../stream/index.ts";
import { faultOf } from "../../db/database.ts";
import { PoolRefusal } from "../../usecases/pool/refusal.ts";

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

function refuse(
  ctx: Ctx,
  action: string,
  code: import("../../router.ts").ErrorCode,
  message: string,
  field: string | null
) {
  ctx.json(ERROR_STATUS[code], { ok: false, action, error: { code, message, field } });
}

export const actionRoute = <N extends keyof typeof ACTIONS>(
  action: N,
  run: (
    tx: Queryable,
    args: { memberId: string; input: import("../../../../src/contracts/types.ts").ActionInput<N>; now: string }
  ) => Promise<{ changes: object[]; undoId?: string | null; event?: { record: string; id: string } }>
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
    const now = nowIso();
    let out;
    try {
      out = await ctx.db.transaction(tx => run(tx, { memberId: me.member.id, input: parsed.data, now }));
    } catch (e) {
      if (e instanceof PoolRefusal) return refuse(ctx, action, e.code, e.message, e.field);
      throw e;
    }
    const result = actionResultSchema.parse({
      ok: true,
      action,
      at: now,
      changes: out.changes,
      undoId: out.undoId ?? null,
      screens: [...ACTIONS[action].screens]
    });
    if (out.event) {
      try {
        publish(me.member.id, {
          event: "record.changed",
          payload: { ...out.event, screens: [...ACTIONS[action].screens] }
        });
      } catch (e) {
        console.error(`[pool] ${action}: the stream event was not published: ${faultOf(e).message}`);
      }
    }
    return result;
  }
});
