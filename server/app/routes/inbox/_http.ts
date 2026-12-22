/* Helpers of the Inbox routes (not loaded as a route file). */
import type { Ctx } from "../../router.ts";
import { requirePerson } from "../../identity/index.ts";
import { InboxError } from "../../usecases/inbox/index.ts";
import { ERROR_STATUS } from "../../../../src/contracts/index.ts";
import { productName } from "../../../settings/load.ts";

export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** The caller with a member row, or null after answering 401/403. */
export async function caller(ctx: Ctx) {
  const me = await requirePerson(ctx);
  if (!me) return null;
  if (!me.member) {
    ctx.json(403, {
      error: { code: "forbidden", message: `no access: you are not in the ${productName()} group`, field: null }
    });
    return null;
  }
  return { ...me, member: me.member };
}

/** An action's error answer: `{ ok: false, action, error }` with the contract status. */
export function actionError(
  ctx: Ctx,
  action: string,
  code: import("../../router.ts").ErrorCode,
  message: string,
  field: string | null = null
) {
  ctx.json(ERROR_STATUS[code] ?? 500, { ok: false, action, error: { code, message, field } });
}

/** Map a thrown InboxError to its answer; rethrow anything else (the router logs it as 500). */
export function answerError(ctx: Ctx, action: string, e: unknown) {
  if (e instanceof InboxError) {
    console.error(`[app:inbox] ${action} ${e.code}: ${e.message}`);
    actionError(ctx, action, e.code, e.message, e.field);
    return;
  }
  throw e;
}
