/* Helper of the settings actions (not a route file).

   runAction(ctx, name, work, { record, screens }):
   1. who calls (identity part): no identity -> 401 by the identity part; outside the group -> 403; a Nexus
      person Moonshine holds no member row for -> 422 refused (nobody added them yet);
   2. the body, parsed with the contract (parseActionInput: strict, nothing coerced) -> 400 invalid, field named;
   3. work(db, { memberId, input }) writes in ONE transaction -> { id, changes } (a SettingsRefusal -> its code);
   4. AFTER the commit, `record.changed` is published to the caller (a publish failure is logged, the write stands);
   5. the answer: ActionResult { ok: true, action, at, changes, undoId: null, screens }, checked against the contract.
   An error answers { ok: false, action, error } with the code's HTTP status (docs/CONTRACT.md "Action envelope"). */

import type { Ctx, ErrorCode } from "../../router.ts";
import type { Database } from "../../db/database.ts";
import type { ActionNameKey } from "../../../../src/contracts/index.ts";
import { type ACTIONS, parseActionInput, actionResultSchema, ERROR_STATUS } from "../../../../src/contracts/index.ts";
import { requirePerson, ACCESS_NO_ACCESS } from "../../identity/index.ts";
import { publish } from "../../stream/index.ts";
import { faultOf } from "../../db/database.ts";
import { SettingsRefusal } from "../../usecases/settings/index.ts";
import { NO_ACCESS_MESSAGE, NO_ROW_MESSAGE } from "./_screen.ts";

function refuse(ctx: Ctx, action: string, code: ErrorCode, message: string, field: string | null = null) {
  ctx.json(ERROR_STATUS[code], { ok: false, action, error: { code, message, field } });
  return undefined;
}

export async function runAction<N extends ActionNameKey>(
  ctx: Ctx,
  action: N,
  work: (
    db: Database,
    given: { memberId: string; input: import("zod").output<(typeof ACTIONS)[N]["input"]> }
  ) => Promise<{ id: string; changes: unknown }>,
  { record, screens }: { record: string; screens: readonly string[] }
) {
  const me = await requirePerson(ctx);
  if (!me) return undefined;
  if (me.access === ACCESS_NO_ACCESS) return refuse(ctx, action, "forbidden", NO_ACCESS_MESSAGE);
  if (!me.member) return refuse(ctx, action, "refused", NO_ROW_MESSAGE);
  const parsed = parseActionInput(action, await ctx.readJson());
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.length
      ? String(issue.path[0])
      : issue.code === "unrecognized_keys"
        ? (issue.keys[0] ?? null)
        : null;
    return refuse(ctx, action, "invalid", `${field ?? "input"}: ${issue.message}`, field);
  }
  let done;
  try {
    done = await work(ctx.db, { memberId: me.member.id, input: parsed.data });
  } catch (e) {
    if (e instanceof SettingsRefusal) return refuse(ctx, action, e.code, e.message, e.field);
    throw e;
  }
  try {
    publish(me.member.id, { event: "record.changed", payload: { record, id: done.id, screens: [...screens] } });
  } catch (e) {
    console.error(
      `[settings] req=${ctx.requestId} ${action} saved ${record} ${done.id} but the live event failed: ${faultOf(e).message}`
    );
  }
  return actionResultSchema.parse({
    ok: true,
    action,
    at: new Date().toISOString(),
    changes: done.changes,
    undoId: null,
    screens: [...screens]
  });
}
