/* The one way this runner and its set-up reach the Nexus task API. It follows the rules of the shared Nexus client
   (connectors/_lib/nexus-client/client.mjs): the address is <NEXUS_BASE_URL>/api/public/v1<path>, the key goes in the
   header "api-key", a body with success: false is a refusal, and the payload of an answer is its `data` when present.
   Every setting is read from the environment at call time (the app boots without any of them):
     NEXUS_BASE_URL     the address of the service (the part before /api)
     NEXUS_API_KEY      the key; a key typed in Connections wins (keyFor)
     NEXUS_TASK_<STEP>  the id of the task of one step (taskVar), printed by `pnpm run setup:nexus-ai`
   callTasks() answers the parsed body or throws ConnectorError with a word of server/connectors/errors.mjs. A message
   names a variable or a status, never a key or a value of the environment; a refusal adds the service's own message
   (serviceMessage), with the key and every long token masked. */

import { ConnectorError } from "../../../server/connectors/errors.mjs";

/** @import { Env, Json } from "../../../server/connectors/contracts/_shapes.mjs" */

export const KEY_VAR = "NEXUS_API_KEY";
export const BASE_VAR = "NEXUS_BASE_URL";
export const API_PATH = "/api/public/v1";

/** The providers the service takes for a model (modelProvider). */
export const PROVIDERS = Object.freeze(["OPEN_AI", "ANTHROPIC", "GOOGLE_AI", "KIMI", "JEV"]);

/** The variable holding the task id of a step: NEXUS_TASK_ and the step name upper case, dashes to underscores. */
export const taskVar = (/** @type {string} */ step) => "NEXUS_TASK_" + String(step).toUpperCase().replace(/-/g, "_");

/** A setting of the environment, trimmed; "" when it is not set. */
export const settingOf = (/** @type {Env | undefined} */ env, /** @type {string} */ name) =>
  typeof env?.[name] === "string" ? env[name].trim() : "";

/** The full address of a path of the service's public API. */
export const urlOf = (/** @type {string} */ base, /** @type {string} */ p) =>
  String(base).replace(/\/+$/, "") + API_PATH + p;

/** The payload of an answer: `data` when present, else the body itself. */
export const unwrap = (/** @type {Json} */ body) =>
  body && typeof body === "object" && "data" in body ? body.data : body;

/** The code of a status the service answered. */
export function codeOfStatus(/** @type {number} */ status) {
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  if (status >= 500) return "unavailable";
  return "refused";
}

/** A text with the key and every long token (20 or more letters, digits, dashes or underscores, with a digit and a
    letter) replaced by [masked]. */
export function masked(/** @type {string} */ text, key = "") {
  const t = key ? String(text).split(key).join("[masked]") : String(text);
  return t.replace(/[A-Za-z0-9_-]{20,}/g, w => (/\d/.test(w) && /[A-Za-z]/.test(w) ? "[masked]" : w));
}

/** The service's own message in an answer's body: error.message (or message) of a JSON body, else the first 300
    characters of the body; masked; "" when there is none. */
export function serviceMessage(/** @type {string} */ text, /** @type {string} */ key) {
  let said = "";
  try {
    const b = JSON.parse(text);
    said =
      [b?.error?.message, b?.message, typeof b?.error === "string" ? b.error : ""].find(
        v => typeof v === "string" && v.trim()
      ) ?? "";
  } catch {
    said = String(text ?? "").slice(0, 300);
  }
  return masked(said.slice(0, 300).replace(/\s+/g, " ").trim(), key);
}

const withMessage = (/** @type {string} */ sentence, /** @type {string} */ text, /** @type {string} */ key) => {
  const said = serviceMessage(text, key);
  return said ? `${sentence}: ${said}` : sentence;
};

/** One call: method, path under <base>/api/public/v1, an optional JSON body. -> { status, body } of a 2xx answer. */
export async function callTasks(
  /** @type {{ base: string, key: string }} */ { base, key },
  /** @type {string} */ method,
  /** @type {string} */ p,
  /** @type {unknown} */ body,
  { timeoutMs = 120000, what = "the call" } = {}
) {
  let res;
  try {
    res = await fetch(urlOf(base, p), {
      method,
      headers: { "api-key": key, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch {
    throw new ConnectorError("unavailable", `the task API did not answer ${what}`);
  }
  const text = await res.text().catch(() => "");
  if (!res.ok)
    throw Object.assign(
      new ConnectorError(
        codeOfStatus(res.status),
        withMessage(`the task API answered ${what} with status ${res.status}`, text, key)
      ),
      { status: res.status }
    );
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new ConnectorError("refused", `the task API answered ${what} with a body that is not JSON`);
  }
  if (parsed?.success === false)
    throw Object.assign(new ConnectorError("refused", withMessage(`the task API refused ${what}`, text, key)), {
      status: res.status
    });
  return { status: res.status, body: parsed };
}

/** The status a caught error carries (callTasks sets it on its errors), or undefined. @param {unknown} e */
export const statusOf = e => (typeof e === "object" && e !== null && "status" in e ? e.status : undefined);
