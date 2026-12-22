/* GET /api/screens/shortcuts?on=<screen id>
   The keys of the screen the caller is on first, then the rest (usecases/search/read-shortcuts.ts). */

import type { Ctx } from "../../router.ts";
import { screenIdSchema } from "../../../../src/contracts/index.ts";
import { shortcutsReadSchema } from "../../../../src/contracts/screens/api-search.ts";
import { readShortcuts } from "../../usecases/search/read-shortcuts.ts";
import { signedInMember, screenRead } from "./_screen.ts";

async function handler(ctx: Ctx) {
  const memberId = await signedInMember(ctx);
  if (!memberId) return undefined;
  const on = ctx.query.get("on");
  if (on !== null && !screenIdSchema.safeParse(on).success) ctx.fail("invalid", "on names a screen id", "on");
  return screenRead(ctx, "shortcuts", shortcutsReadSchema, readShortcuts({ on }));
}

export const routes = [{ method: "GET", path: "/api/screens/shortcuts", handler }];
