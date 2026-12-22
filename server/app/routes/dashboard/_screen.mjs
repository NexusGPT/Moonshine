/* Helper of the dashboard routes (not loaded by the router: leading "_"): one screen read route.
   Each read: the caller (requireRole member: a partner passes), the scope from ?scope= (default team),
   the use case, the payload checked against its contract schema, the envelope { screen, at, data }. */

/** @import { Ctx } from "../../router.mjs" */
import { requireRole } from "../../identity/index.mjs";
import { screenApiFor } from "../../../../src/contracts/screens.mjs";
import { DASH_SCOPES } from "../../../../src/contracts/screens/api-dashboard.mjs";

/** Now as ISO UTC without milliseconds. */
export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** @param {string} screen @param {import("zod").ZodType} readSchema
    @param {(given: { ctx: Ctx, db: Ctx["db"], me: import("../../identity/person.mjs").MemberPerson, now: string, scope: (typeof DASH_SCOPES)[number] }) => unknown} read */
export function screenRoute(screen, readSchema, read) {
  return {
    method: "GET",
    path: screenApiFor(screen),
    handler: async (/** @type {Ctx} */ ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return undefined;
      const given = ctx.query.get("scope") ?? "team";
      const scope = DASH_SCOPES.find(s => s === given);
      if (!scope) ctx.fail("invalid", `scope must be one of ${DASH_SCOPES.join(", ")}`, "scope");
      if (scope === "team" && !me.team) ctx.fail("refused", "You have no team yet: choose Me.", "scope");
      const at = nowIso();
      const data = await read({ ctx, db: ctx.db, me, scope, now: at });
      const body = { screen, at, data };
      const checked = readSchema.safeParse(body);
      if (!checked.success) {
        console.error(
          `[dashboard] ${screen} payload breaks its contract: ${JSON.stringify(checked.error.issues.slice(0, 3))}`
        );
        throw new Error(`${screen} payload breaks its contract`);
      }
      return body;
    }
  };
}
