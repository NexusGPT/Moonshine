/*
   GET <base>/people/search?<filters>&limit=50[&cursor=..]  header X-renidly-apikey; answer { success, statusCode, message, errors, data: [row],
       pagination { limit, has_more, next_cursor } }; one credit a successful call ("Validation errors, empty results, and cache hits are free").
   GET <base>/people/profile?handle=<handle> (or id=)       one credit; answer { success, ..., data: record }.
   Settings, read at CALL time:
     APP_PEOPLE_VENDOR   renidly | pdl (absent or empty: renidly); pdl only when the setting says so; any other value is refused (503) so a typo never spends on the wrong vendor.
     APP_RENIDLY_KEY_FILE (default ~/.app-secrets/renidly.key: the key alone, trimmed), else APP_RENIDLY_API_KEY. The key goes in the
       header only: never in a log, an answer or an error text.
     The paid switch is the one of the People Data Labs path: the file named by APP_PDL_LIVE_FILE (default ~/.app-secrets/pdl.live)
       exists, or APP_PDL_LIVE is "1".
     APP_RENIDLY_BASE    the address of the service (default RENIDLY_BASE); the tests point it at a fake renidly on a local port.
   Every vendor answer leaves one usage record through the caller's `record` ({ at, userId, vendor: "renidly", calls: 1, people, status, ms }).
   Failures are { kind, status, reason }: refused (a 400: the vendor's own short message, through logSafe), key (401 or 403), credits (402, or
   a message naming credits), failed (5xx, a network failure, a 200 with success false or no data list). A 429 waits retry-after (at most
   RETRY_WAIT_MAX_MS) and asks once more. A log line names the status only, never the body, a person or the key. */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { isRecord, records } from "../../../_lib/outside.mjs";
import { Answer, nextOf } from "./answers.mjs";
import { codeOf, messageOf } from "../../../../server/connectors/errors.mjs";
import { logSafe } from "../../../../server/app/routes/v3/people-search.mjs";
import { providerKey, registerSettingKey } from "../../../../server/app/adapters/providers/store.mjs";

export const VENDOR_VAR = "APP_PEOPLE_VENDOR";
export const RENIDLY_BASE = "https://renidly.com/api/data/v1";
export const RENIDLY_BASE_VAR = "APP_RENIDLY_BASE";
export const RENIDLY_KEY_FILE_VAR = "APP_RENIDLY_KEY_FILE";
export const RENIDLY_KEY_VAR = "APP_RENIDLY_API_KEY";
/** People a call: the vendor's own most ("limit must be at most 50", shapes.json). */
export const RENIDLY_PAGE = 50;
/** The longest wait on a 429 before the one retry (docs/CONSTANTS.md row 21). */
export const RETRY_WAIT_MAX_MS = 5000;
const TIMEOUT_MS = 25000;
const LOG = "[app:v3-renidly]";

/** Why a call gave nothing. retryAfter: of a busy answer, the header as it came.
    @typedef {{ ok: false, kind: string, status: number | null, reason: string, retryAfter?: string | null }} Refusal */
/** One page of a search. @typedef {{ ok: true, rows: unknown[], next: string | null, more: boolean }} Page */
/** What a caller gives a call: where its usage goes, who asks, and the hooks of a paid part and of the wait (tests).
    @typedef {{ record: (usage: import("../../../../server/app/routes/v3/people-search.mjs").UsageRecord) => unknown, userId?: string | null, requestId?: string, attempt?: () => Promise<unknown>,
      wait?: (retryAfter: string | null | undefined) => number }} CallOptions */
/** @typedef {Record<string, string | number | boolean | null | undefined>} Query */

/** @param {string} name @param {string} fallback */
const setting = (name, fallback) => {
  const v = process.env[name];
  const p = typeof v === "string" && v.trim() ? v.trim() : fallback;
  return p.startsWith("~/") ? path.join(homedir(), p.slice(2)) : p;
};
/** S1, S13: the vendor of the people search, read at call time: "renidly" (also when absent or empty), "pdl", or null for any other value. */
export function peopleVendor() {
  const v = String(process.env[VENDOR_VAR] ?? "")
    .trim()
    .toLowerCase();
  if (!v || v === "renidly") return "renidly";
  return v === "pdl" ? "pdl" : null;
}
export const UNKNOWN_VENDOR = `The people search has no vendor on this server: the setting ${VENDOR_VAR} must be pdl or renidly`;
/** S2: { key } or { error } in plain words (the same 503 as the People Data Labs path when the switch is off). */
/** The paid switch of the app, read at call time. */
export const switchedOn = () =>
  existsSync(setting("APP_PDL_LIVE_FILE", "~/.app-secrets/pdl.live")) || process.env.APP_PDL_LIVE === "1";
