/* The only file that holds the Unipile key and DSN. It calls one route
   (`https://<DSN>/api/v1/...`, header X-API-KEY) and returns the parsed body.
   Every request to a send route (SEND_ROUTES) adds one to the outbound send counter,
   just before the request leaves; nothing else changes the counter.
   The key, the DSN and any hosted sign-in link are scrubbed from every log line and
   every error message. `label` names the call in messages instead of the path. */

import { DSN_VAR, KEY_HEADER, KEY_VAR, LOG, SEND_ROUTES, TIMEOUT_MS } from "./constants.mjs";
import { baseUrl, requireEnv } from "./config.mjs";
import { UnipileAdapterError, vendorReason } from "./errors.mjs";
import { providerKey } from "../../../../server/app/adapters/providers/store.mjs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import nodePath from "node:path";

/** The server's setting of the Unipile key (provider-keys V2): APP_UNIPILE_API_KEY (this adapter's), else the file named by
    APP_UNIPILE_KEY_FILE (default ~/.app-secrets/unipile.key), else APP_UNIPILE_KEY (routes/v3/unipile.mjs's); "" when none. Never logged. */
export async function unipileSettingKey(env = process.env) {
  if (typeof env[KEY_VAR] === "string" && env[KEY_VAR].trim()) return env[KEY_VAR].trim();
  const named =
    typeof env.APP_UNIPILE_KEY_FILE === "string" && env.APP_UNIPILE_KEY_FILE.trim()
      ? env.APP_UNIPILE_KEY_FILE.trim()
      : "~/.app-secrets/unipile.key";
  let key = "";
  try {
    key = (await readFile(named.startsWith("~/") ? nodePath.join(homedir(), named.slice(2)) : named, "utf8")).trim();
  } catch {
    key = "";
  }
  return key || (typeof env.APP_UNIPILE_KEY === "string" ? env.APP_UNIPILE_KEY.trim() : "");
}
/** The server's setting of the Unipile address (APP_UNIPILE_DSN), or "". Not a secret, but never logged with a password. */
export const unipileSettingDsn = (env = process.env) => (typeof env[DSN_VAR] === "string" ? env[DSN_VAR].trim() : "");

let outboundSends = 0;

/** Requests that reached a send route in this process. The journey run asserts 0. */
export function outboundSendCount() {
  return outboundSends;
}

/** @param {string} method @param {string} path */
export function isSendRoute(method, path) {
  return SEND_ROUTES.some(r => r.method === method && r.re.test(path));
}

const LINK_RE = /https?:\/\/account\.unipile\.com\/\S+/gi;

/** @param {(string | undefined)[]} secrets */
function scrubber(secrets) {
  const live = secrets.filter(s => typeof s === "string" && s.length >= 4);
  return (/** @type {unknown} */ text) => {
    let out = String(text ?? "");
    for (const s of live) if (s) out = out.split(s).join("[hidden]");
    return out.replace(LINK_RE, "[sign-in link]");
  };
}

/**
 * @param {string} path  route path starting with /api/v1
 * @param {{ method?: string, query?: Record<string, string|number|null|undefined>, json?: unknown, form?: Record<string, unknown>, label?: string }} [opts]
 * @param {Record<string, string | undefined>} [env]
 * @returns {Promise<Record<string, unknown>>} the parsed body: the caller reads it with its own schema (answers.mjs)
 */
export async function callUnipile(
  path,
  { method = "GET", query, json, form, label = "a call" } = {},
  env = process.env
) {
  /* provider-keys V2: with the server's own settings (env is process.env), a key typed on the Connections page wins */
  const typed = env === process.env ? await providerKey("unipile", async () => "") : null;
  if (typed && typed.error) throw new UnipileAdapterError("unavailable", `Unipile cannot use its key: ${typed.error}`);
  const dsn = requireEnv(DSN_VAR, env); /* provider-keys F1: the address is the server's setting only */
  const key = typed && typed.key ? typed.key : requireEnv(KEY_VAR, env);
  const base = baseUrl(dsn);
  const scrub = scrubber([key, dsn, base]);

  const url = new URL(`${base}${path}`);
  for (const [k, v] of Object.entries(query ?? {}))
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));

  /** @type {Record<string, string>} */
  const headers = { [KEY_HEADER]: key, accept: "application/json" };
  let body;
  if (json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    body = toFormData(form);
  }

  if (isSendRoute(method, path)) outboundSends += 1;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  let text;
  try {
    res = await fetch(url, { method, headers, body, redirect: "error", /* provider-keys F1 */ signal: ctrl.signal });
    text = await res.text();
  } catch (err) {
    const reason = ctrl.signal.aborted ? `no answer within ${TIMEOUT_MS} ms` : scrub(faultWords(err));
    console.error(`${LOG} ${label}: Unipile unreachable: ${reason}`);
    throw new UnipileAdapterError("unavailable", `Unipile is unreachable for ${label}: ${reason}`);
  } finally {
    clearTimeout(timer);
  }

  /** @type {Record<string, unknown> | null} */
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const reason = scrub(vendorReason(parsed ?? text) ?? `status ${res.status} with an empty body`);
    console.error(`${LOG} ${label}: Unipile answered ${res.status}: ${scrub(text).slice(0, 2000)}`);
    const code = res.status >= 500 || res.status === 401 ? "unavailable" : "refused";
    throw new UnipileAdapterError(code, `Unipile refused ${label} (${res.status}): ${reason}`, {
      vendorStatus: res.status,
      vendorType: typeof parsed?.type === "string" ? parsed.type : null
    });
  }
  if (parsed === null || typeof parsed !== "object") {
    console.error(
      `${LOG} ${label}: Unipile answered ${res.status} with a body that is not a JSON object: ${scrub(text).slice(0, 500)}`
    );
    throw new UnipileAdapterError("internal", `Unipile answered ${label} with a body that is not a JSON object`, {
      vendorStatus: res.status
    });
  }
  return parsed;
}

/** Why a request got no answer: the cause fetch names, else the error itself. @param {unknown} err */
export const faultWords = err =>
  err instanceof Error ? (err.cause instanceof Error ? err.cause.message : err.message) : err;

/** multipart/form-data as the send routes document it; a nested object becomes `key[sub]` fields
    (the docs' `linkedin[api]`, `linkedin[inmail]`), an array repeats its key.
    @param {Record<string, unknown>} form */
function toFormData(form) {
  const fd = new FormData();
  /** @param {string} k @param {unknown} v */
  const put = (k, v) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) for (const item of v) put(k, item);
    else if (typeof v === "object") for (const [sk, sv] of Object.entries(v)) put(`${k}[${sk}]`, sv);
    else fd.append(k, String(v));
  };
  for (const [k, v] of Object.entries(form)) put(k, v);
  return fd;
}
