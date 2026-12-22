/* POST /api/actions/set-onboarding-step: a person marks one of their first sign-in steps (J17.2 to J17.4). */

/** @import { Ctx } from "../../router.mjs" */
import { setOnboardingStep, ONBOARDING_SCREENS } from "../../usecases/settings/index.mjs";
import { runAction } from "./_action.mjs";

const handler = (/** @type {Ctx} */ ctx) =>
  runAction(ctx, "set-onboarding-step", setOnboardingStep, { record: "onboarding-step", screens: ONBOARDING_SCREENS });

export const routes = [{ method: "POST", path: "/api/actions/set-onboarding-step", handler }];
