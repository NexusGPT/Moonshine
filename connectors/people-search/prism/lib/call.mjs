/* One call to the people search Prism, on its own: no core file, no log.
   <method> <base><route>, the key in the header Authorization (Bearer) only, a JSON body when one is given, and the
   Idempotency-Key header when one is given (every request that uses credits sends one). A redirect is refused: the request
   is made with redirect "manual" and any 3xx answer throws, so the key is never sent to the address a redirect names.
   prismCall({ base, key, method, route, body, idem, fetch, timeoutMs }) -> the parsed answer, or throws ConnectorError.

   Every error of the service is { error: { code, message } }: the code is read, never the message (CODES below). A code the
   page does not name is read by its HTTP status. After a 500 the same request is sent once more with the same
   Idempotency-Key (the service never charges twice for one key); a 402 is never sent again.
   No error text holds the key, the body or a person. */

import { ConnectorError } from "../../../../server/connectors/errors.mjs";

export const TIMEOUT_MS = 25000;

/** Retry-After in whole seconds, or null. */
export function retryAfter(res) {
  const v = res?.headers?.get?.("retry-after");
  const n = Number(v);
  return v != null && v !== "" && Number.isFinite(n) && n >= 0 ? Math.ceil(n) : null;
}
const waitWords = (s) => (s == null ? "wait a moment and try again" : `wait ${s} second${s === 1 ? "" : "s"} and try again`);

/** The service's error codes (its developer page, "Errors and retries") -> the contract's error word and a plain sentence. */
export const CODES = Object.freeze({
  invalid_json: ["refused", () => "the people search could not read this request"],
  invalid_request: ["refused", () => "the people search refused this search: a field of it is missing or invalid"],
  unauthorized: ["refused", () => "the people search refused the key: it is wrong or revoked"],
  insufficient_credits: ["refused", () => "the people search has no credits left for this: ask for fewer people, or add credits"],
  spending_limit_reached: ["refused", () => "this would pass the account's monthly credit limit at the people search"],
  monthly_cap_reached: ["refused", () => "the account's monthly spending cap at the people search is reached"],
  account_disabled: ["refused", () => "the account at the people search is switched off: contact the people search"],
  not_found: ["not-found", () => "no person or search with this id at the people search"],
  method_not_allowed: ["unavailable", () => "the people search does not take this request"],
  idempotency_key_reused: ["refused", () => "the people search refused a repeated request key"],
  rate_limited: ["rate-limited", (s) => `too many requests to the people search: ${waitWords(s)}`],
  search_running: ["rate-limited", (s) => `a search of this chain is still running at the people search: ${waitWords(s)} once it is done`],
  too_many_running: ["rate-limited", (s) => `too many searches are running on the account: ${waitWords(s)} once one is done`],
  internal_error: ["unavailable", () => "the people search failed on its side: try again later"],
});

function byStatus(status) {
  if (status === 401 || status === 403 || status === 402 || status === 400 || status === 409) return "refused";
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  return "unavailable";
}

export async function prismCall({ base, key, method = "GET", route, body, idem, fetch: f = globalThis.fetch, timeoutMs = TIMEOUT_MS }) {
  if (!key) throw new ConnectorError("not-connected");
  let url;
  try { url = new URL(String(base).replace(/\/+$/, "") + route); } catch { throw new ConnectorError("unavailable", "the address of the people search on this server is not a web address"); }
  const headers = { authorization: `Bearer ${key}`, accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (idem) headers["idempotency-key"] = idem;
  const once = async () => {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await f(url, { method, redirect: "manual", signal: ctrl.signal, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
      if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
        throw new ConnectorError("refused", "the people search answered with a redirect: the key is never sent to another address");
      }
      return { res, text: await res.text() };
    } catch (err) {
      if (err instanceof ConnectorError) throw err;
      throw new ConnectorError("unavailable", ctrl.signal.aborted ? `the people search did not answer within ${timeoutMs / 1000} seconds` : "the people search could not be reached");
    } finally { clearTimeout(timer); }
  };
  let { res, text } = await once();
  if (res.status === 500) ({ res, text } = await once());
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
  if (res.ok) {
    if (parsed && typeof parsed === "object") return parsed;
    throw new ConnectorError("unavailable", "the people search answered something that is not JSON");
  }
  const code = parsed && parsed.error && typeof parsed.error.code === "string" ? parsed.error.code : null;
  const known = code && Object.hasOwn(CODES, code) ? CODES[code] : null;
  if (known) throw new ConnectorError(known[0], known[1](retryAfter(res)));
  const word = byStatus(res.status);
  throw new ConnectorError(word, word === "rate-limited" ? `the people search asks to ${waitWords(retryAfter(res))}` : `the people search answered ${res.status}`);
}
