/* The only file that holds the Nexus key. It calls one route of the Nexus public API
   (`<NEXUS_BASE_URL>/api/public/v1<path>`, header `api-key`, the starter's way in
   src/lib/nexusClient.mjs) and returns the parsed body. A refusal throws a
   NexusAdapterError carrying the reason Nexus gave; the log line carries the real body.
   The key never enters an error, a log line or a returned value. `label` names the
   call in messages instead of the path, so no id reaches a message a browser may see. */

import { faultWords, isRecord } from "../outside.mjs";
import { BASE_URL_VAR, KEY_VAR, requireEnv, knownKeys } from "./config.mjs";
import { NexusAdapterError, nexusReason } from "./errors.mjs";

const LOG = "[app:nexus]";

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {{ method?: string, body?: unknown, timeoutMs?: number, label?: string, quiet?: boolean }} CallOptions */

/** Replace every copy of every key this server holds (first and firm) in a text, in case Nexus ever echoes one back.
    @param {unknown} text @param {string[]} keys */
const scrubAll = (text, keys) => keys.filter(Boolean).reduce((t, k) => t.split(k).join("[key]"), String(text));

/** @param {string} path @param {CallOptions} [opts] @param {Env} [env] */
export async function callNexus(path, opts = {}, env = process.env) {
  const key = requireEnv(KEY_VAR, env);
  const base = requireEnv(BASE_URL_VAR, env);
  return callNexusWith({ key, base, env }, path, opts);
}

/** One call with a given key and base address (callNexus: the first key; firm-client.mjs: the firm's key).
    Every key the server holds is scrubbed from each log line and error text.
    quiet: true writes NO log line at all (the firm's tool calls carry people: their caller logs the action and an
    outcome class only).
    @param {{ key: string, base: string, env?: Env, tag?: string }} server @param {string} path @param {CallOptions} [opts]
    @returns {Promise<unknown>} the parsed body, never null */
export async function callNexusWith(
  { key, base: rawBase, env = process.env, tag = "" },
  path,
  { method = "POST", body, timeoutMs = 20000, label = "call", quiet = false } = {}
) {
  const keys = [key, ...knownKeys(env)];
  const scrub = (/** @type {unknown} */ text) => scrubAll(text, keys);
  const base = String(rawBase).replace(/\/+$/, "");
  const log = (/** @type {string} */ line) => quiet || console.error(line);
  label = tag ? `${label} (${tag})` : label;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  let text;
  try {
    res = await fetch(`${base}/api/public/v1${path}`, {
      method,
      signal: ctrl.signal,
      headers: { "api-key": key, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    text = await res.text();
  } catch (err) {
    const reason = ctrl.signal.aborted ? `no answer within ${timeoutMs} ms` : scrub(faultWords(err));
    log(`${LOG} ${label}: Nexus unreachable: ${reason}`);
    throw new NexusAdapterError("unavailable", `Nexus is unreachable for ${label}: ${reason}`);
  } finally {
    clearTimeout(timer);
  }

  /** @type {unknown} */
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok || (isRecord(parsed) && parsed.success === false)) {
    const reason = scrub(nexusReason(parsed ?? text) ?? `status ${res.status} with an empty body`);
    log(`${LOG} ${label}: Nexus answered ${res.status}: ${scrub(text ?? "").slice(0, 2000)}`);
    const code = res.status >= 500 ? "unavailable" : "refused";
    throw new NexusAdapterError(code, `Nexus refused ${label} (${res.status}): ${reason}`, {
      nexusStatus: res.status,
      nexusBody: parsed ?? text
    });
  }
  if (parsed === null) {
    log(
      `${LOG} ${label}: Nexus answered ${res.status} with a body that is not JSON: ${scrub(text ?? "").slice(0, 500)}`
    );
    throw new NexusAdapterError("internal", `Nexus answered ${label} with a body that is not JSON`, {
      nexusStatus: res.status,
      nexusBody: text
    });
  }
  return parsed;
}

/** The payload of a Nexus envelope: `data` when present, else the body itself. @param {unknown} body */
export const unwrap = body => (body && typeof body === "object" && "data" in body ? body.data : body);
