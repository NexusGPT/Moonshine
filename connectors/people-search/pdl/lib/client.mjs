/* The two calls of the People Data Labs service and their refusals in the contract's error words.

   transportOf({ base, key }) -> async ({ method, path, query, body }) -> { status, json }   one live call:
     POST <base>/person/search (body JSON) or GET <base>/person/enrich?<query>, the key in the X-Api-Key header only,
     no redirect followed, no answer within TIMEOUT_MS: unavailable. The key is never in a message.
   baseOf(value) -> the base address, or throws invalid: only the vendor's address over https, or 127.0.0.1 / localhost
     (the stand-in of the tests); any other address is refused before a call.
   refusalOf(status, json) -> the ConnectorError of a vendor refusal (401, 403: refused; 402 or a credit word: refused,
     no credits left; 429: rate-limited; 5xx: unavailable; any other: refused). Its message names the status and the
     vendor's error type only (the vendor's message may echo a person's e-mail or name; the seed's log rule). */

import { isRecord } from "../../../_lib/outside.mjs";
import { ConnectorError, codeOf } from "../../../../server/connectors/errors.mjs";

/** One call. @typedef {{ method: string, path: string, query?: Record<string, string>, body?: import("../../../../server/connectors/contracts/_shapes.mjs").JsonObject }} Ask */
/** Its answer; json: an outside body, read by the caller. @typedef {{ status: number, json: unknown }} Answer */

export const VENDOR_BASE = "https://api.peopledatalabs.com/v5";
export const BASE_VAR = "APP_PDL_BASE";
export const TIMEOUT_MS = 25000;

/** @param {string | undefined} value */
export function baseOf(value) {
  const raw = (typeof value === "string" && value.trim() ? value.trim() : VENDOR_BASE).replace(/\/+$/, "");
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new ConnectorError("invalid", `${BASE_VAR} is not a web address`);
  }
  const local =
    (u.protocol === "http:" || u.protocol === "https:") && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  if (!local && !(u.protocol === "https:" && u.hostname === new URL(VENDOR_BASE).hostname)) {
    throw new ConnectorError("invalid", `${BASE_VAR} must be the vendor's address or an address on 127.0.0.1`);
  }
  return raw;
}

/** @param {number} status @param {unknown} json */
export function refusalOf(status, json) {
  const error = isRecord(json) && isRecord(json.error) ? json.error : {};
  const type = typeof error.type === "string" ? error.type : "no error type";
  const words = `the people search answered ${status} (${type})`;
  if (status === 402 || /credit|maximum|quota/i.test(type))
    return new ConnectorError("refused", `${words}: no credits left`);
  if (status === 401 || status === 403) return new ConnectorError("refused", `${words}: the key was refused`);
  if (status === 429) return new ConnectorError("rate-limited", words);
  if (status >= 500) return new ConnectorError("unavailable", words);
  return new ConnectorError("refused", words);
}

/** @param {{ base: string, key: string }} server @returns {(ask: Ask) => Promise<Answer>} */
export function transportOf({ base, key }) {
  return async ({ method, path, query, body }) => {
    const url = new URL(base + path);
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
    const ctrl = new AbortController(),
      timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method,
        redirect: "error",
        signal: ctrl.signal,
        headers: {
          "X-Api-Key": key,
          accept: "application/json",
          ...(body ? { "content-type": "application/json" } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      return { status: res.status, json };
    } catch (e) {
      const why = ctrl.signal.aborted
        ? `no answer within ${TIMEOUT_MS / 1000} seconds`
        : `the address could not be reached (${codeOf(e instanceof Error ? e.cause : null) ?? "network"})`;
      throw new ConnectorError("unavailable", `the people search: ${why}`);
    } finally {
      clearTimeout(timer);
    }
  };
}