/** The server's setting of the key, trimmed: the file first, else the setting; "" when neither. Never logged. */
export async function renidlySettingKey() {
  let key = "";
  try {
    key = (await readFile(setting(RENIDLY_KEY_FILE_VAR, "~/.app-secrets/renidly.key"), "utf8")).trim();
  } catch {
    key = "";
  }
  return key || String(process.env[RENIDLY_KEY_VAR] || "").trim();
}
registerSettingKey("renidly", renidlySettingKey);
/** The key the server uses (provider-keys V2): the key typed on the Connections page, else the setting; "" when neither, or when a typed key
    does not open on this server (renidlyAccess says why). Never logged. @param {import("../../../../server/app/db/database.mjs").Database | null} [db] */
export async function renidlyKey(db) {
  const k = await providerKey("renidly", renidlySettingKey, db);
  return k.error ? "" : k.key;
}
/** @param {import("../../../../server/app/db/database.mjs").Database | null} [db] @returns {Promise<{ key: string, error?: undefined } | { key?: undefined, error: string }>} */
export async function renidlyAccess(db) {
  if (!switchedOn())
    return {
      error:
        "The people search is switched off on this server (the switch file named by APP_PDL_LIVE_FILE does not exist and the setting APP_PDL_LIVE is not 1)"
    };
  const k = await providerKey("renidly", renidlySettingKey, db);
  if (k.error) return { error: `The people search cannot use its key: ${k.error}` };
  const key = k.key;
  if (!key)
    return {
      error: `The people search has no key on this server: the file named by ${RENIDLY_KEY_FILE_VAR} is missing or empty and the setting ${RENIDLY_KEY_VAR} is not set`
    };
  return { key };
}
/** The wait before the one retry of a 429: retry-after in seconds or as a date, at most RETRY_WAIT_MAX_MS; absent or unreadable: the most. @param {unknown} h */
export function retryWaitMs(h, now = Date.now()) {
  const s = typeof h === "string" ? h.trim() : "";
  if (/^\d+(\.\d+)?$/.test(s)) return Math.min(Number(s) * 1000, RETRY_WAIT_MAX_MS);
  const d = s ? Date.parse(s) : NaN;
  return Number.isFinite(d) ? Math.min(Math.max(0, d - now), RETRY_WAIT_MAX_MS) : RETRY_WAIT_MAX_MS;
}
/** The vendor's own short message of a refusal: the first text of `errors`, else `message`.
    @param {import("./answers.mjs").AnswerRead | null} answer */
export function shortMessage(answer) {
  const e = answer?.errors;
  if (e && typeof e === "object") {
    const t = Object.values(e).find(x => typeof x === "string" && x.trim());
    if (t) return t.trim();
  }
  if (typeof e === "string" && e.trim()) return e.trim();
  return typeof answer?.message === "string" && answer.message.trim() ? answer.message.trim() : "no reason given";
}
const CREDITS = /credit/i;

/** Why a request got no answer: the code or the words of what caused it. @param {unknown} err */
const faultOf = err => {
  const cause = err instanceof Error ? err.cause : null;
  return codeOf(cause) ?? messageOf(cause instanceof Error ? cause : err);
};

/** One vendor answer: { ok: true, data, pagination } or { ok: false, kind, status, reason }. Never throws. */
/** The address of a route: "/people/..." under the database base; "/emails/..." and "/phones/..." under the base less its "/data/v1"
    (renidly's own layout: https://renidly.com/api/data/v1, /api/emails/v1, /api/phones/v1). @param {string} route */
export function addressOf(route) {
  const base = setting(RENIDLY_BASE_VAR, RENIDLY_BASE).replace(/\/+$/, "");
  return /^\/(emails|phones)\//.test(route) ? base.replace(/\/data\/v1$/, "") + route : base + route;
}
/** @param {string} key @param {string} route @param {Query} query @param {CallOptions} opts
    @returns {Promise<{ ok: true, data: unknown, pagination: import("./answers.mjs").AnswerRead["pagination"] | null, res: Response } | Refusal>} */
