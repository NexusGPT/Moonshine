/* The one way this runner and its set-up reach the Nexus task API. Every setting is read from the environment at call
   time (the app boots without any of them):
     NEXUS_BASE_URL     the address of the task API
     NEXUS_API_KEY      the key, sent as "authorization: Bearer <key>"; a key typed in Connections wins (keyFor)
     NEXUS_TASK_<STEP>  the id of the task of one step (taskVar), printed by `npm run setup:nexus-ai`
   callTasks() answers the parsed body or throws ConnectorError with a word of server/connectors/errors.mjs. A message
   names a variable or a status, never a key, a value of the environment or the body the service sent. */

import { ConnectorError } from "../../../server/connectors/errors.mjs";

export const KEY_VAR = "NEXUS_API_KEY";
export const BASE_VAR = "NEXUS_BASE_URL";

/** The variable holding the task id of a step: NEXUS_TASK_ and the step name upper case, dashes to underscores. */
export const taskVar = (step) => "NEXUS_TASK_" + String(step).toUpperCase().replace(/-/g, "_");

/** A setting of the environment, trimmed; "" when it is not set. */
export const settingOf = (env, name) => (typeof env?.[name] === "string" ? env[name].trim() : "");

/** The code of a status the service answered. */
export function codeOfStatus(status) {
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  if (status >= 500) return "unavailable";
  return "refused";
}

/** One call: method, path under the base address, an optional JSON body. -> { status, body } of a 2xx answer. */
export async function callTasks({ base, key }, method, p, body, { timeoutMs = 120000, what = "the call" } = {}) {
  let res;
  try {
    res = await fetch(base.replace(/\/+$/, "") + p, {
      method,
      headers: { authorization: `Bearer ${key}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ConnectorError("unavailable", `the task API did not answer ${what}`);
  }
  const text = await res.text().catch(() => "");
  if (!res.ok) throw Object.assign(new ConnectorError(codeOfStatus(res.status), `the task API answered ${what} with status ${res.status}`), { status: res.status });
  try {
    return { status: res.status, body: text ? JSON.parse(text) : {} };
  } catch {
    throw new ConnectorError("refused", `the task API answered ${what} with a body that is not JSON`);
  }
}
