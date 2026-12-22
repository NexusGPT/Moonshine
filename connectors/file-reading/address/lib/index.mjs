/* The service is a private Nexus app that turns one file into text; its contract is parser-service/docs/CONTRACT.md and
   parser-service/src/contracts/parse.mjs.

   Two settings, read from the environment at each call: APP_FILE_PARSER_URL (the service's address) and APP_FILE_PARSER_TOKEN (its
   token). One of them missing or blank (or an address that is not http/https): { ok: false, code: "not-set" } and no request leaves. `ocr` is "off" in this round whatever the caller passes: a scanned PDF answers needs-ocr and no file leaves to an outside OCR.
   A time limit of TIMEOUT_MS covers the whole call, the answer's body included.

   The answer: { ok: true, text, format, characters, ocr } (the service's markdown, format, characters and ocr), or { ok: false, code }:
   one of the service's 11 refusal codes (SERVICE_CODES), "not-set", "refused" (a 401 or 403: the Nexus edge refused the token; the service
   itself never answers these), "late" (no whole answer within TIMEOUT_MS), "unreachable" (no connection, or it broke), "malformed" (a 200
   that is not the service's result, or another refusal that is not the service's envelope; its status is in the log line).
   A log line holds the call's code and numbers (status, ms, bytes, characters): never the address, the token, the file name or its text. */

/** @import { Env, Json } from "../../../../server/connectors/contracts/_shapes.mjs" */
/** What parseFile answers. @typedef {{ ok: false, code: string } | { ok: true, text: string, format: string, characters: number, ocr: boolean }} ParseResult */

export const URL_VAR = "APP_FILE_PARSER_URL";
export const TOKEN_VAR = "APP_FILE_PARSER_TOKEN";
/** The whole call's time limit: the service's own inside cut (30,000 ms, its LIMITS.timeoutMs) plus 5,000 ms for the way there and back. */
export const TIMEOUT_MS = 35000;
export const OCR = "off";
/** The service's refusal codes (its ERRORS), each answered as it comes. */
export const SERVICE_CODES = Object.freeze([
  "empty",
  "bad-request",
  "not-found",
  "too-big",
  "unsupported",
  "needs-ocr",
  "unreadable",
  "busy",
  "internal",
  "ocr-failed",
  "timeout"
]);
/** The codes of this door itself. */
export const OWN_CODES = Object.freeze(["not-set", "refused", "late", "unreachable", "malformed"]);
/** The statuses of the edge's own refusal of the token. */
const EDGE_REFUSALS = Object.freeze([401, 403]);
const LOG = "[file-parser-client]";

/** A line of the log: the code and numbers. */
function parserLog(/** @type {string} */ code, /** @type {{ [name: string]: number }} */ counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(`${LOG} parse: ${/^[a-z-]{1,20}$/.test(code) ? code : "malformed"}${extra}`);
}

/** The two settings: { url, token } (the address without its ending slashes), or null when one is missing, blank or not http/https. */
export function parserSettings(/** @type {Env} */ env = process.env) {
  const raw = typeof env[URL_VAR] === "string" ? env[URL_VAR].trim() : "";
  const token = typeof env[TOKEN_VAR] === "string" ? env[TOKEN_VAR].trim() : "";
  if (!raw || !token) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  return { url: raw.replace(/\/+$/, ""), token };
}

/** True when both settings are there (no request). */
export const parserReady = (/** @type {Env} */ env = process.env) => parserSettings(env) !== null;

/** The `name` sent for a stored file name: "file.<extension>" (lower case), or null when the name has no extension. */
export function extensionName(/** @type {unknown} */ name) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(typeof name === "string" ? name : "");
  return m ? `file.${m[1].toLowerCase()}` : null;
}

/** The service's result checked against its ParseResult: { text, format, characters, ocr } or null. */
function resultOf(/** @type {Json} */ body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { markdown, format, characters, ocr } = body;
  if (
    typeof markdown !== "string" ||
    typeof format !== "string" ||
    !format ||
    typeof characters !== "number" ||
    !Number.isInteger(characters) ||
    characters < 0 ||
    typeof ocr !== "boolean"
  )
    return null;
  return { text: markdown, format, characters, ocr };
}

/**
 * Asks the service for the text of one file. `deps`: { env, fetch, timeoutMs } (the defaults: process.env, the global fetch, TIMEOUT_MS).
 * Never throws: every failure is { ok: false, code }.
 */
/** @param {{ bytes?: Buffer<ArrayBuffer>, name?: unknown, ocr?: unknown }} [file] @param {{ env?: Env, fetch?: typeof globalThis.fetch, timeoutMs?: number }} [deps] @returns {Promise<ParseResult>} */
export async function parseFile({ bytes, name } = {}, deps = {}) {
  const { env = process.env, fetch: send = globalThis.fetch, timeoutMs = TIMEOUT_MS } = deps;
  const started = performance.now();
  const size = Buffer.isBuffer(bytes) ? bytes.length : 0;
  /** @returns {{ ok: false, code: string }} */
  const out = (/** @type {string} */ code, /** @type {{ [name: string]: number }} */ counts = {}) => {
    parserLog(code, { ...counts, ms: performance.now() - started, bytes: size });
    return { ok: false, code };
  };
  const settings = parserSettings(env);
  if (!settings) return out("not-set");
  if (!Buffer.isBuffer(bytes) || !size)
    return out("empty"); /* the service's own code for no bytes, answered without a call */
  const query = new URLSearchParams();
  const sent = extensionName(name);
  if (sent) query.set("name", sent);
  query.set("ocr", OCR);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let status, text;
  try {
    const res = await send(`${settings.url}/v1/parse?${query}`, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "X-Vibe-App-Token": settings.token, "content-type": "application/octet-stream" },
      body: bytes
    });
    status = res.status;
    text = await res.text();
  } catch {
    return out(ctrl.signal.aborted ? "late" : "unreachable");
  } finally {
    clearTimeout(timer);
  }
  if (EDGE_REFUSALS.includes(status)) return out("refused", { status });
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    return out("malformed", { status });
  }
  if (status === 200) {
    const r = resultOf(body);
    if (!r) return out("malformed", { status });
    parserLog("ok", { status, ms: performance.now() - started, bytes: size, characters: r.characters });
    return { ok: true, ...r };
  }
  const code =
    body && typeof body === "object" && body.error && typeof body.error === "object" ? body.error.code : null;
  if (typeof code === "string" && SERVICE_CODES.includes(code)) return out(code, { status });
  return out("malformed", { status });
}
