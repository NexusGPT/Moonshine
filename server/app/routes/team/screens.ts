/* Routes: the four screen reads of the team part. Each runs the identity statement, then ONE statement
   for the screen's data, and checks the answer with the lane's payload schema before it leaves.
   - team    ?t=<team id> reads another team (read only); default: the caller's team
   - teams   every team
   - member  ?member=<member id> (default: the caller)
   - rules   the rules of contact; a member reads, a partner may edit */

import type { MemberPerson } from "../../identity/person.ts";
import type { Ctx } from "../../router.ts";
import { idSchema } from "../../../../src/contracts/index.ts";
import {
  teamReadSchema,
  teamsReadSchema,
  memberReadSchema,
  rulesReadSchema
} from "../../../../src/contracts/screens/api-team.ts";
import { RULE_REASONS } from "../../domain/ranking/constants.ts";
import { requireRole } from "../../identity/index.ts";
import { nowIso } from "../../usecases/team/write.ts";
import { readTeam } from "../../usecases/team/read-team.ts";
import { readTeams } from "../../usecases/team/read-teams.ts";
import { readMember } from "../../usecases/team/read-member.ts";
import { readRules } from "../../usecases/team/read-rules.ts";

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
  },
  {
    method: "GET",
    path: "/api/screens/teams",
    handler: async (ctx: Ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return undefined;
      const data = await readTeams(ctx.db, me.team.id);
      const viewer = { memberId: me.member.id, role: me.role, teamId: me.team.id, canCreate: me.role === "partner" };
      return answer(ctx, teamsReadSchema, "teams", { viewer, ...data });
    }
  },
  {
    method: "GET",
    path: "/api/screens/member",
    handler: async (ctx: Ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return undefined;
      const memberId = idParam(ctx, "member") ?? me.member.id;
      const data = await readMember(ctx.db, memberId);
      if (!data) ctx.fail("not-found", "This member is not in a team.", "member");
      return answer(ctx, memberReadSchema, "member", { viewer: viewerOf(me, data.member.team.id), ...data });
    }
  },
  {
    method: "GET",
    path: "/api/screens/rules",
    handler: async (ctx: Ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return undefined;
      const { clients, ...rest } = await readRules(ctx.db);
      const viewer = {
        memberId: me.member.id,
        role: me.role,
        teamId: me.team.id,
        unit: me.member.unit,
        canEdit: me.role === "partner"
      };
      return answer(ctx, rulesReadSchema, "rules", {
        viewer,
        clientRule: { text: RULE_REASONS.atClient, clients },
        ...rest
      });
    }
  }
];
