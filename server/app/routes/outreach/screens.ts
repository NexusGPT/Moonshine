/* Screen reads of the outreach part: GET /api/screens/outreach and /outreach-send.
   Thin: who is calling, the one-statement read, the payload checked against its contract schema. */

import type { Ctx } from "../../router.ts";
import { requireRole } from "../../identity/index.ts";
import { readOutreach } from "../../usecases/outreach/read-outreach.ts";
import { readOutreachSend } from "../../usecases/outreach/read-outreach-send.ts";
import { outreachReadSchema, outreachSendReadSchema } from "../../../../src/contracts/screens/api-outreach.ts";

const list = (value: string | null) =>
  value
    ? value
        .split(",")
        .map(s => s.trim())
        .filter(Boolean)
    : null;

function answer(ctx: Ctx, screen: string, schema: import("zod").ZodType, data: unknown) {
  const body = { screen, at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"), data };
  const checked = schema.safeParse(body);
  if (!checked.success) {
    const issue = checked.error.issues[0];
    console.error(
      `[app:outreach] req=${ctx.requestId} ${screen} payload outside its schema: ${issue.path.join(".")}: ${issue.message}`
    );
    ctx.fail("internal", `The ${screen} read is outside its contract: ${issue.path.join(".")}: ${issue.message}`);
  }
  return checked.data;
}

export const routes = [
  {
    method: "GET",
    path: "/api/screens/outreach",
    handler: async (ctx: Ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return;
      const data = await readOutreach(ctx.db, {
        memberId: me.member.id,
        teamId: me.team?.id ?? null,
        personIds: list(ctx.query.get("people")),
        needId: ctx.query.get("needId") || null,
        now: new Date()
      });
      return answer(ctx, "outreach", outreachReadSchema, data);
    }
  },
  {
    method: "GET",
    path: "/api/screens/outreach-send",
    handler: async (ctx: Ctx) => {
      const me = await requireRole(ctx, "member");
      if (!me) return;
      const data = await readOutreachSend(ctx.db, {
        memberId: me.member.id,
        memberName: me.member.name,
        teamId: me.team?.id ?? null,
        now: new Date()
      });
      return answer(ctx, "outreach-send", outreachSendReadSchema, data);
    }
  }
];
