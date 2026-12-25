/* Route: the screen read of the team part. It runs the identity statement, then ONE statement for the screen's
   data, and checks the answer with its payload schema before it leaves.
   ?t=<team id> reads another team (read only); default: the caller's team. */

import type { MemberPerson } from "../../identity/person.ts";
import type { Ctx } from "../../router.ts";
import { idSchema } from "../../../../src/contracts/index.ts";
import { teamReadSchema } from "../../../../src/contracts/screens/api-team.ts";
import { requireRole } from "../../identity/index.ts";
import { nowIso } from "../../usecases/team/write.ts";
import { readTeam } from "../../usecases/team/read-team.ts";

const viewerOf = (me: MemberPerson, teamId: string) => ({
  memberId: me.member.id,
  role: me.role,
  teamId: me.team.id,
  unit: me.member.unit,
  canEdit: me.role === "partner" && teamId === me.team.id
});

/** An optional id from the query string, refused when present and empty. */
function idParam(ctx: Ctx, key: string) {
  const raw = ctx.query.get(key);
  if (raw === null) return null;
  const parsed = idSchema.safeParse(raw);
  if (!parsed.success) ctx.fail("invalid", `${key}: an id is a non-empty text`, key);
  return parsed.data;
}

/** Check the answer against the lane's schema: a shape drift is a 500 with the real reason logged. */
function answer(ctx: Ctx, schema: import("zod").ZodType, screen: string, data: unknown) {
  const body = { screen, at: nowIso(), data };
  const checked = schema.safeParse(body);
  if (!checked.success) {
    console.error(
      `[app:team] screen ${screen}: payload outside its schema: ${JSON.stringify(checked.error.issues.slice(0, 3))}`
    );
    ctx.fail("internal", "This screen could not load. Try again.");
  }
  return checked.data;
}

export const routes = [
  {
    method: "GET",
    path: "/api/screens/team",
    handler: async (ctx: Ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return undefined;
      const teamId = idParam(ctx, "t") ?? me.team.id;
      const data = await readTeam(ctx.db, teamId);
      if (!data) ctx.fail("not-found", "This team cannot be read. Try again.", "t");
      return answer(ctx, teamReadSchema, "team", { viewer: viewerOf(me, teamId), ...data });
    }
  }
];
