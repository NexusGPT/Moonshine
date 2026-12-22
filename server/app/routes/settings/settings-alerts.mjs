/* GET /api/screens/settings-alerts: What Moonshine tells me (J25.2). One SQL statement. */

/** @import { Ctx } from "../../router.mjs" */
import { settingsAlertsReadSchema } from "../../../../src/contracts/screens/api-settings.mjs";
import { readSettingsAlerts, DEFAULT_TIME_ZONE } from "../../usecases/settings/index.mjs";
import { screenCaller, envelope, NO_ACCESS_MESSAGE, NO_ROW_MESSAGE } from "./_screen.mjs";

async function handler(/** @type {Ctx} */ ctx) {
  const who = await screenCaller(ctx);
  if (!who) return undefined;
  if (who.noAccess) ctx.fail("forbidden", NO_ACCESS_MESSAGE);
  const read = await readSettingsAlerts(ctx.db, who.identity, { timeZone: DEFAULT_TIME_ZONE, now: new Date() });
  if (!read) ctx.fail("forbidden", NO_ROW_MESSAGE);
  return envelope("settings-alerts", read.payload, settingsAlertsReadSchema);
}

export const routes = [{ method: "GET", path: "/api/screens/settings-alerts", handler }];
