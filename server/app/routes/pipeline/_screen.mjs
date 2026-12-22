/* Helper of the pipeline routes (not loaded by the router: leading "_"): one screen read route.
   Each read: the caller (requireRole member: a partner passes), the use case, the payload checked against
   its contract schema, the envelope { screen, at, data }. */

/** @import { Ctx } from "../../router.mjs" */
import { requireRole } from "../../identity/index.mjs";
import { screenApiFor } from "../../../../src/contracts/screens.mjs";
import { PIPELINE_SCOPES } from "../../../../src/contracts/screens/api-pipeline.mjs";

/** Now as ISO UTC without milliseconds. */
export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** ?scope=me|team|all, default me; team needs a team. */
export function scopeOf(/** @type {Ctx} */ ctx, /** @type {{ team: object | null }} */ me) {
  const asked = ctx.query.get("scope") ?? "me";
  const scope = PIPELINE_SCOPES.find(s => s === asked);
  if (!scope) ctx.fail("invalid", `scope must be one of ${PIPELINE_SCOPES.join(", ")}`, "scope");
  if (scope === "team" && !me.team) ctx.fail("refused", "You have no team yet: choose Me.", "scope");
  return scope;
}

/** @param {string} screen @param {import("zod").ZodType} readSchema
    @param {(given: { ctx: Ctx, db: Ctx["db"], me: import("../../identity/person.mjs").MemberPerson, now: string }) => unknown} read */
export function screenRoute(screen, readSchema, read) {
  return {
    method: "GET",
    path: screenApiFor(screen),
    handler: async (/** @type {Ctx} */ ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return undefined;
      const at = nowIso();
      const data = await read({ ctx, db: ctx.db, me, now: at });
      if (data === null) ctx.fail("not-found", "This page cannot be found. Back to the pipeline.", null);
      const body = { screen, at, data };
      const checked = readSchema.safeParse(body);
      if (!checked.success) {
        console.error(
          `[pipeline] ${screen} payload breaks its contract: ${JSON.stringify(checked.error.issues.slice(0, 3))}`
        );
        throw new Error(`${screen} payload breaks its contract`);
      }
      return body;
    }
  };
}
