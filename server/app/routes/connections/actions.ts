/* The action of connected accounts: connect-connection (a sign-in link). */

import type { Ctx } from "../../router.ts";
import type { ActionNameKey } from "../../../../src/contracts/index.ts";
import { ACTIONS, actionResultSchema, parseActionInput } from "../../../../src/contracts/index.ts";
import { requestSignIn } from "../../usecases/connections/index.ts";
import { deps, envOf, ports } from "./_deps.ts";
import { requireMember, actionFailed, isoNow, originOf } from "./_http.ts";

function inputOf<T>(ctx: Ctx, action: string, parsed: import("zod").ZodSafeParseResult<T>): T | null {
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  ctx.json(400, {
    ok: false,
    action,
    error: { code: "invalid", message: issue?.message ?? "invalid input", field: issue?.path?.join(".") || null }
  });
  return null;
}

const done = (action: ActionNameKey, changes: unknown) =>
  actionResultSchema.parse({
    ok: true,
    action,
    at: isoNow(deps.now()),
    changes,
    undoId: null,
    screens: [...ACTIONS[action].screens]
  });

export const routes = [
  {
    method: "POST",
    path: "/api/actions/connect-connection",
    handler: async (ctx: Ctx) => {
      const action = "connect-connection";
      const me = await requireMember(ctx);
      if (!me) return;
      const input = inputOf(ctx, action, parseActionInput(action, await ctx.readJson()));
      if (!input) return;
      try {
        const r = await requestSignIn(
          ctx.db,
          {
            memberId: me.member.id,
            product: input.product,
            origin: originOf(ctx, deps.env),
            now: deps.now(),
            env: await envOf(ctx.db)
          },
          ports()
        );
        const changes = [];
        if (r.created)
          changes.push({
            record: "connection",
            id: r.connectionId,
            field: "state",
            before: null,
            after: "not connected"
          });
        // The link is handed to the browser only, as the `after` of a change that is not stored.
        changes.push({
          record: "connection",
          id: r.connectionId,
          field: "signInLink",
          before: null,
          after: { url: r.link.url, expiresAt: r.link.expiresAt, kind: r.link.kind, product: r.link.product }
        });
        return done(action, changes);
      } catch (err) {
        return actionFailed(ctx, action, err);
      }
    }
  }
];
