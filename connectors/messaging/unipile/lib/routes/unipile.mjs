/* Connect LinkedIn through Unipile (API v2), for the Connections screen (view o01-connections).

   GET  /api/v3/unipile/accounts                -> { accounts: [ { id, provider, name, status, since } ] }
        the accounts connected in Unipile. No message content, no contact list.
        provider: the v2 provider upper-cased ("linkedin" -> "LINKEDIN", what the screen reads);
        status: running -> "connected", disconnected -> "stopped", errored / degraded / partial -> "out of date";
        since: created_at (ISO) or null.
   POST /api/v3/unipile/connect  { provider: "LINKEDIN" } -> { url, expiresAt }
        a Unipile hosted sign-in link. The person opens it by their own click: the password goes to LinkedIn
        on Unipile's page, never through Moonshine.

   Vendor, Unipile v2 (public schema https://api.unipile.com/v2/docs/json, saved by the lane):
     GET  <base>/accounts/?limit=100&offset=N   operationId listAccounts  -> 200 { object: "Accounts", data: [Account], has_more }
          Account: { id, name, provider, status (running|errored|disconnected|degraded|partial), created_at, ...
   Settings, read at CALL time, never at boot:
     APP_UNIPILE_BASE      the address, default https://api.unipile.com/v2
     APP_UNIPILE_KEY_FILE  the file that holds the key (default ~/.app-secrets/unipile.key); else APP_UNIPILE_KEY
     APP_UNIPILE_REDIRECT  where Unipile sends the person back, default <this request's origin>/app/ui/index.html?view=o01-connections
   A missing key: 503 `unavailable` naming the setting, and no request leaves.
   The key goes only in the header: never in an answer, an error text or a log line; the sign-in link is never logged.
   A vendor 401 or 5xx: 503 `unavailable`; another vendor refusal: 422 `refused`. Both carry the status and the vendor's reason, scrubbed.
   Who may call: a signed-in person (as outlook.mjs), else 401.
   This file has no send route of any kind: no message, invitation, InMail or mail. */

import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { maybe, raw, str } from "../../../../_lib/outside.mjs";
import { faultWords } from "../client.mjs";
import { resolveCaller } from "../../../../../server/app/identity/caller.mjs";
import { providerKey } from "../../../../../server/app/adapters/providers/store.mjs";

export const BASE_VAR = "APP_UNIPILE_BASE";
export const DEFAULT_BASE = "https://api.unipile.com/v2";
export const KEY_FILE_VAR = "APP_UNIPILE_KEY_FILE";
export const KEY_VAR = "APP_UNIPILE_KEY";
export const REDIRECT_VAR = "APP_UNIPILE_REDIRECT";
export const DEFAULT_KEY_FILE = "~/.app-secrets/unipile.key";
export const KEY_HEADER = "X-API-KEY";
/** @type {Readonly<Record<string, string | undefined>>} */
export const PROVIDERS = Object.freeze({ LINKEDIN: "linkedin" });
export const LINK_MINUTES = 30;
const PAGE = 100,
  MAX_PAGES = 20,
  TIMEOUT_MS = 20000;
const LOG = "[app:v3-unipile]";
/** What these routes read of a request.
    @typedef {{ db?: unknown, requestId?: string, url?: URL, req: { headers: Record<string, string | string[] | undefined> },
      readJson: () => Promise<unknown>, fail: (code: string, message: string, field?: string | null) => never }} Ctx */
/** @type {Readonly<Record<string, string | undefined>>} */
const STATUS = Object.freeze({
  running: "connected",
  disconnected: "stopped",
  errored: "out of date",
  degraded: "out of date",
  partial: "out of date"
});

/** @param {Ctx} ctx */
async function person(ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" || !c.userId) ctx.fail("unauthenticated", "sign in to connect your LinkedIn");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return { id: String(c.userId) };
}

/** @param {string} p */
const filePath = p => (p.startsWith("~/") ? path.join(homedir(), p.slice(2)) : p);