async function once(key, route, query, { record, userId, requestId, attempt }) {
  /* S26: a paid part's claim is refreshed immediately before EACH attempt (`attempt`, the person route's refresh);
     when it returns false the claim was taken over: no call is made. Nothing is written to the store between it and the fetch. */
  if (attempt && !(await attempt()))
    return { ok: false, kind: "lost", status: null, reason: "the claim of this part was taken over" };
  const url = new URL(addressOf(route));
  for (const [k, v] of Object.entries(query))
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  const scrub = (/** @type {unknown} */ t) => String(t).split(key).join("[key]");
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS),
    t0 = Date.now();
  let res, text;
  try {
    res = await fetch(url, {
      method: "GET",
      redirect: "error",
      /* provider-keys F1: a key never follows a redirect */ signal: ctrl.signal,
      headers: { "X-renidly-apikey": key, accept: "application/json" }
    });
    text = await res.text();
  } catch (err) {
    const why = ctrl.signal.aborted ? `no answer within ${TIMEOUT_MS / 1000} seconds` : scrub(faultOf(err));
    console.error(`${LOG} req=${requestId} vendor unreachable: ${logSafe(why)}`);
    return { ok: false, kind: "failed", status: null, reason: `could not be reached: ${logSafe(why)}` };
  } finally {
    clearTimeout(timer);
  }
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  const answer = parsed ? Answer.parse(parsed) : null;
  const rows =
    res.ok && answer && answer.success !== false
      ? Array.isArray(answer.data)
        ? answer.data.length
        : answer.data && typeof answer.data === "object"
          ? 1
          : 0
      : 0;
  /* S19: what the answer costs by the price list: a search that returned rows 1, a full record, an email or the phones their price; any
     refusal, 429, empty answer or failure 0 */
  const kind = KIND_OF(route),
    credits = rows > 0 ? PRICE_OF[kind] : 0;
  try {
    await record({
      at: new Date(t0).toISOString(),
      userId: userId ?? null,
      vendor: "renidly",
      kind,
      calls: 1,
      people: rows,
      credits,
      status: res.status,
      ms: Date.now() - t0
    });
  } catch (err) {
    console.error(`${LOG} req=${requestId} usage record not written: ${logSafe(scrub(messageOf(err)))}`);
  }
  if (res.ok && answer && answer.success !== false)
    return { ok: true, data: answer.data, pagination: answer.pagination || null, res };
  const msg = scrub(shortMessage(answer));
  console.error(`${LOG} req=${requestId} vendor answered ${res.status}${res.ok ? " with success false" : ""}`);
  if (res.status === 402 || CREDITS.test(msg))
    return { ok: false, kind: "credits", status: res.status, reason: "no credits left" };
  if (res.status === 401 || res.status === 403)
    return { ok: false, kind: "key", status: res.status, reason: "the key is refused" };
  if (res.status === 429)
    return {
      ok: false,
      kind: "busy",
      status: 429,
      reason: "too many requests",
      retryAfter: res.headers?.get?.("retry-after") ?? null
    };
  if (res.status === 400) return { ok: false, kind: "refused", status: 400, reason: logSafe(msg) };
  if (res.ok) return { ok: false, kind: "failed", status: res.status, reason: `answered a failure: ${logSafe(msg)}` };
  return { ok: false, kind: "failed", status: res.status, reason: `answered ${res.status}` };
}
/** One call with the one retry of a 429.
    @param {string} key @param {string} route @param {Query} query @param {CallOptions} opts */
async function call(key, route, query, opts) {
  let r = await once(key, route, query, opts);
  if (!r.ok && r.kind === "busy") {
    const wait = r.retryAfter;
    await new Promise(ok => setTimeout(ok, (opts.wait || retryWaitMs)(wait)));
    r = await once(key, route, query, opts);
    if (!r.ok && r.kind === "busy")
      r = { ok: false, kind: "failed", status: 429, reason: "is busy: too many requests, asked twice" };
  }
  return r;
}
/* (get full info or something)"): the contact finders, asked
   ONLY by POST people-search/person with contact: true. Prices of renidly's price list (docs/CONSTANTS.md row 22). */
