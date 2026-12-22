/* Helper of the People and notes action routes (not a route file): the action envelope of docs/CONTRACT.md.
   Who calls (requireRole member: a partner passes), parse the input with the contract (strict, never coerced),
   run the use case in ONE transaction, check the answer, THEN publish its live events (after the commit),
   send `{ ok: true, action, at, changes, undoId, screens }`. A refusal or a bad input answers its error
   status with `{ ok: false, action, error }`. Identity answers 401/403 itself (identity part). */

import { ACTIONS, parseActionInput, actionResultSchema, ERROR_STATUS } from "../../../../src/contracts/index.mjs";
import { requireRole } from "../../identity/index.mjs";
import { publish } from "../../stream/index.mjs";
import { PeopleRefusal } from "../../usecases/people/refusal.mjs";

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

function refuse(ctx, action, code, message, field) {
  ctx.json(ERROR_STATUS[code], { ok: false, action, error: { code, message, field } });
}

/**
 * @template {keyof typeof ACTIONS} N
 * @param {N} action
 * @param {(tx: object, args: { memberId: string, input: import("../../../../src/contracts/types.ts").ActionInput<N>, now: string }) => Promise<{ changes: object[], undoId?: string | null, events?: { to: string, event: object }[] }>} run
 */
export const actionRoute = (action, run) => ({
  method: "POST",
  path: `/api/actions/${action}`,
  async handler(ctx) {
    const me = await requireRole(ctx, "member");
    if (!me) return;
    let body;
    try {
      body = await ctx.readJson();
    } catch (e) {
      return refuse(ctx, action, "invalid", e.message, null);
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
      if (e instanceof PeopleRefusal) return refuse(ctx, action, e.code, e.message, e.field);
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
    for (const { to, event } of out.events ?? []) {
      try {
        publish(to, event);
      } catch (e) {
        console.error(`[people] ${action}: the event ${event.event} was not published: ${e.message}`);
      }
    }
    return result;
  }
});

/** The `record.changed` event every action sends its caller, naming the screens to refresh. */
export const recordChanged = (to, action, record, id) => ({
  to,
  event: { event: "record.changed", payload: { record, id, screens: [...ACTIONS[action].screens] } }
});
