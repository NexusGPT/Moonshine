/* The client of Intent-1 (ai-autocomplete.com, by magicx): which search fields a typed sentence names, and the words it
   suggests. Used by the connector (../index.ts); the core route POST /api/v3/autocomplete (server/app/routes/v3/autocomplete.ts)
   reaches it only through the connector. Cut from the older app's sentence route (docs/RENAME-MAP.md:44).

   The service:
     POST <base>/api/auth/token   header Authorization: Bearer <sk_v1_...>, body { product_id }
          -> { access_token, expires_at (Unix seconds), token_type }
     POST <base>/api/suggest      header Authorization: Bearer <at_v1_...> or <pk_v1_...>,
          body { data: { raw_query, identified_params? }, meta: { request_id, request_at, session_id, language? } }
          -> { data: { input: [ { type, text, value?, state, source } ], suggestions, is_ready } }
     The docs: "A secret key is not accepted here; exchange it for an access token at /api/auth/token first";
     "Refresh proactively at least 30 seconds before expires_at, and on a 401 force-refresh once and retry";
     identified_params: "Echoing them back keeps that reading stable across keystrokes".

   createClient({ env, fetch?, timeoutMs? }) -> {
     readSentence({ text, identified?, session?, language? }) -> { source: "intent-1", fields: [{ field, type, text, unsure }], identified, session }
     suggest({ field, text })                                 -> { suggestions: [up to ten words] }
     test(key?)                                               -> { state: "connected" } | { state: "failed", reason }
   }
   Errors: ConnectorError not-connected (no key, no product), invalid, refused (the key was refused), rate-limited (429),
   unavailable (no answer in time, any other failure). Every text is scrubbed of the key and the token.

   Settings, read from env at CALL time:
     APP_AUTOCOMPLETE_PUBLIC_KEY_FILE (no default: a public key is used only when this setting names a file): a public key
       (pk_v1_...), trimmed; else APP_AUTOCOMPLETE_PUBLIC_KEY. A public key is tied to its product: it goes straight to
       /api/suggest, with no product id and no token call. A value of another kind there is ignored. When a public key is
       set it is used, and the secret key goes nowhere.
     APP_AUTOCOMPLETE_KEY_FILE (default ~/.app-secrets/ai-autocomplete.key): the secret key, trimmed; else APP_AUTOCOMPLETE_KEY.
     APP_AUTOCOMPLETE_PRODUCT_ID: the id of the product (docs: "Visible in the URL of the product editor at /edit"); needed
       with the secret key only.
     APP_AUTOCOMPLETE_BASE: the service's address; only a stand-in on http://127.0.0.1:<port> is taken, any other value is not
       used (a key goes to the service or to this machine, never elsewhere).
     APP_AUTOCOMPLETE_RECORDED: a file of recorded, invented replies (../recorded/replies.json): the client answers from it,
       reads no key and calls nothing (the contract tests "on recorded replies").
   A key goes in one header only: never in an answer, a log or an error text, and never to the browser.
   TIMEOUT_MS is 4000: four live calls on 4 Dec took 1.6 to 1.9 s, so the first limit of 1800 ms cut about half of them. */

import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ConnectorError, messageOf } from "../../../../server/connectors/errors.ts";

import type { Env } from "../../../../server/connectors/contracts/_shapes.ts";
/** One piece the service read from the typed text; each part is checked as it is used. */
export type Segment = { type?: unknown; text?: unknown; value?: unknown; state?: unknown; source?: unknown };
/** What /api/suggest answers: only the parts read here. */
export type Answer = { data?: { input?: Segment[]; suggestions?: (string | Segment)[] } } | null | undefined;
/** The credentials of one call, or why there are none. */
export type Creds =
  | { kind: "recorded"; bearer: string; secrets: string[] }
  | { kind: "public"; bearer: string; secrets: string[] }
  | { kind: "secret"; key: string; product: string; secrets: string[] }
  | { reason: string };
