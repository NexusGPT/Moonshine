/* The only file that holds the Nexus key. It calls one route of the Nexus public API
   (`<NEXUS_BASE_URL>/api/public/v1<path>`, header `api-key`, the starter's way in
   src/lib/nexusClient.mjs) and returns the parsed body. A refusal throws a
   NexusAdapterError carrying the reason Nexus gave; the log line carries the real body.
   The key never enters an error, a log line or a returned value. `label` names the
   call in messages instead of the path, so no id reaches a message a browser may see. */

import { faultWords, isRecord } from "../outside.ts";
import { BASE_URL_VAR, KEY_VAR, requireEnv, knownKeys } from "./config.ts";
import { NexusAdapterError, nexusReason } from "./errors.ts";

const LOG = "[app:nexus]";

export type Env = Record<string, string | undefined>;
export type CallOptions = { method?: string; body?: unknown; timeoutMs?: number; label?: string; quiet?: boolean };

/** Replace every copy of every key this server holds (first and firm) in a text, in case Nexus ever echoes one back. */
const scrubAll = (text: unknown, keys: string[]) =>
  keys.filter(Boolean).reduce((t, k) => t.split(k).join("[key]"), String(text));

export async function callNexus(path: string, opts: CallOptions = {}, env: Env = process.env) {
  const key = requireEnv(KEY_VAR, env);
  const base = requireEnv(BASE_URL_VAR, env);
  return callNexusWith({ key, base, env }, path, opts);
}

/**
 * One call with a given key and base address (callNexus: the first key; firm-client.mjs: the firm's key).
 * Every key the server holds is scrubbed from each log line and error text.
 * quiet: true writes NO log line at all (the firm's tool calls carry people: their caller logs the action and an
 * outcome class only).
 * @returns the parsed body, never null
 */
export async function callNexusWith(
  { key, base: rawBase, env = process.env, tag = "" }: { key: string; base: string; env?: Env; tag?: string },
  path: string,
  { method = "POST", body, timeoutMs = 20000, label = "call", quiet = false }: CallOptions = {}
): Promise<unknown> {
  const keys = [key, ...knownKeys(env)];
  const scrub = (text: unknown) => scrubAll(text, keys);
  const base = String(rawBase).replace(/\/+$/, "");
  const log = (line: string) => quiet || console.error(line);
  label = tag ? `${label} (${tag})` : label;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  let text;
  try {
    res = await fetch(`${base}/api/public/v1${path}`, {
      method,
      signal: ctrl.signal,
      redirect: "error", // a redirect would carry the key to another address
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

  let parsed: unknown = null;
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

/** The payload of a Nexus envelope: `data` when present, else the body itself. */
export const unwrap = (body: unknown) => (body && typeof body === "object" && "data" in body ? body.data : body);
