/* GET /api/screens/signin: Sign in (J17.1). It answers every caller with 200: signed out, no access,
   first sign-in or member. One SQL statement for a person of the group; none for the two others. */

import type { Ctx } from "../../router.ts";
import { signinReadSchema } from "../../../../src/contracts/screens/api-settings.ts";
import { resolveCaller } from "../../identity/index.ts";
import { readSignin, signedOut, noAccess } from "../../usecases/settings/index.ts";
import { envelope } from "./_screen.ts";

async function handler(ctx: Ctx) {
  const caller = await resolveCaller(ctx);
  const payload = !caller.userId
    ? signedOut()
    : !caller.inGroup
      ? noAccess(caller.email)
      : await readSignin(ctx.db, caller);
  return envelope("signin", payload, signinReadSchema);
}

export const routes = [{ method: "GET", path: "/api/screens/signin", handler }];