/** The transport: fetch, or a stand-in. */
export type Send = (
  url: string,
  init: { method: string; signal: AbortSignal; headers: { [name: string]: string }; body: string }
) => Promise<{ status: number; text: () => Promise<string> }>;

/** The value of a field of a caught value, or undefined. */
const prop = (e: unknown, k: string): unknown => (typeof e === "object" && e !== null ? Reflect.get(e, k) : undefined);

export const SERVICE_BASE = "https://api.ai-autocomplete.com";
export const TOKEN_PATH = "/api/auth/token";
export const SUGGEST_PATH = "/api/suggest";
export const TIMEOUT_MS = 4000;
export const TEXT_MAX = 500;
const KEY_VAR = "APP_AUTOCOMPLETE_KEY_FILE";
const PUB_VAR = "APP_AUTOCOMPLETE_PUBLIC_KEY_FILE";
const LOG = "[typing-suggestions/ai-autocomplete]";
export const FIELDS = ["Location", "Job title", "Years of experience", "Industry", "Languages", "Skills"];
/* the field ids of the page (public/app/ui/screen.ts RID) -> the six fields */
const FIELD_IDS: { [id: string]: string } = {
  loc: "Location",
  titles: "Job title",
  years: "Years of experience",
  ind: "Industry",
  lang: "Languages",
  skills: "Skills"
};
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCALE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;
const STAND_IN = /^http:\/\/127\.0\.0\.1:\d{1,5}$/;

/** The service's address: its own, or a stand-in on 127.0.0.1 named by APP_AUTOCOMPLETE_BASE. */
export function baseOf(env: Env = {}) {
  const b = typeof env.APP_AUTOCOMPLETE_BASE === "string" ? env.APP_AUTOCOMPLETE_BASE.trim().replace(/\/+$/, "") : "";
  return STAND_IN.test(b) ? b : SERVICE_BASE;
}

/** What the page sends back from the previous answer: [{ type, value }], at most 40, each a plain type name and a short text. */
export function cleanIdentified(list: unknown) {
  const out: { type: string; value: string }[] = [];
  for (const x of Array.isArray(list) ? list : []) {
    const type = typeof x?.type === "string" ? x.type.trim() : "",
      value = typeof x?.value === "string" ? x.value.trim() : "";
    if (!/^[A-Za-z0-9_ -]{1,64}$/.test(type) || !value || value.length > 200 || /\{\{.*\}\}/.test(value)) continue;
    out.push({ type, value });
    if (out.length === 40) break;
  }
  return out;
}

/** The pieces the service inferred from the typed text, as it sent them: the list to send back with the next request. */
export function identifiedOf(answer: Answer) {
  const out: { type: string; value: string }[] = [];
  for (const s of Array.isArray(answer?.data?.input) ? answer.data.input : []) {
    const type = typeof s?.type === "string" ? s.type : "",
      text = typeof s?.text === "string" ? s.text.trim() : "";
    if (
      s?.source !== "identified" ||
      !type ||
      type === "intent" ||
      type === "placeholder" ||
      !text ||
      /\{\{.*\}\}/.test(text)
    )
      continue;
    out.push({ type, value: text });
  }
  return out;
}

/** The service's types are set per product in its editor: map a type name to one of the six fields, or null. */
export function fieldOf(type: unknown) {
  const t = String(type || "").toLowerCase();
  if (!t || t === "intent" || t === "placeholder") return null;
  if (/lang/.test(t)) return "Languages";
  if (/loc|city|country|place|region|area|where/.test(t)) return "Location";
  if (/seniority/.test(t))
    return null; /* a level (Senior, Director), not a count of years: the page maps it by its own type */
  if (/year|experience|tenure/.test(t)) return "Years of experience";
  if (/industr|sector|domain/.test(t)) return "Industry";
  if (/skill|tool|cert|tech|keyword|competenc/.test(t)) return "Skills";
  if (/title|role|job|position|function|occupation/.test(t)) return "Job title";
  return null;
}

