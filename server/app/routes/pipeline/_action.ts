/* Helper of the pipeline routes (not loaded by the router: leading "_"): one action route.
   The caller (requireRole member), the input parsed with the contract (strict), the use case, then AFTER the
   write: one `pipeline-entry.moved` per stage change and one `record.changed`, to each person to tell.
   Without a real CRM the port is the sample one: every action is refused unless the installation has the sample agency.
   A refusal answers its contract status with { ok: false, action, error }. */

import type { Ctx, ErrorCode } from "../../router.ts";
import type { Database } from "../../db/database.ts";
import type { ActionNameKey } from "../../../../src/contracts/index.ts";
/** What a pipeline use case answers: who to tell, the entry that moved, and what changed. */
export type Out = {
  notify: string[];
  id: string;
  from?: string | null;
  entry?: { id: string; needId: string; personId: string; stage: unknown } | null;
  changes: unknown;
  undoId?: string | null;
};
import { requireRole } from "../../identity/index.ts";
import { publish } from "../../stream/index.ts";
import { ACTIONS, ERROR_STATUS, parseActionInput, actionResultSchema } from "../../../../src/contracts/index.ts";
import { actionApiFor } from "../../../../src/contracts/screens.ts";
import { ActionRefusal } from "../../usecases/dashboard/action-error.ts";
import { createCrmPort, crmMode } from "../../../../src/contracts/crm-connector.ts";
import { sampleChosen } from "../../usecases/setup/start.ts";
import { faultOf } from "../../db/database.ts";
import { nowIso } from "./_screen.ts";

const failWith = (ctx: Ctx, action: string, code: ErrorCode, message: string, field: string | null | undefined) =>
  ctx.json(ERROR_STATUS[code], { ok: false, action, error: { code, message, field } });

const tell = (ctx: Ctx, action: string, to: string, event: { event: string; payload: object }) => {
  try {
    publish(to, event);
  } catch (e) {
    console.error(
      `[pipeline] req=${ctx.requestId} ${action} saved, event ${event.event} to ${to} failed: ${faultOf(e).message}`
    );
  }
};

export function actionRoute<N extends ActionNameKey>(
  action: N,
  run: (given: {
    db: Database;
    crm: ReturnType<typeof createCrmPort>;
    me: import("../../identity/person.ts").MemberPerson;
    input: import("zod").output<(typeof ACTIONS)[N]["input"]>;
    now: string;
  }) => Promise<Out>
) {
  return {
    method: "POST",
    path: actionApiFor(action),
    handler: async (ctx: Ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return undefined;
      const parsed = parseActionInput(action, await ctx.readJson());
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = issue.path.length ? String(issue.path[0]) : null;
        return failWith(ctx, action, "invalid", `${issue.path.join(".") || "input"}: ${issue.message}`, field);
      }
      if (crmMode() !== "real" && !(await sampleChosen(ctx.db)))
        return failWith(ctx, action, "refused", "No CRM is connected", null);
      const at = nowIso();
      let out;
      try {
        out = await run({ db: ctx.db, crm: createCrmPort({ db: ctx.db }), me, input: parsed.data, now: at });
      } catch (e) {
        if (e instanceof ActionRefusal) {
          console.log(`[pipeline] req=${ctx.requestId} ${action} refused ${e.code}: ${e.message}`);
          return failWith(ctx, action, e.code, e.message, e.field);
        }
        throw e;
      }
      const { record, screens } = ACTIONS[action];
      for (const to of out.notify) {
        if (out.entry && out.from !== out.entry.stage) {
          tell(ctx, action, to, {
            event: "pipeline-entry.moved",
            payload: {
              entryId: out.entry.id,
              needId: out.entry.needId,
              personId: out.entry.personId,
              from: out.from,
              to: out.entry.stage
            }
          });
        }
        tell(ctx, action, to, { event: "record.changed", payload: { record, id: out.id, screens: [...screens] } });
      }
      const result = { ok: true, action, at, changes: out.changes, undoId: out.undoId ?? null, screens: [...screens] };
      const checked = actionResultSchema.safeParse(result);
      if (!checked.success)
        throw new Error(`${action} result breaks its contract: ${JSON.stringify(checked.error.issues.slice(0, 3))}`);
      return result;
    }
  };
}
