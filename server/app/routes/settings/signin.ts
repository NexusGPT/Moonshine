/* GET /api/screens/signin: Sign in (J17.1). It answers every caller with 200: signed out, no access,
   first sign-in or member. One SQL statement for a person of the group; none for the two others.
   The app's first read (routes/v3/boot.ts) takes its signin part from this handler. */

import type { Ctx } from "../../router.ts";
import { signinReadSchema } from "../../../../src/contracts/screens/api-settings.ts";
import { resolveCaller } from "../../identity/index.ts";
import { readSignin, signedOut, noAccess } from "../../usecases/settings/read-signin.ts";

async function handler(ctx: Ctx) {
  const caller = await resolveCaller(ctx);
  const payload = !caller.userId
    ? signedOut()
    : !caller.inGroup
      ? noAccess(caller.email)
      : await readSignin(ctx.db, caller);
  const body = { screen: "signin", at: new Date().toISOString(), data: payload };
  const checked = signinReadSchema.safeParse(body);
  if (!checked.success)
    throw new Error(
      `screen signin: payload outside its contract: ${checked.error.issues.map(i => `${i.path.join(".")} ${i.message}`).join("; ")}`
    );
  return body;
}

export const routes = [{ method: "GET", path: "/api/screens/signin", handler }];