/** The answer of /api/suggest -> [{ field, type, text, unsure }]: only segments read from the typed text, whose text is a part
    of the sentence. Never a value the sentence does not hold. field: one of the six when the type names one, else null; type:
    the service's own type, which the page maps to every field of the manual search (an unknown type shows as a keyword). */
export function mapAnswer(answer: Answer, sentence: string) {
  const lo = String(sentence || "").toLowerCase(),
    out: { field: string | null; type: string; text: string; unsure: boolean }[] = [];
  const segs = Array.isArray(answer?.data?.input) ? answer.data.input : [];
  for (const s of segs) {
    const field = fieldOf(s?.type);
    const text =
      typeof s?.value === "string" && s.value.trim()
        ? s.value.trim()
        : typeof s?.text === "string"
          ? s.text.trim()
          : "";
    const type = typeof s?.type === "string" ? s.type : "";
    if (
      !type ||
      type === "intent" ||
      type === "placeholder" ||
      !text ||
      /\{\{.*\}\}/.test(text) ||
      !lo.includes(text.toLowerCase())
    )
      continue;
    if (!out.some(x => x.type === type && x.text.toLowerCase() === text.toLowerCase()))
      out.push({ field, type, text, unsure: s?.state === "need_confirmation" });
  }
  return out;
}

/** The service's suggestions for one field: words (a text, or { text | value, type }), up to ten, none twice; a suggestion whose
    type names another of the six fields than the one asked is left out. */
export function suggestionsOf(answer: Answer, field: string) {
  const want = FIELD_IDS[field] ?? (FIELDS.includes(field) ? field : null);
  const out: string[] = [];
  for (const s of Array.isArray(answer?.data?.suggestions) ? answer.data.suggestions : []) {
    const text =
      typeof s === "string"
        ? s.trim()
        : typeof s?.text === "string"
          ? s.text.trim()
          : typeof s?.value === "string"
            ? s.value.trim()
            : "";
    if (!text || text.length > 200 || /\{\{.*\}\}/.test(text)) continue;
    const of = typeof s === "object" && s ? fieldOf(s.type) : null;
    if (want && of && of !== want) continue;
    if (!out.some(x => x.toLowerCase() === text.toLowerCase())) out.push(text);
    if (out.length === 10) break;
  }
  return out;
}

const fileSetting = (env: Env, name: string, fallback: string) => {
  const v = env[name];
  const p = typeof v === "string" && v.trim() ? v.trim() : fallback;
  return p.startsWith("~/") ? path.join(homedir(), p.slice(2)) : p;
};
const readTrim = async (file: string) => {
  if (!file) return "";
  try {
    return (await readFile(file, "utf8")).trim();
  } catch {
    return "";
  }
};

/** A fetch that answers from the recorded replies and calls nothing. */
function replayFetch(file: string): Send {
  return async (url, init) => {
    const R = JSON.parse(await readFile(file, "utf8"));
    const p = new URL(url).pathname,
      body = init?.body ? JSON.parse(init.body) : {};
    const json =
      p === TOKEN_PATH
        ? R.token
        : p === SUGGEST_PATH
          ? (R.suggest.find((s: { raw_query: string; answer: Answer }) => s.raw_query === body?.data?.raw_query)
              ?.answer ?? R.otherwise)
          : null;
    return { status: json ? 200 : 404, text: async () => JSON.stringify(json ?? {}) };
  };
}

