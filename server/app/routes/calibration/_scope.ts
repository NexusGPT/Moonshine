// Helper of the calibration routes (not loaded as a route file): who is calling, and the scope every query uses.
import { requireRole } from "../../identity/index.ts";

/** What these routes read of a request. */
export type Ctx = import("../../router.ts").Ctx;

/**
 * Resolves the caller (a member or a partner, member) and returns the scope of every calibration query,
 * taken from the signed-in person only. Returns null when requireRole already answered 401/403.
 */
export async function calibrationScope(
  ctx: Ctx
): Promise<{ memberId: string; role: string; teamId: string | null } | null> {
  const me = await requireRole(ctx, "member");
  if (!me) return null;
  return { memberId: me.member.id, role: me.role, teamId: me.team?.id ?? null };
}

/** The `needId` query parameter, or null when absent or empty. */
export const needIdParam = (ctx: Ctx) => {
  const v = ctx.query.get("needId");
  return v && v.trim() ? v.trim() : null;
};
