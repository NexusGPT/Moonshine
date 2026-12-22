/* POST /api/actions/save-preference: a person saves their own preference (J25.1, J25.2). */

import type { Ctx } from "../../router.ts";
import { savePreference, PREFERENCE_SCREENS } from "../../usecases/settings/index.ts";
import { runAction } from "./_action.ts";

const handler = (ctx: Ctx) =>
  runAction(ctx, "save-preference", savePreference, { record: "preference", screens: PREFERENCE_SCREENS });

export const routes = [{ method: "POST", path: "/api/actions/save-preference", handler }];
