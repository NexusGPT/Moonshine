/* The key reading of the older search path, kept only for the Connections route (server/app/routes/v3/connections.mjs imports
   pdlSettingKey through people-search.mjs). No people-search route calls these: the routes go through the connector of the
   settings (people-connector.mjs). This file goes when the Connections route reads keys through server/connectors/keys.mjs. */

/** @import { Database } from "../db/database.mjs" */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { providerKey, registerSettingKey } from "../adapters/providers/store.mjs";

const LIVE_VAR = "APP_PDL_LIVE_FILE";
const KEY_VAR = "APP_PDL_KEY_FILE";
const setting = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const v = process.env[name];
  const p = typeof v === "string" && v.trim() ? v.trim() : fallback;
  return p.startsWith("~/") ? path.join(homedir(), p.slice(2)) : p;
};

/** The server's setting of the older search key: the file first, else APP_PDL_KEY; "" when neither. Never logged. */
export async function pdlSettingKey() {
  let key = "";
  try {
    key = (await readFile(setting(KEY_VAR, "~/.app-secrets/pdl.key"), "utf8")).trim();
  } catch {
    key = "";
  }
  return key || String(process.env.APP_PDL_KEY || "").trim();
}
registerSettingKey("pdl", pdlSettingKey);
/** { key } or { error } with a plain reason. The key never leaves this value. */
export async function vendorAccess(/** @type {Database} */ db) {
  const liveFile = setting(LIVE_VAR, "~/.app-secrets/pdl.live");
  if (!existsSync(liveFile) && process.env.APP_PDL_LIVE !== "1")
    return {
      error: `The older people search is switched off on this server (the switch file named by ${LIVE_VAR} does not exist and the setting APP_PDL_LIVE is not 1)`
    };
  const k = await providerKey("pdl", pdlSettingKey, db);
  if (k.error) return { error: `The older people search cannot use its key: ${k.error}` };
  if (!k.key)
    return {
      error: `The older people search has no key on this server: the file named by ${KEY_VAR} is missing or empty and the setting APP_PDL_KEY is not set`
    };
  return { key: k.key };
}
