/* Is Unipile configured: booleans and variable names only, never a value. Read at call time. */

import { createHmac } from "node:crypto";
import { unpack } from "../../../../connectors/_lib/packed-key.ts";
import { loadSettings } from "../../../settings/load.ts";
import { masterSecret } from "../../adapters/providers/store.ts";
import type { Database } from "../../db/database.ts";
import { typedKeyState } from "./connector-keys.ts";
import { DSN_VAR, KEY_VAR, NOTIFY_SECRET_VAR, PUBLIC_URL_VAR, READ_VARS, SIGN_IN_VARS } from "./constants.ts";

const isSet = (env: NodeJS.Dict<string>, name: string) => typeof env[name] === "string" && env[name].trim() !== "";

/** The environment as the members' own accounts read it: the address and the key typed on Connections win, while the service
    is in use. When those cannot be opened on this server there is no address and no key, never the server's own. With no
    secret set to sign the callback address, one is drawn from the secret those are sealed with. */
export async function withTyped(db: Database, env: NodeJS.Dict<string> = process.env): Promise<NodeJS.Dict<string>> {
  if (loadSettings().connectors.messaging !== "unipile") return env;
  const { secret } = masterSecret(env);
  const typed = await typedKeyState(db, "messaging", "unipile", { env });
  if (typed.unreadable) return { ...env, [DSN_VAR]: undefined, [KEY_VAR]: undefined };
  if (!typed.key || !secret) return env;
  const parts = unpack(typed.key, 2);
  /* a key typed before its address was asked for too: it goes with the address of the server */
  if (!parts) return { ...env, [KEY_VAR]: typed.key };
  const signs = env[NOTIFY_SECRET_VAR]?.trim() || createHmac("sha256", secret).update(NOTIFY_SECRET_VAR).digest("hex");
  return { ...env, [DSN_VAR]: parts[0], [KEY_VAR]: parts[1], [NOTIFY_SECRET_VAR]: signs };
}

/** `{ ok, missing }` over the read variables (the screens). */
export function unipileStatus(env: NodeJS.Dict<string> = process.env, vars: readonly string[] = READ_VARS) {
  const missing = vars.filter(name => !isSet(env, name));
  return { ok: missing.length === 0, missing };
}

/** The first missing variable the sign-in needs, or null. */
export function firstMissingForSignIn(env: NodeJS.Dict<string> = process.env) {
  return SIGN_IN_VARS.find(name => !isSet(env, name)) ?? null;
}

/* a host the messaging service cannot call back: this machine or a private network, IPv4 or IPv6 (unique local fc00::/7,
   link-local fe80::/10, ::1 and ::), as the address's hostname writes it */
const LOCAL_HOST =
  /^(localhost|.+\.localhost|.+\.local|127(\.\d+){3}|0\.0\.0\.0|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|::1?|f[cd][0-9a-f]{2}:.*|fe[89ab][0-9a-f]:.*)$/i;

/** True when the sign-in's callback cannot reach this app: no public address is set and the request came to a local host. */
export function callbackUnreachable(origin: string, env: NodeJS.Dict<string> = process.env) {
  if (isSet(env, PUBLIC_URL_VAR)) return false;
  try {
    return LOCAL_HOST.test(new URL(origin).hostname.replace(/^\[|\]$/g, ""));
  } catch {
    return true;
  }
}
