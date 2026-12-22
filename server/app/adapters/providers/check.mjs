/*
     renidly  GET <APP_RENIDLY_BASE>/people/search?title=<a title nobody has>&limit=1, header X-renidly-apikey. By the code's own cost note
              (adapters/renidly/client.mjs:3: "one credit a successful call (Validation errors, empty results, and cache hits are free)")
              this costs nothing when nobody matches, and at most 1 credit.
     pdl      POST <APP_PDL_BASE>/person/search { query: a title nobody has, size: 1 }, header X-Api-Key. By the code's own cost note
              (docs/PRD.md, 7 Dec evening: "People Data Labs bills 1 credit for each person found"; people-search.mjs answers a 404 as
              "nobody found") this costs nothing when nobody matches, and at most 1 credit.
     unipile  GET <APP_UNIPILE_DSN>/api/v1/accounts?limit=1 (the adapter's address), else <APP_UNIPILE_BASE, else the route file's
              default https://api.unipile.com/v2>/accounts?limit=1 (routes/v3/unipile.mjs listAccounts), header X-API-KEY: a list read; Unipile
              bills per connected account, not per call (docs/PRD.md, 7 Dec evening), so no cost by the code's notes.
   The answer is { ok: true, note? } or { ok: false, reason } in plain words. The key is in the header only: never in a reason or a log line. */

import { faultOf } from "../../db/database.mjs";
import { baseUrl } from "../../../../connectors/messaging/unipile/lib/config.mjs";
import { switchedOn } from "../../../../connectors/people-search/renidly/lib/client.mjs";
import {
  BASE_VAR as UNIPILE_BASE_VAR,
  DEFAULT_BASE as UNIPILE_DEFAULT_BASE
} from "../../../../connectors/messaging/unipile/lib/routes/unipile.mjs";

export const RENIDLY_BASE = "https://renidly.com/api/data/v1";
export const PDL_BASE = "https://api.peopledatalabs.com/v5";
export const PDL_BASE_VAR = "APP_PDL_BASE";
/** A title nobody has: the search finds no one, so it costs nothing. */
export const NOBODY = "app key test zq7x nobody";
/** docs/CONSTANTS.md: the longest wait for the provider's answer to a key test. */
export const CHECK_TIMEOUT_MS = 15_000;
const LOG = "[app:provider-keys]";
/** @type {{ [provider: string]: string | undefined }} */
const NAMES = { renidly: "renidly", pdl: "People Data Labs", unipile: "Unipile" };

const set = (
  /** @type {{ [name: string]: string | undefined }} */ env,
  /** @type {string} */ name,
  /** @type {string} */ fallback
) => (typeof env[name] === "string" && env[name].trim() ? env[name].trim() : fallback).replace(/\/+$/, "");

/** The one request of a provider's test: { url, init } (no network). Every address comes from the server's settings.
    @returns {{ url: URL, init: RequestInit }} */
export function requestOf(/** @type {string} */ provider, /** @type {string} */ key, { env = process.env } = {}) {
  if (provider === "renidly") {
    const url = new URL(set(env, "APP_RENIDLY_BASE", RENIDLY_BASE) + "/people/search");
    url.searchParams.set("title", NOBODY);
    url.searchParams.set("limit", "1");
    return { url, init: { method: "GET", headers: { "X-renidly-apikey": key, accept: "application/json" } } };
  }
  if (provider === "pdl") {
    const url = new URL(set(env, PDL_BASE_VAR, PDL_BASE) + "/person/search");
    return {
      url,
      init: {
        method: "POST",
        headers: { "X-Api-Key": key, "content-type": "application/json" },
        body: JSON.stringify({ query: { bool: { must: [{ term: { job_title: NOBODY } }] } }, size: 1 })
      }
    };
  }
  if (provider === "unipile") {
    const dsn = typeof env.APP_UNIPILE_DSN === "string" ? env.APP_UNIPILE_DSN.trim() : "";
    const url = new URL(
      dsn ? baseUrl(dsn) + "/api/v1/accounts" : set(env, UNIPILE_BASE_VAR, UNIPILE_DEFAULT_BASE) + "/accounts"
    );
    url.searchParams.set("limit", "1");
    return { url, init: { method: "GET", headers: { "X-API-KEY": key, accept: "application/json" } } };
  }
  throw new Error(`no key test for ${provider}`);
}

/** One call; never throws. */
export const SWITCH_OFF =
  "paid calls are off on this server (the paid switch APP_PDL_LIVE is off), so the key was not tested and not kept";
export const SWITCH_OFF_STORED =
  "paid calls are off on this server (the paid switch APP_PDL_LIVE is off), so the key was not tested";
/** @returns {Promise<{ ok: true, note?: string, off?: undefined, reason?: undefined } | { ok: false, reason: string, off?: boolean, note?: undefined }>} */
export async function checkKey(
  /** @type {string} */ provider,
  /** @type {string} */ key,
  /** @type {{ env?: { [name: string]: string | undefined }, requestId?: string, stored?: boolean | "setting" }} */ {
    env = process.env,
    requestId = "-",
    stored = false
  } = {}
) {
  const name = NAMES[provider] || provider;
  if ((provider === "renidly" || provider === "pdl") && !switchedOn())
    return { ok: false, off: true, reason: `${name}: ${stored ? SWITCH_OFF_STORED : SWITCH_OFF}` };
  let req;
  try {
    req = requestOf(provider, key, { env });
  } catch {
    return { ok: false, reason: `the address of ${name} on this server is not a web address` };
  }
  const notKept = (/** @type {string} */ s) =>
    stored === "setting"
      ? `${s}: the key of the server's setting did not work`
      : stored
        ? `${s}: the key did not work and stays stored`
        : `${s}: the key was not kept`;
  const unjudged = (/** @type {string} */ s) =>
    stored === "setting"
      ? `${s}: ${name} could not be reached as it should, and the key of the server's setting was not judged`
      : notKept(s);
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), CHECK_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(req.url, { ...req.init, redirect: "error", signal: ctrl.signal });
    await res.text();
  } catch (err) {
    if (!ctrl.signal.aborted && /redirect/i.test(String(faultOf(faultOf(err).cause).message ?? ""))) {
      console.error(`${LOG} req=${requestId} test of ${provider}: answered a redirect, not followed`);
      return {
        ok: false,
        reason: notKept(`${name} did not accept the key: it answered with a redirect, which is not followed`)
      };
    }
    const why = ctrl.signal.aborted
      ? `no answer within ${CHECK_TIMEOUT_MS / 1000} seconds`
      : "the address could not be reached";
    console.error(
      `${LOG} req=${requestId} test of ${provider}: ${why} (${faultOf(faultOf(err).cause).code ?? "network"})`
    );
    return { ok: false, reason: `${unjudged(`${name} could not be reached (${why})`)}; try again` };
  } finally {
    clearTimeout(timer);
  }
  console.log(`${LOG} req=${requestId} test of ${provider}: answered ${res.status}`);
  const s = res.status;
  if (s === 401 || s === 403)
    return {
      ok: false,
      reason: notKept(`${name} refused this key (${s}), check that it is copied whole and still active`)
    };
  if (s === 402) return { ok: true, note: `${name} accepted the key but says the account has no credits left` };
  if ((s >= 200 && s < 300) || (provider === "pdl" && s === 404)) return { ok: true };
  if (s === 429) return { ok: false, reason: `${unjudged(`${name} is busy (429)`)}; try again in a minute` };
  return { ok: false, reason: unjudged(`${name} answered ${s}, so the key could not be confirmed`) };
}
