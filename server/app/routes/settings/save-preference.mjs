/* POST /api/actions/save-preference: a person saves their own preference (J25.1, J25.2). */

/** @import { Ctx } from "../../router.mjs" */
import { savePreference, PREFERENCE_SCREENS } from "../../usecases/settings/index.mjs";
import { runAction } from "./_action.mjs";

const handler = (/** @type {Ctx} */ ctx) =>
  runAction(ctx, "save-preference", savePreference, { record: "preference", screens: PREFERENCE_SCREENS });

export const routes = [{ method: "POST", path: "/api/actions/save-preference", handler }];
