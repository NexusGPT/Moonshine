/* Settings come from the environment at CALL time: the service boots without them, and a
   call whose setting is missing throws `unavailable` naming the variable, before any request. */

import { ALL_VARS, LIVE_SWITCH_ON, LIVE_SWITCH_VAR } from "./constants.ts";
import { UnipileAdapterError } from "./errors.ts";

export function requireEnv(name: string, env: Record<string, string | undefined> = process.env) {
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

/** An address typed on Connections: a host and its port, with nothing after them. */
export function isAddress(dsn: string) {
  try {
    const u = new URL(baseUrl(dsn));
    return u.pathname === "/" && !u.search && !u.hash && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** The DSN as a base address: `apiXXX.unipile.com:XXX` (the docs' form) gets `https://`; a given scheme is kept. */
export function baseUrl(dsn: string) {
  const trimmed = dsn.replace(/\/+$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
