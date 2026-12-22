/* Helper of the settings screen reads (not a route file: the leading _ keeps the router off it).

   screenCaller(ctx): who calls a screen read, before its one statement.
   - a session person in the group: { identity: their Nexus identity, noAccess: false } (no statement);
   - any other caller: the identity part's requirePerson decides (one statement, as People):
     no person -> it answers 401 and this returns null; outside the group -> { identity: null, noAccess: true };
     a person with a member row (the probe-door person) -> { identity: that row's Nexus identity, noAccess: false };
   - the read runs its one statement with `identity` in it.
   envelope(screen, payload, schema): the screen read answer { screen, at, data }, checked against the lane's
   read schema so a payload that drifts from the contract fails here, not in the screen. */

/** @import { Ctx } from "../../router.mjs" */
import { resolveCaller, requirePerson, ACCESS_NO_ACCESS } from "../../identity/index.mjs";
import { productName } from "../../../settings/load.mjs";

export async function screenCaller(/** @type {Ctx} */ ctx) {
  const caller = await resolveCaller(ctx);
  if (caller.userId && caller.inGroup) return { identity: caller.userId, noAccess: false };
  const me = await requirePerson(ctx);
  if (!me) return null;
  if (me.access === ACCESS_NO_ACCESS) return { identity: null, noAccess: true };
  return { identity: me.member?.nexusIdentity ?? caller.userId, noAccess: false };
}

/** @param {string} screen @param {unknown} payload @param {import("zod").ZodType} schema */
export function envelope(screen, payload, schema) {
  const body = { screen, at: new Date().toISOString(), data: payload };
  const checked = schema.safeParse(body);
  if (!checked.success)
    throw new Error(
      `screen ${screen}: payload outside its contract: ${checked.error.issues.map(i => `${i.path.join(".")} ${i.message}`).join("; ")}`
    );
  return body;
}

export const NO_ACCESS_MESSAGE = `no access: you are not in the ${productName()} group`;
export const NO_ROW_MESSAGE = `finish your first sign-in: ${productName()} has no record of you yet`;
