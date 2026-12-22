/* POST /api/actions/set-onboarding-step: a person marks one of their first sign-in steps (J17.2 to J17.4). */

import type { Ctx } from "../../router.ts";
import { setOnboardingStep, ONBOARDING_SCREENS } from "../../usecases/settings/index.ts";
import { runAction } from "./_action.ts";

const handler = (ctx: Ctx) =>
  runAction(ctx, "set-onboarding-step", setOnboardingStep, { record: "onboarding-step", screens: ONBOARDING_SCREENS });

export const routes = [{ method: "POST", path: "/api/actions/set-onboarding-step", handler }];
