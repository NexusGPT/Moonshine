/* Boot wiring of the real CRM adapter on the firm's Nexus (called once from server/server.mjs).
     CRM_MODE "real":  wireCrmExecute(fn) with fn(action, input) = executeFirmTool on the firm's CRM tool,
                          tool id from CRM_TOOL_ID, credential id from CRM_CREDENTIAL_ID (read at boot).
                          A missing id: the server still boots; fn throws `unavailable` naming the missing variable and
                          makes no request; one boot line names the variable (never a value).
     CRM_MODE "sample" (or unset): nothing is wired, so no firm call can happen.
   The firm key and address are read at call time by firm-client.mjs. */

import { crmMode, wireCrmExecute } from "../select.mjs";
import { executeFirmTool } from "./tool-tool.mjs";
import { NexusAdapterError } from "../../../../_lib/nexus-client/errors.mjs";
import { CRM_TOOL_VAR, CRM_CREDENTIAL_VAR } from "../../../../_lib/nexus-client/config.mjs";

/** @param {string} [v] */
const filled = v => typeof v === "string" && v.trim() !== "";

/** The execute function for the real adapter, from the settings: { execute, missing }. */
/** @param {{ [name: string]: string | undefined }} [env] @param {typeof executeFirmTool} [run] */
export function crmExecuteFromEnv(env = process.env, run = executeFirmTool) {
  const missing = [CRM_TOOL_VAR, CRM_CREDENTIAL_VAR].filter(v => !filled(env[v]));
  if (missing.length) {
    const message = `The firm's CRM tool is not set up: the environment variable ${missing.join(" and ")} is not set`;
    return {
      missing,
      execute: async () => {
        throw new NexusAdapterError("unavailable", message);
      }
    };
  }
  const toolId = env[CRM_TOOL_VAR]?.trim();
  const credentialId = env[CRM_CREDENTIAL_VAR]?.trim();
  return {
    missing,
    execute: (/** @type {string} */ action, /** @type {object} */ input) =>
      run({ toolId, action, input, credentialId }, {}, env)
  };
}

/** Called once at boot. Returns { mode, wired, missing } for the boot line; never throws. */
/** @param {{ env?: { [name: string]: string | undefined }, wire?: typeof wireCrmExecute, run?: typeof executeFirmTool }} [options] */
export function wireCrmAtBoot({ env = process.env, wire = wireCrmExecute, run = executeFirmTool } = {}) {
  try {
    const mode = crmMode(env);
    if (mode !== "real") return { mode, wired: false, missing: [] };
    const { execute, missing } = crmExecuteFromEnv(env, run);
    wire(execute);
    if (missing.length)
      console.error(`[crm] CRM_MODE is "real" but ${missing.join(" and ")} is not set: CRM answers unavailable`);
    else console.log("[crm] the real CRM adapter is wired to the firm's Nexus tool");
    return { mode, wired: true, missing };
  } catch (e) {
    console.error(`[crm] the CRM wiring failed at boot: ${e instanceof Error ? e.name : "error"}`);
    return { mode: "unknown", wired: false, missing: [] };
  }
}
