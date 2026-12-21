/* One call to the provider, as the seed's client.mjs `once()` makes it (lib/client.mjs:95-129), on its own: no core file, no log.
   GET <base><route>?<query>, the key in the header X-renidly-apikey only. A redirect is refused: the request is made with
   redirect "manual" and any 3xx answer throws, so the key is never sent to the address a redirect names.
   renidlyGet({ base, key, route, query, fetch }) -> the parsed answer ({ success, data, pagination, ... }) or throws ConnectorError:
     refused       401, 403 (the key), 402 or a message naming credits, 400 (the provider's own short reason), a redirect
     not-found     404
     rate-limited  429
     unavailable   no answer within TIMEOUT_MS, a network failure, 5xx, a 200 that is not JSON or says success false
   No error text holds the key, the body or a person. */

import { ConnectorError } from "../../../../../server/connectors/errors.mjs";

export const TIMEOUT_MS = 25000;
const CREDITS = /credit/i;
const short = t =>
  String(t)
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 160);

/** The provider's own short message: the first text of `errors`, else `message` (lib/client.mjs shortMessage). */
export function shortMessage(parsed) {
  const e = parsed && parsed.errors;
  if (e && typeof e === "object") {
    const t = Object.values(e).find(x => typeof x === "string" && x.trim());
    if (t) return t.trim();
  }
  if (typeof e === "string" && e.trim()) return e.trim();
  return typeof parsed?.message === "string" && parsed.message.trim() ? parsed.message.trim() : "no reason given";
}

export async function renidlyGet({
  base,
  key,
  route,
  query = {},
  fetch: f = globalThis.fetch,
  timeoutMs = TIMEOUT_MS
}) {
  if (!key) throw new ConnectorError("not-connected");
  const scrub = t => short(String(t).split(key).join("[key]"));
  let url;
  try {
    url = new URL(String(base).replace(/\/+$/, "") + route);
  } catch {
    throw new ConnectorError("unavailable", "the address of the people search on this server is not a web address");
  }
  for (const [k, v] of Object.entries(query))
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res, text;
  try {
    res = await f(url, {
      method: "GET",
      redirect: "manual",
      signal: ctrl.signal,
      headers: { "X-renidly-apikey": key, accept: "application/json" }
    });
    if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
      throw new ConnectorError(
        "refused",
        "the people search answered with a redirect: the key is never sent to another address"
      );
    }
    text = await res.text();
  } catch (err) {
    if (err instanceof ConnectorError) throw err;
    throw new ConnectorError(
      "unavailable",
      ctrl.signal.aborted
        ? `the people search did not answer within ${timeoutMs / 1000} seconds`
        : `the people search could not be reached: ${scrub(err?.cause?.code ?? err?.message ?? err)}`
    );
  } finally {
    clearTimeout(timer);
  }
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (res.ok && parsed && parsed.success !== false) return parsed;
  const msg = scrub(shortMessage(parsed));
  if (res.status === 402 || CREDITS.test(msg))
    throw new ConnectorError("refused", "the people search has no credits left");
  if (res.status === 401 || res.status === 403)
    throw new ConnectorError("refused", "the people search refused the key");
  if (res.status === 404) throw new ConnectorError("not-found");
  if (res.status === 429) throw new ConnectorError("rate-limited");
  if (res.status === 400) throw new ConnectorError("refused", `the people search refused this search: ${msg}`);
  throw new ConnectorError(
    "unavailable",
    res.ok ? "the people search answered a failure" : `the people search answered ${res.status}`
  );
}