export const CONTACT_PRICES = Object.freeze({ record: 1, email: 5, phone: 5 });
/** S19: a search call that returned rows costs 1 credit (docs/CONSTANTS.md row 21: the database search's price). */
export const SEARCH_PRICE = 1;
const PRICE_OF = { search: SEARCH_PRICE, ...CONTACT_PRICES };
/** @param {string} route @returns {keyof typeof PRICE_OF} */
const KIND_OF = route =>
  route.startsWith("/emails/")
    ? "email"
    : route.startsWith("/phones/")
      ? "phone"
      : route === "/people/profile"
        ? "record"
        : "search";
/** The email finder: { ok, found, email, confidence, catchAll } or a failure. A not-found answer (found false) gives email null.
    @param {string} key @param {string} url @param {CallOptions} opts */
export async function emailFind(key, url, opts) {
  const r = await call(key, "/emails/v1/find/linkedin", { url }, opts);
  if (!r.ok) return r;
  const d = isRecord(r.data) ? r.data : null;
  if (!d) return { ok: false, kind: "failed", status: r.res.status, reason: "answered without a result" };
  const email = d.found === true && typeof d.email === "string" && d.email.includes("@") ? d.email.trim() : null;
  return {
    ok: true,
    found: !!email,
    email,
    confidence: email && typeof d.confidence === "string" ? d.confidence : null,
    catchAll: email && typeof d.catch_all === "boolean" ? d.catch_all : null
  };
}
/** The phones of a phone answer, best first: not shared before shared, a mobile line before others, then the vendor's order. @param {unknown} list */
export function phonesOf(list) {
  const ps = records(list)
    .flatMap(({ phone, ...p }) => (typeof phone === "string" && phone.trim() ? [{ phone: phone.trim(), ...p }] : []))
    .map((/** @type {Record<string, unknown> & { phone: string }} */ p, i) => ({
      number: p.phone,
      type: typeof p.type === "string" ? p.type : null,
      lineType: typeof p.line_type === "string" ? p.line_type : null,
      country: typeof p.country === "string" ? p.country : null,
      shared: typeof p.is_shared === "boolean" ? p.is_shared : null,
      i
    }));
  const rank = (/** @type {{ shared: boolean | null, lineType: string | null }} */ p) =>
    (p.shared === true ? 2 : 0) + (/mobile/i.test(p.lineType || "") ? 0 : 1);
  return ps.sort((a, b) => rank(a) - rank(b) || a.i - b.i).map(({ i, ...p }) => p);
}
/** The phone finder: { ok, found, phones } or a failure. The answer's `person` (with picture addresses) is never read or kept.
    @param {string} key @param {string} url @param {CallOptions} opts */
export async function phoneFind(key, url, opts) {
  const r = await call(key, "/phones/v1/find", { url }, opts);
  if (!r.ok) return r;
  const d = isRecord(r.data) ? r.data : null;
  if (!d) return { ok: false, kind: "failed", status: r.res.status, reason: "answered without a result" };
  const phones = d.found === true ? phonesOf(d.phones) : [];
  return { ok: true, found: phones.length > 0, phones };
}

/** One page of the database search: { ok, rows, next, more } or a failure. A 200 without a data list is a failure, never an empty page.
    @param {string} key @param {Query} params @param {string | null} cursor @param {CallOptions} opts @returns {Promise<Page | Refusal>} */
export async function searchPage(key, params, cursor, opts) {
  const r = await call(key, "/people/search", { ...params, limit: RENIDLY_PAGE, ...(cursor ? { cursor } : {}) }, opts);
  if (!r.ok) return r;
  if (!Array.isArray(r.data))
    return { ok: false, kind: "failed", status: r.res.status, reason: "answered without a list of people" };
  return { ok: true, rows: r.data, ...nextOf(r.pagination, r.data.length) };
}
/** One person's full record by handle (or vendor id): { ok, record } or a failure.
    @param {string} key @param {{ handle?: string | null, id?: string | null }} who @param {CallOptions} opts */
export async function profile(key, { handle, id }, opts) {
  const r = await call(key, "/people/profile", handle ? { handle } : { id }, opts);
  if (!r.ok) return r;
  if (!isRecord(r.data))
    return { ok: false, kind: "failed", status: r.res.status, reason: "answered without a record" };
  return { ok: true, record: r.data };
}
