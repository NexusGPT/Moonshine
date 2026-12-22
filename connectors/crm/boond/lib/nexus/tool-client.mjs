/* Nothing uses it yet but its test; the real CRM part will.

   callFirmNexus(path, opts, env) works like callNexus (client.mjs): same route prefix, same `api-key` header, same
   errors, same scrubbing (every key the server holds is removed from each log line and error text). Only the key and
   the base address differ:
     key   CRM_RELAY_API_KEY, else the file named by CRM_RELAY_KEY_FILE (read at call time, trimmed)
     base  CRM_RELAY_BASE_URL, else NEXUS_BASE_URL
   With neither key variable set, the call throws `unavailable` "The firm's Nexus is not set up" and sends no request. */

import { callNexusWith } from "../../../../_lib/nexus-client/client.mjs";
import { firmKey, firmBaseUrl } from "../../../../_lib/nexus-client/config.mjs";

export {
  FIRM_KEY_VAR,
  FIRM_KEY_FILE_VAR,
  FIRM_BASE_URL_VAR,
  FIRM_VARS,
  firmConfigReport
} from "../../../../_lib/nexus-client/config.mjs";

export async function callFirmNexus(/** @type {string} */ path, opts = {}, env = process.env) {
  const key = firmKey(env);
  const base = firmBaseUrl(env);
  return callNexusWith({ key, base, env, tag: "firm" }, path, opts);
}
