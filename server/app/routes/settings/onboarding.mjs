/* GET /api/screens/onboarding: First sign-in (J17.2 to J17.4). One SQL statement.
   A first sign-in person reads it too (that is its purpose); a person outside the group gets 403. */

/** @import { Ctx } from "../../router.mjs" */
import { onboardingReadSchema } from "../../../../src/contracts/screens/api-settings.mjs";
import { readOnboarding } from "../../usecases/settings/index.mjs";
import { screenCaller, envelope, NO_ACCESS_MESSAGE } from "./_screen.mjs";

async function handler(/** @type {Ctx} */ ctx) {
  const who = await screenCaller(ctx);
  if (!who) return undefined;
  if (who.noAccess) ctx.fail("forbidden", NO_ACCESS_MESSAGE);
  const read = await readOnboarding(ctx.db, who.identity);
  return envelope("onboarding", read.payload, onboardingReadSchema);
}

export const routes = [{ method: "GET", path: "/api/screens/onboarding", handler }];
