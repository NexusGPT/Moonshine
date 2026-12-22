/* GET /api/screens/alerts
   The caller's alerts, unread first, newest first (usecases/search/read-alerts.ts). */

import type { Ctx } from "../../router.ts";
import { alertsReadSchema } from "../../../../src/contracts/screens/api-search.ts";
import { readAlerts } from "../../usecases/search/read-alerts.ts";
import { signedInMember, screenRead } from "./_screen.ts";

async function handler(ctx: Ctx) {
  const memberId = await signedInMember(ctx);
  if (!memberId) return undefined;
  return screenRead(ctx, "alerts", alertsReadSchema, await readAlerts({ db: ctx.db, memberId }));
}

export const routes = [{ method: "GET", path: "/api/screens/alerts", handler }];
