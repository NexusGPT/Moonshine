/* Where Prism is and the server's setting of its key, shared by the people search and the messaging connectors "prism":
   one key serves both. The key: the file named by APP_PRISM_KEY_FILE (default ~/.app-secrets/prism.key, the key alone),
   else APP_PRISM_API_KEY, else MOONSHINE_KEY_PEOPLE_SEARCH_PRISM. Never logged. APP_PRISM_BASE: the service's address
   (default BASE); the tests point it at a stand-in on 127.0.0.1. */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export const KEY_VAR = "APP_PRISM_API_KEY";
export const KEY_FILE_VAR = "APP_PRISM_KEY_FILE";
export const BASE_VAR = "APP_PRISM_BASE";
export const BASE = "https://tryprism.com/api/v1";
const ENV_KEY_VAR = "MOONSHINE_KEY_PEOPLE_SEARCH_PRISM";

/** The server's setting of the key: the file named by APP_PRISM_KEY_FILE, else APP_PRISM_API_KEY; "" when neither. Never logged.
    @param {Record<string, string | undefined>} env */
export function settingKey(env) {
  const named = String(env[KEY_FILE_VAR] ?? "").trim() || "~/.app-secrets/prism.key";
  const file = named.startsWith("~/") ? path.join(homedir(), named.slice(2)) : named;
  let key = "";
  try {
    key = readFileSync(file, "utf8").trim();
  } catch {
    key = "";
  }
  return key || String(env[KEY_VAR] ?? "").trim() || String(env[ENV_KEY_VAR] ?? "").trim();
}
