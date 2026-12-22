/* GET /api/screens/signin: Sign in (J17.1). It answers every caller with 200: signed out, no access,
   first sign-in or member. One SQL statement for a person of the group; none for the two others. */

/** @import { Ctx } from "../../router.mjs" */
import { signinReadSchema } from "../../../../src/contracts/screens/api-settings.mjs";
import { resolveCaller } from "../../identity/index.mjs";
import { readSignin, signedOut, noAccess } from "../../usecases/settings/index.mjs";
import { envelope } from "./_screen.mjs";

async function handler(/** @type {Ctx} */ ctx) {
  const caller = await resolveCaller(ctx);
  const payload = !caller.userId
    ? signedOut()
    : !caller.inGroup
      ? noAccess(caller.email)
      : await readSignin(ctx.db, caller);
  return envelope("signin", payload, signinReadSchema);
}

export const routes = [{ method: "GET", path: "/api/screens/signin", handler }];