export function createClient({
  env = process.env,
  key: typed = null,
  fetch = null,
  timeoutMs = TIMEOUT_MS
}: {
  env?: Env;
  /** the key typed on Connections: it wins over the environment's */
  key?: string | null;
  fetch?: Send | null;
  timeoutMs?: number;
} = {}) {
  let token: { product: string; token: string; until: number } | null =
    null; /* { product, token, until (ms) } in memory only */
  const recorded = () =>
    typeof env.APP_AUTOCOMPLETE_RECORDED === "string" && env.APP_AUTOCOMPLETE_RECORDED.trim()
      ? path.resolve(env.APP_AUTOCOMPLETE_RECORDED.trim())
      : "";
  const fetcher = () =>
    recorded() ? replayFetch(recorded()) : (fetch ?? ((u: string, o: Parameters<Send>[1]) => globalThis.fetch(u, o)));

  /** What a typed key opens: a public key alone, a secret key with the server's product. */
  function credentialsOf(k: string): Creds {
    if (k.startsWith("pk_v1_")) return { kind: "public", bearer: k, secrets: [k] };
    if (!k.startsWith("sk_v1_"))
      return { reason: "this is not a key of the service: a public key starts pk_v1_, a secret key sk_v1_" };
    const product = String(env.APP_AUTOCOMPLETE_PRODUCT_ID || "").trim();
    if (!product)
      return {
        reason:
          "a secret key needs the product: set APP_AUTOCOMPLETE_PRODUCT_ID on the server, or type the public key (pk_v1_...)"
      };
    return { kind: "secret", key: k, product, secrets: [k] };
  }

  /** { kind: "public" | "secret" | "recorded", ... } or { reason } when the service is not set up on this server. */
  async function credentials(): Promise<Creds> {
    if (recorded()) return { kind: "recorded", bearer: "recorded", secrets: [] };
    if (typed) return credentialsOf(typed);
    let pub = await readTrim(fileSetting(env, PUB_VAR, ""));
    if (!pub) pub = String(env.APP_AUTOCOMPLETE_PUBLIC_KEY || "").trim();
    if (pub.startsWith("pk_v1_")) return { kind: "public", bearer: pub, secrets: [pub] };
    let key = await readTrim(fileSetting(env, KEY_VAR, "~/.app-secrets/ai-autocomplete.key"));
    if (!key) key = String(env.APP_AUTOCOMPLETE_KEY || "").trim();
    if (!key)
      return {
        reason: `Intent-1 has no key on this server: the file named by ${KEY_VAR} is missing or empty and the setting APP_AUTOCOMPLETE_KEY is not set`
      };
    const product = String(env.APP_AUTOCOMPLETE_PRODUCT_ID || "").trim();
    if (!product)
      return { reason: "Intent-1 has no product on this server: the setting APP_AUTOCOMPLETE_PRODUCT_ID is not set" };
    return { kind: "secret", key, product, secrets: [key] };
  }

  async function call(p: string, auth: string, body: unknown, scrub: (t: unknown) => string) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetcher()(baseOf(env) + p, {
        method: "POST",
        signal: ctrl.signal,
        headers: { authorization: `Bearer ${auth}`, "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      return { status: res.status, json };
    } catch (err) {
      return {
        status: 0,
        why: ctrl.signal.aborted
          ? `no answer within ${timeoutMs} ms`
          : scrub(prop(prop(err, "cause"), "message") ?? prop(err, "message") ?? err)
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /** A failed call -> ConnectorError, its words scrubbed and logged. */
  const fail = (
    r: { status: number; json?: { error?: { code?: unknown } } | null; why?: string },
    what: string,
    scrub: (t: unknown) => string
  ) => {
    const code = r.status === 401 || r.status === 403 ? "refused" : r.status === 429 ? "rate-limited" : "unavailable";
    const why = scrub(
      r.status
        ? `${what}: the service answered ${r.status}${r.json?.error?.code ? " " + r.json.error.code : ""}`
        : `${what}: ${r.why}`
    );
    console.error(`${LOG} ${why}`);
    return new ConnectorError(code, `Intent-1 ${why}`);
  };

  /** One question to /api/suggest with the credentials: the service's answer, or throws ConnectorError. */
  async function ask(
    c: Exclude<Creds, { reason: string }>,
    data: { [name: string]: unknown },
    meta: { [name: string]: unknown }
  ) {
    const secrets = [...c.secrets];
    const scrub = (t: unknown) => secrets.reduce((s, k) => s.split(k).join("[key]"), String(t));
    const send = (auth: string) =>
      call(
        SUGGEST_PATH,
        auth,
        { data, meta: { request_id: randomUUID(), request_at: new Date().toISOString(), ...meta } },
        scrub
      );
    if (c.kind !== "secret") {
      const r = await send(c.bearer);
      if (r.status !== 200 || !r.json) throw fail(r, "could not read the sentence", scrub);
      return r.json;
    }
    const tokenOf = async (force: boolean) => {
      if (!force && token && token.product === c.product && token.until > Date.now()) return token.token;
      const r = await call(TOKEN_PATH, c.key, { product_id: c.product }, scrub);
      const t = r.json?.access_token;
      if (r.status !== 200 || typeof t !== "string" || !t) throw fail(r, "refused the token", scrub);
      const exp = Number(r.json.expires_at);
      token = { product: c.product, token: t, until: (Number.isFinite(exp) ? exp * 1000 : Date.now() + 60000) - 30000 };
      return t;
    };
    let t = await tokenOf(false);
    secrets.push(t);
    let r = await send(t);
    if (r.status === 401) {
      t = await tokenOf(true);
      secrets.push(t);
      r = await send(t);
    }
    if (r.status !== 200 || !r.json) throw fail(r, "could not read the sentence", scrub);
    return r.json;
  }

  const textOf = (v: unknown) => {
    if (typeof v !== "string") throw new ConnectorError("invalid", "give the typed text as text");
    const t = v.replace(/\s+/g, " ").trim();
    if (t.length > TEXT_MAX) throw new ConnectorError("invalid", `the text is longer than ${TEXT_MAX} characters`);
    return t;
  };

  return {
    async readSentence({
      text,
      identified,
      session,
      language
    }: {
      text?: unknown;
      identified?: unknown;
      session?: unknown;
      language?: unknown;
    } = {}) {
      const t = textOf(text);
      if (!t) throw new ConnectorError("invalid", "give the typed sentence as text");
      const c = await credentials();
      if ("reason" in c) throw new ConnectorError("not-connected", c.reason);
      const ident = cleanIdentified(identified);
      const ses = typeof session === "string" && UUID4.test(session.trim()) ? session.trim() : randomUUID();
      const lang = typeof language === "string" && LOCALE.test(language.trim()) ? language.trim() : "";
      const json = await ask(
        c,
        { raw_query: t, ...(ident.length ? { identified_params: ident } : {}) },
        { session_id: ses, ...(lang ? { language: lang } : {}) }
      );
      return { source: "intent-1", fields: mapAnswer(json, t), identified: identifiedOf(json), session: ses };
    },

    /* No key on this server: no suggestion and no call (as the sentence box without the service). */
    async suggest({ field, text }: { field?: unknown; text?: unknown } = {}) {
      if (typeof field !== "string" || !field.trim()) throw new ConnectorError("invalid", "name the field being typed");
      const t = textOf(text);
      if (!t) return { suggestions: [] };
      const c = await credentials();
      if ("reason" in c) return { suggestions: [] };
      const json = await ask(c, { raw_query: t }, { session_id: randomUUID() });
      return { suggestions: suggestionsOf(json, field.trim()) };
    },

    /* A typed key (the Connections screen) is tried as it is; else the key of this server. */
    async test(tried: unknown) {
      const k = typeof tried === "string" ? tried.trim() : "";
      const c = k ? credentialsOf(k) : await credentials();
      if (k) token = null;
      if ("reason" in c) return { state: "failed", reason: c.reason };
      try {
        await ask(c, { raw_query: "test" }, { session_id: randomUUID() });
        return { state: "connected" };
      } catch (e) {
        return { state: "failed", reason: messageOf(e) };
      }
    }
  };
}
