/* The actions of connected accounts: connect-connection (a sign-in link), test-connection. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { ActionNameKey } from "../../../../src/contracts/index.mjs" */
import { ACTIONS, actionResultSchema, parseActionInput } from "../../../../src/contracts/index.mjs";
import { requestSignIn, testConnection } from "../../usecases/connections/index.mjs";
import { deps, ports } from "./_deps.mjs";
import { requireMember, actionFailed, isoNow, originOf } from "./_http.mjs";

/** @template T @param {Ctx} ctx @param {string} action @param {import("zod").ZodSafeParseResult<T>} parsed @returns {T | null} */
function inputOf(ctx, action, parsed) {
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  ctx.json(400, {
    ok: false,
    action,
    error: { code: "invalid", message: issue?.message ?? "invalid input", field: issue?.path?.join(".") || null }
  });
  return null;
}

const done = (/** @type {ActionNameKey} */ action, /** @type {unknown} */ changes) =>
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
    handler: async (/** @type {Ctx} */ ctx) => {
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
            env: deps.env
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
  },
  {
    method: "POST",
    path: "/api/actions/test-connection",
    handler: async (/** @type {Ctx} */ ctx) => {
      const action = "test-connection";
      const me = await requireMember(ctx);
      if (!me) return;
      const input = inputOf(ctx, action, parseActionInput(action, await ctx.readJson()));
      if (!input) return;
      try {
        const r = await testConnection(
          ctx.db,
          { memberId: me.member.id, connectionId: input.connectionId, now: deps.now(), env: deps.env },
          ports()
        );
        return done(action, [
          { record: "connection", id: r.connectionId, field: "lastTestAt", before: r.lastTestBefore, after: r.at },
          { record: "connection-event", id: r.eventId, field: "kind", before: null, after: r.kind }
        ]);
      } catch (err) {
        return actionFailed(ctx, action, err);
      }
    }
  }
];
