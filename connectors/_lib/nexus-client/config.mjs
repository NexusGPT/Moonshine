/* Every setting of the Nexus adapter comes from the environment, read at CALL time:
   the service boots without any of them, and a call whose setting is missing throws
   `unavailable` naming the variable. No id of a task, an agent, a deployment, a tool
   or a credential is written in this code. The key and the base address keep the
   starter's names (server/env.mjs). */

import { readFileSync } from "node:fs";
import { NexusAdapterError } from "./errors.mjs";

export const KEY_VAR = "NEXUS_API_KEY";
export const BASE_URL_VAR = "NEXUS_BASE_URL";

/** AI task name → the variable holding its id. A name may carry the prefix `app-`.
    @type {Readonly<Record<string, string>>} */
export const TASK_ENV = Object.freeze({
  "read-need": "APP_TASK_READ_NEED_ID",
  "judge-profile": "APP_TASK_JUDGE_PROFILE_ID",
  "write-message": "APP_TASK_WRITE_MESSAGE_ID",
  "translate-message": "APP_TASK_TRANSLATE_MESSAGE_ID"
});

/** Tool name → the variables holding its tool id and its credential id.
    @type {Readonly<Record<string, Readonly<{ tool: string, credential: string }>>>} */
export const TOOL_ENV = Object.freeze({
  linkedin: Object.freeze({ tool: "APP_LINKEDIN_TOOL_ID", credential: "APP_LINKEDIN_CREDENTIAL_ID" })
});

/** Every variable the adapter reads, for the boot report and the handoff. */
export const ALL_VARS = Object.freeze([
  KEY_VAR,
  BASE_URL_VAR,
  ...Object.values(TASK_ENV),
  ...Object.values(TOOL_ENV).flatMap(t => [t.tool, t.credential])
]);

/** The value of `name`, or `unavailable` naming it. Never returns an empty string.
    @param {string} name @param {Record<string, string | undefined>} [env] */
export function requireEnv(name, env = process.env) {
  const value = env[name];
  if (typeof value !== "string" || value.trim() === "") {
    throw new NexusAdapterError("unavailable", `Nexus is not configured: the environment variable ${name} is not set`);
  }
  return value.trim();
}

/** Which variables are set, as booleans only (never a value), for a health route. @param {Record<string, string | undefined>} [env] */
export function configReport(env = process.env) {
  return Object.fromEntries(ALL_VARS.map(name => [name, typeof env[name] === "string" && env[name].trim() !== ""]));
}

/** @param {string} name */
export function taskEnvVar(name) {
  const key = String(name ?? "").replace(/^app-/, "");
  const variable = TASK_ENV[key];
  if (!variable)
    throw new NexusAdapterError(
      "invalid",
      `Unknown AI task "${name}"; known tasks: ${Object.keys(TASK_ENV).join(", ")}`
    );
  return variable;
}

/** @param {string} name */
export function toolEnvVars(name) {
  const vars = TOOL_ENV[String(name ?? "")];
  if (!vars)
    throw new NexusAdapterError("invalid", `Unknown tool "${name}"; known tools: ${Object.keys(TOOL_ENV).join(", ")}`);
  return vars;
}

/* Read at CALL time; the value is trimmed and never logged or returned in a message.
   Not in ALL_VARS: the boot report of the first key stays as it is. ---- */
export const FIRM_KEY_VAR = "CRM_RELAY_API_KEY";
export const FIRM_KEY_FILE_VAR = "CRM_RELAY_KEY_FILE";
export const FIRM_BASE_URL_VAR = "CRM_RELAY_BASE_URL";
export const FIRM_VARS = Object.freeze([FIRM_KEY_VAR, FIRM_KEY_FILE_VAR, FIRM_BASE_URL_VAR]);

/** @param {unknown} v @returns {v is string} */
const filled = v => typeof v === "string" && v.trim() !== "";

/** The firm's key: the variable, else the file it names. Neither: `unavailable` "not set up", naming the variables. @param {Record<string, string | undefined>} [env] */
export function firmKey(env = process.env) {
  const { [FIRM_KEY_VAR]: key, [FIRM_KEY_FILE_VAR]: file } = env;
  if (filled(key)) return key.trim();
  if (filled(file)) {
    let text;
    try {
      text = readFileSync(file.trim(), "utf8");
    } catch {
      throw new NexusAdapterError(
        "unavailable",
        `The firm's Nexus is not set up: the file named by ${FIRM_KEY_FILE_VAR} cannot be read`
      );
    }
    if (!filled(text))
      throw new NexusAdapterError(
        "unavailable",
        `The firm's Nexus is not set up: the file named by ${FIRM_KEY_FILE_VAR} is empty`
      );
    return text.trim();
  }
  throw new NexusAdapterError(
    "unavailable",
    `The firm's Nexus is not set up: set ${FIRM_KEY_VAR} or ${FIRM_KEY_FILE_VAR}`
  );
}

/** The firm's base address: its own variable, else the first one's. @param {Record<string, string | undefined>} [env] */
export function firmBaseUrl(env = process.env) {
  const base = env[FIRM_BASE_URL_VAR];
  return filled(base) ? base.trim() : requireEnv(BASE_URL_VAR, env);
}

/** Every key value this server holds (first and firm), for scrubbing; a key that cannot be read is skipped. @param {Record<string, string | undefined>} [env] */
export function knownKeys(env = process.env) {
  const keys = [];
  const first = env[KEY_VAR];
  if (filled(first)) keys.push(first.trim());
  try {
    keys.push(firmKey(env));
  } catch {
    /* not set up: nothing to scrub */
  }
  return keys;
}

/** Which firm variables are set, as booleans only (never a value). @param {Record<string, string | undefined>} [env] */
export function firmConfigReport(env = process.env) {
  return Object.fromEntries(FIRM_VARS.map(name => [name, filled(env[name])]));
}

/* ---- the firm's CRM tool (crm-wiring.mjs): ids read at boot, names only, never a value in a message. ---- */
export const CRM_TOOL_VAR = "CRM_TOOL_ID";
export const CRM_CREDENTIAL_VAR = "CRM_CREDENTIAL_ID";
