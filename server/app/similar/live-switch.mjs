/* The paid switch and the firm relay's settings of the older similar search, kept only for server/app/logos/logo-find.mjs (it imports
   availability and neverLeft through routes/v3/similar.mjs). No similar route calls these: the similar search goes through the
   people-search connector of the settings (server/app/found/people-connector.mjs). This file goes when logo-find.mjs has its own. */

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
/* The names of the firm relay's settings, as the Nexus client's config.mjs names them (only the names: this file reads whether each is
   set, never calls the client). */
const BASE_URL_VAR = "NEXUS_BASE_URL",
  FIRM_BASE_URL_VAR = "CRM_RELAY_BASE_URL",
  FIRM_KEY_VAR = "CRM_RELAY_API_KEY",
  FIRM_KEY_FILE_VAR = "CRM_RELAY_KEY_FILE";

export const TOOL_VAR = "APP_LINKDAPI_TOOL_ID";
export const CREDENTIAL_VAR = "APP_LINKDAPI_CREDENTIAL_ID";
const LIVE_FILE_VAR = "APP_PDL_LIVE_FILE",
  LIVE_VAR = "APP_PDL_LIVE",
  LIVE_FILE_DEFAULT = "~/.app-secrets/pdl.live";
const setting = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const v = process.env[name];
  const p = typeof v === "string" && v.trim() ? v.trim() : fallback;
  return p && p.startsWith("~/") ? path.join(homedir(), p.slice(2)) : p;
};

/** Whether a call of the older tool may be made: { ok: true, toolId, credentialId } or { ok: false, reason } (names settings, never values). */
export function availability() {
  if (!existsSync(setting(LIVE_FILE_VAR, LIVE_FILE_DEFAULT)) && process.env[LIVE_VAR] !== "1") {
    return {
      ok: false,
      reason: `Live paid calls are switched off on this server (the switch file named by ${LIVE_FILE_VAR} does not exist and the setting ${LIVE_VAR} is not 1)`
    };
  }
  const toolId = setting(TOOL_VAR, ""),
    credentialId = setting(CREDENTIAL_VAR, "");
  if (!toolId)
    return {
      ok: false,
      reason: `The similar search has no LinkdAPI tool on this server: the setting ${TOOL_VAR} is not set`
    };
  if (!credentialId)
    return {
      ok: false,
      reason: `The similar search has no LinkdAPI sign-in on this server: the setting ${CREDENTIAL_VAR} is not set`
    };
  if (!setting(FIRM_BASE_URL_VAR, "") && !setting(BASE_URL_VAR, "")) {
    return {
      ok: false,
      reason: `The similar search cannot reach the firm's Nexus from this server: neither the setting ${FIRM_BASE_URL_VAR} nor ${BASE_URL_VAR} is set`
    };
  }
  if (!setting(FIRM_KEY_VAR, "") && !setting(FIRM_KEY_FILE_VAR, "")) {
    return {
      ok: false,
      reason: `The similar search has no key for the firm's Nexus on this server: neither the setting ${FIRM_KEY_VAR} nor ${FIRM_KEY_FILE_VAR} is set`
    };
  }
  return { ok: true, toolId, credentialId };
}

/** True when the firm tool's call never reached the tool (firm-tool.mjs: class not-set-up or unreachable): no credit is spent. */
/** @param {{ message?: unknown, toolStatus?: unknown, rateLimited?: unknown, nexusStatus?: unknown } | null | undefined} err */
export function neverLeft(err) {
  const m = String(err?.message ?? "");
  if (Number.isInteger(err?.toolStatus) || err?.rateLimited === true || err?.nexusStatus) return false;
  return (
    /^The firm's tool did not answer the action [A-Za-z0-9_.:-]+ \(unreachable\)$/.test(m) ||
    /^The firm's (tool|Nexus) is not set up\b/.test(m) ||
    /^Nexus is not configured: /.test(m)
  );
}
