/* Settings come from the environment at CALL time: the service boots without them, and a
   call whose setting is missing throws `unavailable` naming the variable, before any request. */

import { ALL_VARS, LIVE_SWITCH_ON, LIVE_SWITCH_VAR } from "./constants.mjs";
import { UnipileAdapterError } from "./errors.mjs";

/** @param {string} name @param {Record<string, string | undefined>} [env] */
export function requireEnv(name, env = process.env) {
  const value = env[name];
  if (typeof value !== "string" || value.trim() === "") {
    throw new UnipileAdapterError(
      "unavailable",
      `Unipile is not configured: the environment variable ${name} is not set`
    );
  }
  return value.trim();
}

/** Which variables are set, as booleans only (never a value). The live switch is true only for exactly "on". */
export function configReport(env = process.env) {
  return {
    ...Object.fromEntries(ALL_VARS.map(name => [name, typeof env[name] === "string" && env[name].trim() !== ""])),
    [LIVE_SWITCH_VAR]: env[LIVE_SWITCH_VAR] === LIVE_SWITCH_ON
  };
}

/** The DSN as a base address: `apiXXX.unipile.com:XXX` (the docs' form) gets `https://`; a given scheme is kept. @param {string} dsn */
export function baseUrl(dsn) {
  const trimmed = dsn.replace(/\/+$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
