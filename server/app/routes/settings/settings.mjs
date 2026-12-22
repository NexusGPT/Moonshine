/* GET /api/screens/settings: My preferences (J25.1). One SQL statement. */

/** @import { Ctx } from "../../router.mjs" */
import { settingsReadSchema } from "../../../../src/contracts/screens/api-settings.mjs";
import { readSettings } from "../../usecases/settings/index.mjs";
import { screenCaller, envelope, NO_ACCESS_MESSAGE, NO_ROW_MESSAGE } from "./_screen.mjs";

async function handler(/** @type {Ctx} */ ctx) {
  const who = await screenCaller(ctx);
  if (!who) return undefined;
  if (who.noAccess) ctx.fail("forbidden", NO_ACCESS_MESSAGE);
  const read = await readSettings(ctx.db, who.identity);
  if (!read) ctx.fail("forbidden", NO_ROW_MESSAGE);
  return envelope("settings", read.payload, settingsReadSchema);
}

export const routes = [{ method: "GET", path: "/api/screens/settings", handler }];