/** The base address and the key, read at call time. 503 names the missing key; nothing is fetched before.
    @param {Ctx} ctx @param {Record<string, string | undefined>} [env] */
export async function settings(ctx, env = process.env) {
  const rawBase = typeof env[BASE_VAR] === "string" && env[BASE_VAR].trim() ? env[BASE_VAR].trim() : DEFAULT_BASE;
  const base = rawBase.replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(base))
    ctx.fail(
      "unavailable",
      `LinkedIn through Unipile is not set up on this server: the setting ${BASE_VAR} is not an http(s) address`
    );
  const named =
    typeof env[KEY_FILE_VAR] === "string" && env[KEY_FILE_VAR].trim() ? env[KEY_FILE_VAR].trim() : DEFAULT_KEY_FILE;
  const today = async () => {
    let k = "";
    try {
      k = (await readFile(filePath(named), "utf8")).trim();
    } catch {
      k = "";
    }
    if (!k && typeof env[KEY_VAR] === "string") k = env[KEY_VAR].trim();
    return k;
  };
  /* provider-keys V2: with the server's own settings, a key typed on the Connections page wins; else the file, else the setting, as before */
  /** @type {Awaited<ReturnType<typeof providerKey>>} */
  const typed =
    env === process.env ? await providerKey("unipile", today, ctx.db) : { key: await today(), from: "setting" };
  if (typed.error) ctx.fail("unavailable", `LinkedIn through Unipile cannot use its key: ${typed.error}`);
  const key = typed.key;
  if (!key)
    ctx.fail(
      "unavailable",
      `LinkedIn through Unipile has no key on this server: the file named by ${KEY_FILE_VAR} is missing or empty and ${KEY_VAR} is not set`
    );
  return { base, key };
}

const LINK_RE = /https?:\/\/[^\s"']*unipile\.com\/[^\s"']*/gi;
/** @param {string[]} secrets */
function scrubber(secrets) {
  const live = secrets.filter(s => typeof s === "string" && s.length >= 4);
  return (/** @type {unknown} */ text) => {
    let out = String(text ?? "");
    for (const s of live) out = out.split(s).join("[hidden]");
    return out.replace(LINK_RE, "[unipile address]");
  };
}
const Refusal = z.object({ error: maybe(z.object({ message: raw })) }).catch({});
/** @param {Record<string, unknown> | null} body @param {string} text */
function reason(body, text) {
  if (body && typeof body === "object") {
    const parts = [body.type, body.title, body.detail, body.message, Refusal.parse(body).error?.message].filter(
      p => typeof p === "string" && p.trim()
    );
    if (parts.length) return parts.join(": ");
  }
  return (
    String(text ?? "")
      .trim()
      .slice(0, 300) || null
  );
}

/** One request to Unipile v2. Returns the parsed JSON object, or fails the request with a scrubbed reason.
    @param {Ctx} ctx @param {{ base: string, key: string }} s @param {string} method @param {string} route
    @param {{ query?: Record<string, string | number | undefined>, json?: unknown, label: string }} opts
    @returns {Promise<Record<string, unknown>>} */
async function v2(ctx, s, method, route, { query, json, label }) {
  const scrub = scrubber([s.key]);
  const url = new URL(s.base + route);
  for (const [k, v] of Object.entries(query ?? {}))
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  /** @type {Record<string, string>} */
  const headers = { [KEY_HEADER]: s.key, accept: "application/json" };
  if (json !== undefined) headers["content-type"] = "application/json";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res, text;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: json === undefined ? undefined : JSON.stringify(json),
      redirect: "error",
      /* provider-keys F1 */ signal: ctrl.signal
    });
    text = await res.text();
  } catch (err) {
    const why = ctrl.signal.aborted ? `no answer within ${TIMEOUT_MS} ms` : scrub(faultWords(err));
    console.error(`${LOG} req=${ctx.requestId} ${label}: Unipile unreachable: ${why}`);
    return ctx.fail("unavailable", `Unipile could not be reached for ${label}: ${why}`);
  } finally {
    clearTimeout(timer);
  }
  /** @type {Record<string, unknown> | null} */
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const why = scrub(reason(body, text) ?? `status ${res.status} with an empty body`);
    console.error(`${LOG} req=${ctx.requestId} ${label}: Unipile answered ${res.status}: ${why}`);
    ctx.fail(
      res.status === 401 || res.status >= 500 ? "unavailable" : "refused",
      `Unipile refused ${label} (${res.status}): ${why}`
    );
  }
  if (!body || typeof body !== "object")
    ctx.fail("internal", `Unipile answered ${label} with a body that is not a JSON object`);
  return body;
}

