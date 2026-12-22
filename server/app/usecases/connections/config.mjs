/* Is Unipile configured: booleans and variable names only, never a value. Read at call time. */

import { PUBLIC_URL_VAR, READ_VARS, SIGN_IN_VARS } from "./constants.mjs";

const isSet = (/** @type {NodeJS.Dict<string>} */ env, /** @type {string} */ name) =>
  typeof env[name] === "string" && env[name].trim() !== "";

/** `{ ok, missing }` over the read variables (the screens). */
/** @param {NodeJS.Dict<string>} [env] @param {readonly string[]} [vars] */
export function unipileStatus(env = process.env, vars = READ_VARS) {
  const missing = vars.filter(name => !isSet(env, name));
  return { ok: missing.length === 0, missing };
}

/** The first missing variable the sign-in needs, or null. */
/** @param {NodeJS.Dict<string>} [env] */
export function firstMissingForSignIn(env = process.env) {
  return SIGN_IN_VARS.find(name => !isSet(env, name)) ?? null;
}

/* a host the messaging service cannot call back: this machine or a private network, IPv4 or IPv6 (unique local fc00::/7,
   link-local fe80::/10, ::1 and ::), as the address's hostname writes it */
const LOCAL_HOST =
  /^(localhost|.+\.localhost|.+\.local|127(\.\d+){3}|0\.0\.0\.0|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|::1?|f[cd][0-9a-f]{2}:.*|fe[89ab][0-9a-f]:.*)$/i;

/** True when the sign-in's callback cannot reach this app: no public address is set and the request came to a local host. */
export function callbackUnreachable(
  /** @type {string} */ origin,
  /** @type {NodeJS.Dict<string>} */ env = process.env
) {
  if (isSet(env, PUBLIC_URL_VAR)) return false;
  try {
    return LOCAL_HOST.test(new URL(origin).hostname.replace(/^\[|\]$/g, ""));
  } catch {
    return true;
  }
}
