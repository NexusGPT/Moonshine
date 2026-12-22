/* POST /api/actions/read-alert { alertId }
   Marks one of the caller's alerts read (usecases/search/mark-alert-read.mjs), then publishes
   record.changed to the caller AFTER the write succeeded. Answers the contract's ActionResult. */

/** @import { Ctx } from "../../router.mjs" */
import { faultOf } from "../../db/database.mjs";
import { parseActionInput, ACTIONS, ERROR_STATUS } from "../../../../src/contracts/index.mjs";
import { publish } from "../../stream/index.mjs";
import { markAlertRead } from "../../usecases/search/mark-alert-read.mjs";
import { signedInMember, nowIso } from "./_screen.mjs";

const ACTION = "read-alert";

function refuse(
  /** @type {Ctx} */ ctx,
  /** @type {import("../../router.mjs").ErrorCode} */ code,
  /** @type {string} */ message,
  /** @type {string | null} */ field = null
) {
  ctx.json(ERROR_STATUS[code], { ok: false, action: ACTION, error: { code, message, field } });
}

async function handler(/** @type {Ctx} */ ctx) {
  const memberId = await signedInMember(ctx);
  if (!memberId) return undefined;
  const parsed = parseActionInput(ACTION, await ctx.readJson());
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return refuse(ctx, "invalid", issue.message, issue.path.join(".") || null);
  }
  const result = await markAlertRead({ db: ctx.db, memberId, alertId: parsed.data.alertId });
  if (!result.found || !result.change) return refuse(ctx, "not-found", "no such alert among yours", "alertId");
  const screens = [...ACTIONS[ACTION].screens];
  try {
    publish(memberId, { event: "record.changed", payload: { record: "alert", id: result.change.id, screens } });
  } catch (err) {
    console.error(`[api-search] req=${ctx.requestId} read-alert saved, live event not sent: ${faultOf(err).message}`);
  }
  const changes = result.change.before === true ? [] : [result.change];
  return { ok: true, action: ACTION, at: nowIso(), changes, undoId: null, screens };
}

export const routes = [{ method: "POST", path: "/api/actions/read-alert", handler }];
