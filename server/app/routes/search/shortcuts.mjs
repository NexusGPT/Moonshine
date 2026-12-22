/* GET /api/screens/shortcuts?on=<screen id>
   The keys of the screen the caller is on first, then the rest (usecases/search/read-shortcuts.mjs). */

/** @import { Ctx } from "../../router.mjs" */
import { screenIdSchema } from "../../../../src/contracts/index.mjs";
import { shortcutsReadSchema } from "../../../../src/contracts/screens/api-search.mjs";
import { readShortcuts } from "../../usecases/search/read-shortcuts.mjs";
import { signedInMember, screenRead } from "./_screen.mjs";

async function handler(/** @type {Ctx} */ ctx) {
  const memberId = await signedInMember(ctx);
  if (!memberId) return undefined;
  const on = ctx.query.get("on");
  if (on !== null && !screenIdSchema.safeParse(on).success) ctx.fail("invalid", "on names a screen id", "on");
  return screenRead(ctx, "shortcuts", shortcutsReadSchema, readShortcuts({ on }));
}

export const routes = [{ method: "GET", path: "/api/screens/shortcuts", handler }];
