/* Helpers of the need routes (a `_` file: the router does not load it as a route file).
   - callerMemberId: identity first (requireRole member: a partner passes, `no access` and first sign-in get 403).
   - screen: answers { screen, at, data } after checking data against the screen's payload schema.
   - action: checks the body with the contract (parseActionInput, never coerced), runs the use case, and answers the
     ActionResult; a refusal answers { ok: false, action, error } with the error's HTTP status. */

import type { Ctx, ErrorCode } from "../../router.ts";
import type { ActionNameKey } from "../../../../src/contracts/index.ts";
import { requireRole } from "../../identity/index.ts";
import { runStep, publish } from "./_deps.ts";
import { type ACTIONS, parseActionInput, ERROR_STATUS } from "../../../../src/contracts/index.ts";
import { NeedActionError } from "../../usecases/need/need-access.ts";
import { isoNow } from "../../usecases/need/action-result.ts";

const LOG = "[app:need]";

export async function callerMemberId(ctx: Ctx) {
  const me = await requireRole(ctx, "member");
  return me ? me.member.id : null;
}

export function screen(id: string, schema: import("zod").ZodType, read: (ctx: Ctx, memberId: string) => unknown) {
  return async (ctx: Ctx) => {
    const memberId = await callerMemberId(ctx);
    if (!memberId) return undefined;
    const data = await read(ctx, memberId);
    const body = { screen: id, at: isoNow(), data };
    const checked = schema.safeParse(body);
    if (!checked.success) {
      const issues = checked.error.issues
        .slice(0, 5)
        .map((i: { path: PropertyKey[]; message: string }) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      console.error(`${LOG} screen ${id}: the payload is outside its schema: ${issues}`);
      ctx.fail("internal", `the screen ${id} could not be read`);
    }
    return checked.data;
  };
}

const refusal = (ctx: Ctx, action: string, code: ErrorCode, message: string, field: string | null | undefined) => {
  ctx.json(ERROR_STATUS[code] ?? 500, { ok: false, action, error: { code, message, field } });
  return undefined;
};

export function action<N extends ActionNameKey>(
  name: N,
  usecase: (given: {
    db: Ctx["db"];
    memberId: string;
    input: import("zod").output<(typeof ACTIONS)[N]["input"]>;
    runStep: typeof runStep;
    publish: typeof publish;
  }) => unknown
) {
  return async (ctx: Ctx) => {
    const memberId = await callerMemberId(ctx);
    if (!memberId) return undefined;
    const parsed = parseActionInput(name, await ctx.readJson());
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue.path.length ? String(issue.path[0]) : null;
      return refusal(ctx, name, "invalid", field ? `${field}: ${issue.message}` : issue.message, field);
    }
    try {
      return await usecase({ db: ctx.db, memberId, input: parsed.data, runStep, publish });
    } catch (e) {
      if (!(e instanceof NeedActionError)) throw e;
      if ("stepError" in e && e.stepError) console.error(`${LOG} ${name}: ${e.code}: ${e.stepError}`);
      return refusal(ctx, name, e.code, e.message, e.field ?? null);
    }
  };
}
