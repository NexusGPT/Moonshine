/* GET /api/screens/settings: My preferences (J25.1). One SQL statement. */

import type { Ctx } from "../../router.ts";
import { settingsReadSchema } from "../../../../src/contracts/screens/api-settings.ts";
import { readSettings } from "../../usecases/settings/index.ts";
import { screenCaller, envelope, NO_ACCESS_MESSAGE, NO_ROW_MESSAGE } from "./_screen.ts";

async function handler(ctx: Ctx) {
  const who = await screenCaller(ctx);
  if (!who) return undefined;
  if (who.noAccess) ctx.fail("forbidden", NO_ACCESS_MESSAGE);
  const read = await readSettings(ctx.db, who.identity);
  if (!read) ctx.fail("forbidden", NO_ROW_MESSAGE);
  return envelope("settings", read.payload, settingsReadSchema);
}

export const routes = [{ method: "GET", path: "/api/screens/settings", handler }];
