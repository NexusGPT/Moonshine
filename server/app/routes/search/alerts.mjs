/* GET /api/screens/alerts
   The caller's alerts, unread first, newest first (usecases/search/read-alerts.mjs). */

/** @import { Ctx } from "../../router.mjs" */
import { alertsReadSchema } from "../../../../src/contracts/screens/api-search.mjs";
import { readAlerts } from "../../usecases/search/read-alerts.mjs";
import { signedInMember, screenRead } from "./_screen.mjs";

async function handler(/** @type {Ctx} */ ctx) {
  const memberId = await signedInMember(ctx);
  if (!memberId) return undefined;
  return screenRead(ctx, "alerts", alertsReadSchema, await readAlerts({ db: ctx.db, memberId }));
}

export const routes = [{ method: "GET", path: "/api/screens/alerts", handler }];
