/* Is Unipile configured: booleans and variable names only, never a value. Read at call time. */

import { READ_VARS, SIGN_IN_VARS } from "./constants.mjs";

const isSet = (env, name) => typeof env[name] === "string" && env[name].trim() !== "";

/** `{ ok, missing }` over the read variables (the screens). */
export function unipileStatus(env = process.env, vars = READ_VARS) {
  const missing = vars.filter((name) => !isSet(env, name));
  return { ok: missing.length === 0, missing };
}

/** The first missing variable the sign-in needs, or null. */
export function firstMissingForSignIn(env = process.env) {
  return SIGN_IN_VARS.find((name) => !isSet(env, name)) ?? null;
}