/** @param {unknown} v */
const iso = v => {
  const ms = Date.parse(String(v ?? ""));
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};

const AccountV2 = z.object({ id: str, provider: str, name: str, status: str, created_at: raw }).catch({});
/** One v2 Account -> what the screen shows. Nothing else of the account leaves this function. @param {unknown} v */
export function mapAccount(v) {
  const a = AccountV2.parse(v);
  const st = a.status?.toLowerCase() ?? "";
  return {
    id: a.id ?? null,
    provider: a.provider?.toUpperCase() ?? null,
    name: a.name ?? null,
    status: STATUS[st] ?? "unknown",
    since: iso(a.created_at)
  };
}

/* A host that is not localhost or 127.0.0.1
   is answered https, with no setting; localhost and 127.0.0.1 keep the request's scheme; APP_UNIPILE_REDIRECT still wins. */
const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;
/** @param {Ctx} ctx @param {Record<string, string | undefined>} [env] */
function redirectOf(ctx, env = process.env) {
  const set = typeof env[REDIRECT_VAR] === "string" ? env[REDIRECT_VAR].trim() : "";
  if (set) return set;
  const h = ctx.req?.headers ?? {};
  const host =
    String(h["x-forwarded-host"] ?? h.host ?? "")
      .split(",")[0]
      .trim() || "localhost:5173";
  const proto = !LOCAL_HOST.test(host)
    ? "https"
    : String(h["x-forwarded-proto"] ?? "")
        .split(",")[0]
        .trim() || (ctx.url?.protocol ? ctx.url.protocol.replace(":", "") : "http");
  return `${proto}://${host}/app/ui/index.html?view=o01-connections`;
}

export const routes = [
  {
    method: "GET",
    path: "/api/v3/unipile/accounts",
    handler: async (/** @type {Ctx} */ ctx) => {
      await person(ctx);
      const s = await settings(ctx);
      const out = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const body = await v2(ctx, s, "GET", "/accounts/", {
          query: { limit: PAGE, offset: page * PAGE },
          label: "the account list"
        });
        if (!Array.isArray(body.data)) ctx.fail("internal", "Unipile answered the account list without data");
        out.push(...body.data.map(mapAccount).filter(a => a.id));
        if (body.has_more !== true || body.data.length === 0) break;
      }
      return { accounts: out };
    }
  },
  {
    method: "POST",
    path: "/api/v3/unipile/connect",
    handler: async (/** @type {Ctx} */ ctx) => {
      await person(ctx);
      const b = z
        .object({ provider: raw })
        .catch({})
        .parse(await ctx.readJson());
      const provider = PROVIDERS[String(b.provider ?? "")];
      if (!provider) ctx.fail("invalid", `provider must be one of ${Object.keys(PROVIDERS).join(", ")}`, "provider");
      const s = await settings(ctx);
      const expiresAt = new Date(Date.now() + LINK_MINUTES * 60000).toISOString();
      const body = await v2(ctx, s, "POST", "/auth/link", {
        json: { providers: [provider], expires_on: expiresAt, redirect_uri: redirectOf(ctx) },
        label: "the LinkedIn sign-in link"
      });
      if (typeof body.link !== "string" || !/^https:\/\//.test(body.link))
        ctx.fail("internal", "Unipile answered the LinkedIn sign-in link without a link");
      return { url: body.link, expiresAt };
    }
  }
];
