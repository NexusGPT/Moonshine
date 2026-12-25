/* The Salesforce CRM connector (kind crm, docs/connectors/crm.md). It reads the agency's own Salesforce instance through
   the REST API over HTTPS, with SOQL queries:
     POST <address>/services/oauth2/token                    the OAuth 2.0 client credentials flow of an external
                                                            client app: client id and client secret -> a short access token
     GET  <address>/services/data/<version>/query?q=<SOQL>   one page of records: { totalSize, done, nextRecordsUrl?, records }
     GET  <address>/services/data/<version>/query/<locator>  the next page (nextRecordsUrl of the page before)
     GET  <address>/services/data/<version>/sobjects/<object>/describe   the fields this user sees: before a list of people, for those of
                                                            OPTIONAL; by the test when Salesforce refuses a field, to name it
   A Contact is a person (a Lead too when lead_people is on), an Account is a client, an Opportunity is a need; a
   person's history is read from Task and Event records. Every object and field name read is in OBJECTS below; the
   connector's own settings (connector_settings.crm.salesforce) override them.

   The key is the client id and the client secret of the external client app joined by "|" (the Connect window joins its two
   boxes; an instance address typed there comes first: "<address>|<client id>|<client secret>"). It is the key typed on
   Connections, else MOONSHINE_KEY_CRM_SALESFORCE. The access token is kept in memory only. Neither is ever logged,
   answered or written to a file.

   With no key at all it answers from recorded/replies.json (invented replies shaped as Salesforce's) and calls nothing. A key
   that is there and does not hold (cut short, no address, an address that is not Salesforce's: address.ts) is refused at every
   call: it never brings an invented person. The default export is the registry's create({ own, env, key });
   createSalesforce({ address, key, own, fetch, replies }) is the same connector with each of them given (tests). */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import contract from "../../../server/connectors/contracts/crm.ts";
import type { ConnectTestInput, ConnectTestOutput } from "../../../server/connectors/contracts/_shapes.ts";
import { instanceOf } from "./address.ts";

/* the shape of its logo, from Simple Icons (CC0) */
const LOGO =
  "M10.006 5.415a4.195 4.195 0 013.045-1.306c1.56 0 2.954.9 3.69 2.205.63-.3 1.35-.45 2.1-.45 2.85 0 5.159 2.34 5.159 5.22s-2.31 5.22-5.176 5.22c-.345 0-.69-.044-1.02-.104a3.75 3.75 0 01-3.3 1.95c-.6 0-1.155-.15-1.65-.375A4.314 4.314 0 018.88 20.4a4.302 4.302 0 01-4.05-2.82c-.27.062-.54.076-.825.076-2.204 0-4.005-1.8-4.005-4.05 0-1.5.811-2.805 2.01-3.51-.255-.57-.39-1.2-.39-1.846 0-2.58 2.1-4.65 4.65-4.65 1.53 0 2.85.705 3.72 1.8";

/* The Salesforce objects and fields read, by role. A setting <role>_object names another object (person_object:
   Candidate__c); a setting <role>_<field> names another field (person_title: Job_Title__c). A dotted name reads a field
   of a related record (Account.Name). Nothing else is read: no phone, no birth date, no gender, no age. */
/** A value of a Salesforce record: a field, or the related record a dotted name walks into. */
export type SfValue = string | number | boolean | null | { [field: string]: SfValue };
export type SfRecord = { [field: string]: SfValue };
/** One error of an error body. */
export type SfError = { errorCode?: string; error?: string };
/** A body: a query page, a token, or an error. */
export type SfBodyObj = {
  errorCode?: string;
  error?: string;
  error_description?: string;
  access_token?: string;
  records?: SfRecord[];
  done?: boolean;
  nextRecordsUrl?: string;
};
export type SfBody = SfBodyObj | SfError[] | null;
/** The connector's settings, by setting name. */
export type Own = { [name: string]: string | number | boolean | undefined };
type Fields = { [role: string]: string };
/** What a role reads: its object and, by field role, the field; and the fields read only when this user sees them. */
export type Read = { object: string; fields: Fields; optional: Fields };
export const OBJECTS: { [role: string]: Omit<Read, "optional"> } = {
  person: {
    object: "Contact",
    fields: {
      id: "Id",
      name: "Name",
      title: "Title",
      email: "Email",
      company: "Account.Name",
      city: "MailingCity",
      country: "MailingCountry"
    }
  },
  lead: {
    object: "Lead",
    fields: {
      id: "Id",
      name: "Name",
      title: "Title",
      email: "Email",
      company: "Company",
      city: "City",
      country: "Country"
    }
  },
  client: { object: "Account", fields: { id: "Id", name: "Name", site: "Website" } },
  need: {
    object: "Opportunity",
    fields: {
      id: "Id",
      title: "Name",
      client_id: "AccountId",
      client_name: "Account.Name",
      closed: "IsClosed",
      won: "IsWon",
      opened: "CreatedDate",
      owner: "Owner.Name",
      description: "Description"
    }
  },
  task: { object: "Task", fields: { who: "WhoId", text: "Subject", at: "CreatedDate" } },
  event: { object: "Event", fields: { who: "WhoId", text: "Subject", at: "StartDateTime" } }
};

/* "Email Opt Out" and "Do Not Call". Many organisations hide them, and a query that names a hidden field is refused whole: they
   are asked only when the object's description shows them, and hidden they are unknown, never "no". */
export const OPTIONAL: { [role: string]: Fields } = {
  person: { no_email: "HasOptedOutOfEmail", no_calls: "DoNotCall" },
  lead: { no_email: "HasOptedOutOfEmail", no_calls: "DoNotCall" }
};

/** HasOptedOutOfEmail as Salesforce's screens name it, and connect-window.js. */
const OPT_OUT = "Email Opt Out";

/* The connector's own settings that are not object or field names. */
const DEFAULTS = { api_version: "v68.0", lead_people: false, needs_state: "open", history: true, own_account_id: "" };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const F = contract.functions;
const TIMEOUT_MS = 10000;
const HISTORY_MAX = 50;
const NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,79}(\.[A-Za-z][A-Za-z0-9_]{0,79}){0,4}$/;
const PROTECTED_RE = /birth|gender|sex\b|sex_|(^|[._])age(__c)?$/i;
const RECORD_ID_RE = /^[A-Za-z0-9]{15}([A-Za-z0-9]{3})?$/;
const LOCATOR_RE = /^[A-Za-z0-9-]{1,80}$/;
const VERSION_RE = /^v\d{2,3}\.\d$/;

/** The input checked against the contract's input shape, or ConnectorError "invalid". */
function input<S extends z.ZodType>(fn: string, schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value ?? {});
  if (!r.success)
    throw new ConnectorError(
      "invalid",
      `${fn}(): ${r.error.issues[0]?.path.join(".") || "input"} ${r.error.issues[0]?.message ?? ""}`.trim()
    );
  return r.data;
}

/** OBJECTS with the overrides of the settings; a name that is not a plain object or field name, or that names a
    protected part of a person, stops the connector from loading. */
export function objectsOf(own: Own = {}) {
  const out: { [role: string]: Read } = {};
  /** The value of a setting when it is a plain name that is not protected, else the error. */
  const checked = (name: string, value: unknown) => {
    if (typeof value !== "string" || !NAME_RE.test(value))
      throw new Error(`the setting ${name} is not a Salesforce object or field name`);
    if (PROTECTED_RE.test(value))
      throw new Error(`the setting ${name} names a field the connector never reads (a birth date, a gender or an age)`);
    return value;
  };
  for (const [role, { object, fields }] of Object.entries(OBJECTS)) {
    const named = (of: Fields) =>
      Object.fromEntries(
        Object.entries(of).map(([f, field]) => [f, checked(`${role}_${f}`, own[`${role}_${f}`] ?? field)])
      );
    out[role] = {
      object: checked(`${role}_object`, own[`${role}_object`] ?? object),
      fields: named(fields),
      optional: named(OPTIONAL[role] ?? {})
    };
  }
  return out;
}

/** What a key opens: the instance and the app it signs in with. */
export type Creds = { origin: string; clientId: string; clientSecret: string };
/** A key and the access token it was given, kept together: a token never goes out with another key's address. */
type Session = Creds & { token: string | null };
/** A key that is there and does not hold: why, and the box of the window to mark when one is known. */
type NotHeld = { reason: string; mark?: "address" };

/** The key -> its parts, or null when it is not "[address|]client id|client secret". */
function splitKey(key: string) {
  const parts = key.trim().split("|");
  const [clientSecret, clientId, address = ""] = parts.reverse();
  if (parts.length > 3 || !clientId || !clientSecret) return null;
  return { address: address || null, clientId, clientSecret };
}

/** A Salesforce date-time (2025-03-04T09:15:00.000+0000) -> YYYY-MM-DDThh:mm in UTC, or null. */
export function isoTime(value: unknown) {
  if (typeof value !== "string") return null;
  const t = Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 16);
}
const isoDay = (value: unknown) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : (isoTime(value)?.slice(0, 10) ?? null);

/** A field of a record by its name; a dotted name walks the related records (Account.Name). */
const read = (record: SfRecord, name: string) =>
  name.split(".").reduce((r: SfValue, k) => (r == null || typeof r !== "object" ? null : (r[k] ?? null)), record);
/** A text in lower case; a value that is not a text stops here, as a name of a record must be one. */
const lowerOf = (v: SfValue) => {
  if (typeof v !== "string") throw new TypeError("the name of a record is not a text");
  return v.toLowerCase();
};
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** A text put inside a SOQL string literal: backslash and quote escaped; for LIKE, % and _ too. */
const soqlText = (v: unknown, like = false) => String(v).replace(like ? /[\\'%_]/g : /[\\']/g, "\\$&");

/** A REST API answer's status and body -> the error code of the contract, or null for a 2xx. Only what the REST API
    guide documents decides (Status Codes and Error Responses): the status, and the errorCode REQUEST_LIMIT_EXCEEDED
    with a 403. Any other errorCode changes nothing; a status not named here is the catch-all "unavailable". A 429 is
    not in the guide: it is read as rate-limited too. */
export function errorOf(status: number, body: SfBody) {
  if (status >= 200 && status < 300) return null;
  const codes = Array.isArray(body) ? body.map(e => e?.errorCode) : [body?.errorCode];
  if (status === 403 && codes.includes("REQUEST_LIMIT_EXCEEDED")) return "rate-limited";
  if (status === 429) return "rate-limited";
  if (status === 401 || status === 403) return "refused";
  if (status === 404) return "not-found";
  if (status === 400) return "invalid";
  return "unavailable";
}

/** The token address's status -> the error code of the contract, or null for a 2xx. The status alone decides: any other
    is a refusal of the client, except 429 (rate-limited) and a 5xx (unavailable). The body only says what to mark. */
export function tokenErrorOf(status: number) {
  if (status >= 200 && status < 300) return null;
  if (status === 429) return "rate-limited";
  if (status >= 500) return "unavailable";
  return "refused";
}

/** What a refused token request points at: a box of the Connect window, or its step on the Run As user. */
export type TokenMark = "address" | "id" | "secret" | "run-as";
const MARK_WORDS: { [mark in TokenMark]: string } = {
  address: "Salesforce does not give this app a token at this address.",
  id: "Salesforce does not know this consumer key.",
  secret: "Salesforce refused the consumer secret.",
  "run-as": "The app's Client Credentials Flow is off in its policies, or has no Run As user."
};
const tokenRefusal = z.object({ error: z.string(), error_description: z.string().optional() });

/** The mark of a refused token request, or null when Salesforce does not say which part is wrong. One word has two causes,
    told apart by its sentence: it is compared with the two known ones, never passed on. A test account answered the words of
    id, secret and run-as (the flow off in the app's policies); those of address come from an independent guide. A body not
    known here marks nothing, so it never sends a person to the wrong box. */
export function tokenMarkOf(status: number, body: unknown): TokenMark | null {
  const refusal = tokenRefusal.safeParse(body);
  if ((status !== 400 && status !== 401) || !refusal.success) return null;
  const { error, error_description: sentence = "" } = refusal.data;
  if (error === "invalid_client_id") return "id";
  if (error === "invalid_client") return "secret";
  if (error !== "invalid_grant") return null;
  if (/no client credentials user enabled/i.test(sentence)) return "run-as";
  if (/request not supported on this domain/i.test(sentence)) return "address";
  return null;
}

/** The error word of a Salesforce error body, or null. Never its message, which may quote a record; and only a plain word, so
    a body of another form is not passed on either. */
export function wordOf(body: SfBody) {
  const word = Array.isArray(body) ? body[0]?.errorCode : (body?.errorCode ?? body?.error);
  return typeof word === "string" && /^[A-Za-z_]{1,60}$/.test(word) ? word : null;
}
/** "Salesforce answered 403 REQUEST_LIMIT_EXCEEDED" */
const saidBy = (who: string, r: { status: number; body: SfBody }) =>
  [who, "answered", r.status, wordOf(r.body)].filter(Boolean).join(" ");

/* What the test reads: the fields of an object as this user sees them, and the account. */
const describeAnswer = z.object({
  fields: z.array(
    z.object({
      name: z.string(),
      relationshipName: z.string().nullish(),
      referenceTo: z.array(z.string()).nullish()
    })
  )
});
const organization = z.object({
  Name: z.string().nullish(),
  IsSandbox: z.boolean().nullish(),
  OrganizationType: z.string().nullish()
});
const ORGANIZATION = "SELECT Name, IsSandbox, OrganizationType FROM Organization LIMIT 1";
/** The error words of the contract a test may answer; any other failure is told with no code. */
const TOLD = ["refused", "rate-limited", "unavailable", "invalid"] as const;
/** A name cut to the 120 characters a test may answer, never in the middle of a sign. */
const short = (name: string) => name.slice(0, 120).replace(/[\uD800-\uDBFF]$/, "");
const rightOf = (object: string) => `${object}: Read`;

const loadReplies = (): { [route: string]: { status: number; body: SfBody } } =>
  JSON.parse(readFileSync(path.join(HERE, "recorded/replies.json"), "utf8")).replies;

export function createSalesforce({
  address = null,
  key = null,
  own = {},
  fetch = globalThis.fetch,
  replies = null,
  testHosts = []
}: {
  address?: string | null;
  key?: string | null;
  own?: Own;
  fetch?: (url: string, init: RequestInit) => Promise<Pick<Response, "status" | "json">>;
  replies?: { [route: string]: { status: number; body: SfBody } } | null;
  /** hosts a test answers itself, taken for a Salesforce; create() never gives them, so no setting and no key reaches them */
  testHosts?: readonly string[];
} = {}) {
  const set: Own = { ...DEFAULTS, ...own };
  if (!VERSION_RE.test(String(set.api_version)))
    throw new Error("the setting api_version is not a Salesforce API version (v68.0)");
  const O = objectsOf(own);
  const DATA = `/services/data/${set.api_version}`;
  const leadPeople = set.lead_people === true || set.lead_people === "yes";
  const history = !(set.history === false || set.history === "no");
  const ownAccount = text(set.own_account_id);

  let typedKey: string | null = null;
  let inUse: Session | null = null;
  let recorded = replies;
  /** The address the secret may be sent to, or null. */
  const originOf = (typed: string) => {
    const test = testHosts.find(h => typed === `https://${h}`);
    return test ? `https://${test}` : instanceOf(typed);
  };
  const held = (given: string): Creds | NotHeld => {
    const k = splitKey(given);
    if (!k) return { reason: "This key is not complete." };
    const typed = k.address ?? text(address);
    if (!typed) return { reason: "The address of your Salesforce is missing.", mark: "address" };
    const origin = originOf(typed);
    if (!origin) return { reason: "This is not the address of a Salesforce.", mark: "address" };
    return { origin, clientId: k.clientId, clientSecret: k.clientSecret };
  };
  const keyInUse = () => typedKey || key;
  /** The session of the key in use; null with no key at all, and only then: a key that does not hold is refused. */
  const session = (): Session | null => {
    const given = keyInUse();
    if (!given || inUse) return inUse;
    const k = held(given);
    if (!("origin" in k)) throw Object.assign(new ConnectorError("refused", k.reason), k.mark ? { mark: k.mark } : {});
    inUse = { ...k, token: null };
    return inUse;
  };

  async function call(url: string, init: RequestInit): Promise<{ status: number; body: SfBody }> {
    let res;
    try {
      /* a redirect is an answer like another, never followed: it could carry the secret to another host */
      res = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new ConnectorError("unavailable", "Salesforce did not answer");
    }
    let body: SfBody = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: res.status, body };
  }

  /** A new access token from the token address of the instance; kept in memory only. */
  async function signIn(c: Creds) {
    const form = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: c.clientId,
      client_secret: c.clientSecret
    });
    const r = await call(`${c.origin}/services/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: form.toString()
    });
    const code = tokenErrorOf(r.status);
    if (code) {
      const mark = tokenMarkOf(r.status, r.body);
      throw mark
        ? Object.assign(new ConnectorError(code, MARK_WORDS[mark]), { mark })
        : new ConnectorError(code, saidBy("the token address", r));
    }
    if (Array.isArray(r.body) || typeof r.body?.access_token !== "string" || !r.body.access_token)
      throw new ConnectorError("unavailable", "the token address answered no access token");
    return r.body.access_token;
  }

  /** One GET of the REST API, or its recorded reply with no session: its status and body, whatever they are. An answer 401
      (the token ended; told by the status alone, whatever the body) signs in again once. */
  async function ask(route: string, s: Session | null): Promise<{ status: number; body: SfBody }> {
    if (!s) {
      recorded ??= loadReplies();
      const r = recorded[`GET ${decodeURIComponent(route)}`];
      if (!r) throw new ConnectorError("unavailable", "no recorded reply for this request");
      return r;
    }
    for (let tries = 0; ; tries++) {
      s.token ??= await signIn(s);
      const r = await call(`${s.origin}${route}`, {
        headers: { authorization: `Bearer ${s.token}`, accept: "application/json" }
      });
      if (r.status !== 401 || tries > 0) return r;
      s.token = null;
    }
  }

  /** The page of an answer, else ConnectorError. */
  function pageOf(r: { status: number; body: SfBody }): SfBodyObj {
    const code = errorOf(r.status, r.body);
    if (code) throw new ConnectorError(code, saidBy("Salesforce", r));
    if (!r.body || Array.isArray(r.body) || !Array.isArray(r.body.records))
      throw new ConnectorError("unavailable", "Salesforce answered a body that is not a query result");
    return r.body;
  }

  /** One page of a SOQL query (after: the locator of nextRecordsUrl) -> { records, next }. */
  async function query(soql: string, after: string | null = null) {
    const body = pageOf(await ask(after ? `${DATA}/query/${after}` : queryRoute(soql), session()));
    const m = /\/query\/([A-Za-z0-9-]+)$/.exec(body.done === false ? (body.nextRecordsUrl ?? "") : "");
    return { records: body.records ?? [], next: m ? m[1] : null };
  }
  const queryRoute = (soql: string) => `${DATA}/query?q=${encodeURIComponent(soql)}`;
  /** SELECT <every field of the role, once> FROM <its object><extra>. optional: those of its optional fields to read too. */
  const select = (role: string, extra = "", optional: string[] = []) =>
    `SELECT ${[...new Set([...Object.values(O[role].fields), ...optional])].join(", ")} FROM ${O[role].object}${extra}`;
  /** The description of an object as this user sees it, and whether Salesforce refused it. A limit or no answer throws. */
  async function describe(object: string, s: Session | null) {
    const r = await ask(`${DATA}/sobjects/${object}/describe`, s);
    const code = errorOf(r.status, r.body);
    if (code === "rate-limited" || code === "unavailable" || r.status === 401)
      throw new ConnectorError(code ?? "refused", saidBy("Salesforce", r));
    return { refused: code !== null, fields: describeAnswer.safeParse(code ? null : r.body).data?.fields ?? null };
  }
  /** What optionalOf last answered, by role: a list asks anew, one person does not. */
  const seen: { [role: string]: string[] } = {};
  /** The optional fields of a role this user sees; null when Salesforce refuses to describe its object. An answer that says
      nothing throws like a page: read as "hidden", every mark of a night would be unknown with no word of it. */
  async function shownOf(role: string, s: Session | null) {
    const { object, optional } = O[role];
    const { refused, fields } = await describe(object, s);
    if (refused) return null;
    if (!fields) throw new ConnectorError("unavailable", "Salesforce answered a body that is not a description");
    const names = new Set(fields.map(f => f.name.toLowerCase()));
    return Object.values(optional).filter(f => names.has(f.toLowerCase()));
  }
  async function optionalOf(role: string) {
    seen[role] = (await shownOf(role, session())) ?? [];
    return seen[role];
  }
  /** Is the e-mail opt-out of a person hidden from this user? Only a description that was read can say so. */
  async function hidesOptOut(s: Session | null) {
    for (const role of leadPeople ? ["person", "lead"] : ["person"]) {
      const shown = await shownOf(role, s).catch(() => null);
      if (shown && !shown.includes(O[role].optional.no_email)) return true;
    }
    return false;
  }
  const locator = (after: string) => {
    if (!LOCATOR_RE.test(after)) throw new ConnectorError("invalid", "after is not a cursor this connector answered");
    return after;
  };

  /** A mark of a record: null when the record does not hold the field, which a page read further on tells by itself. */
  const mark = (r: SfRecord, field: string) => {
    const v = read(r, field);
    return typeof v === "boolean" ? v : null;
  };
  const personOf = (role: string) => (r: SfRecord) => {
    const f = O[role].fields,
      { no_email, no_calls } = O[role].optional;
    const title = text(read(r, f.title)),
      company = text(read(r, f.company));
    return {
      id: read(r, f.id),
      name: text(read(r, f.name)) ?? read(r, f.id),
      headline: title,
      email: text(read(r, f.email)),
      location: [read(r, f.city), read(r, f.country)].map(text).filter(Boolean).join(", ") || null,
      skills: [],
      positions: title || company ? [{ title: title ?? "", company, from: null, to: null }] : [],
      history: [],
      noEmail: mark(r, no_email),
      noCalls: mark(r, no_calls)
    };
  };
  const clientOf = (r: SfRecord) => {
    const f = O.client.fields;
    return {
      id: read(r, f.id),
      name: text(read(r, f.name)) ?? read(r, f.id),
      site: text(read(r, f.site)),
      own: Boolean(ownAccount) && read(r, f.id) === ownAccount
    };
  };
  const needOf = (r: SfRecord) => {
    const f = O.need.fields,
      clientId = text(read(r, f.client_id));
    return {
      id: read(r, f.id),
      title: text(read(r, f.title)) ?? read(r, f.id),
      client: clientId ? { id: clientId, name: text(read(r, f.client_name)) ?? "" } : null,
      state: read(r, f.closed) === true ? (read(r, f.won) === true ? "won" : "lost") : "open",
      openedOn: isoDay(read(r, f.opened)),
      owner: text(read(r, f.owner)),
      description: text(read(r, f.description))
    };
  };

  /** The Task and Event records of one person, newest first. */
  async function historyOf(id: string) {
    if (!history) return [];
    const out: { at: string; kind: string; text: string }[] = [];
    for (const role of ["task", "event"]) {
      const f = O[role].fields;
      const { records } = await query(
        `${select(role)} WHERE ${f.who} = '${soqlText(id)}' ORDER BY ${f.at} DESC LIMIT ${HISTORY_MAX}`
      );
      for (const r of records) {
        const at = isoTime(read(r, f.at));
        if (at) out.push({ at, kind: role, text: text(read(r, f.text)) ?? "" });
      }
    }
    return out.sort((a, b) => b.at.localeCompare(a.at));
  }

  /* People cursors: "contact:<locator>" (the next page of the person object), "lead:" (the first page of leads),
     "lead:<locator>" (the next page of leads). */
  async function peoplePage(query_: string | null | undefined, after: string | null | undefined) {
    const words = (query_ ?? "")
      .toLowerCase()
      .split(/\s+/)
      .map(w => w.replace(/[^\p{L}\p{N}'.-]/gu, ""))
      .filter(Boolean);
    /* the recorded replies hold whole lists: there the names are filtered below only */
    const where = (role: string) =>
      words.length && keyInUse()
        ? ` WHERE ${words.map(w => `${O[role].fields.name} LIKE '%${soqlText(w, true)}%'`).join(" AND ")}`
        : "";
    const m = after == null ? ["", "contact", ""] : /^(contact|lead):(.*)$/.exec(after);
    if (!m || (m[1] === "contact" && after != null && !m[2]) || (m[1] === "lead" && !leadPeople))
      throw new ConnectorError("invalid", "after is not a cursor this connector answered");
    const role = m[1] === "contact" ? "person" : "lead";
    /* the next pages are those of the first one's query */
    const page = m[2] ? await query("", locator(m[2])) : await query(select(role, where(role), await optionalOf(role)));
    const items = page.records.map(personOf(role)).filter(p => words.every(w => lowerOf(p.name).includes(w)));
    const next = page.next ? `${m[1]}:${page.next}` : role === "person" && leadPeople ? "lead:" : null;
    return { items, next };
  }

  async function onePerson(id: string) {
    if (!RECORD_ID_RE.test(id)) throw new ConnectorError("not-found", "no person with this id");
    for (const role of leadPeople ? ["person", "lead"] : ["person"]) {
      const one = (optional: string[]) =>
        query(select(role, ` WHERE ${O[role].fields.id} = '${soqlText(id)}' LIMIT 1`, optional));
      const known = seen[role];
      const { records } = await one(known ?? (await optionalOf(role))).catch(async (e: unknown) => {
        /* a field hidden since it was last seen */
        if (!known?.length || !(e instanceof ConnectorError) || e.code !== "invalid") throw e;
        return one(await optionalOf(role));
      });
      if (records.length) return { ...personOf(role)(records[0]), history: await historyOf(id) };
    }
    throw new ConnectorError("not-found", "no person with this id");
  }

  /** What INVALID_FIELD hides, by comparing the fields the copy asks for with those this user sees: "Contact: Title". A field
      read through a link ("Account.Name") is also refused when the object behind it cannot be read: that object is named
      already (unread, in lower case), so nothing is added here. When nothing tells, the object itself is named. */
  async function hiddenOf(role: string, unread: string[], s: Session | null) {
    const { object, fields } = O[role];
    const { fields: shown } = await describe(object, s);
    if (!shown) return [rightOf(object)];
    const names = new Set(shown.map(f => f.name.toLowerCase()));
    const links = new Map(shown.map(f => [f.relationshipName?.toLowerCase(), f.referenceTo ?? []]));
    const out: string[] = [];
    let told = false;
    for (const field of new Set(Object.values(fields))) {
      const [first, ...rest] = field.toLowerCase().split(".");
      const behind = rest.length ? links.get(first) : [];
      if (rest.length && [first, ...(behind ?? [])].some(o => unread.includes(o.toLowerCase()))) told = true;
      else if (rest.length ? !behind : !names.has(first)) out.push(`${object}: ${field}`);
    }
    return out.length || told ? out : [rightOf(object)];
  }

  /** Reads one record of each object the copy needs, with the copy's own fields. A right that is missing does not stop it, so
      all of them are named at once; a token refused, a limit or no answer does (ConnectorError). */
  async function readAll(s: Session | null) {
    const read: string[] = [];
    const refused: { role: string; word: string }[] = [];
    for (const role of ["person", "client", "need", ...(leadPeople ? ["lead"] : [])]) {
      const r = await ask(queryRoute(select(role, " LIMIT 1")), s);
      const word = wordOf(r.body);
      if (r.status === 403 && word === "API_DISABLED_FOR_ORG") return { noApi: true, read, missing: [] };
      if (r.status === 400 && (word === "INVALID_TYPE" || word === "INVALID_FIELD")) {
        refused.push({ role, word });
        continue;
      }
      pageOf(r);
      read.push(rightOf(O[role].object));
    }
    const unread = refused.filter(x => x.word === "INVALID_TYPE").map(x => O[x.role].object.toLowerCase());
    const missing: string[] = [];
    for (const { role, word } of refused)
      missing.push(...(word === "INVALID_TYPE" ? [rightOf(O[role].object)] : await hiddenOf(role, unread, s)));
    return { noApi: false, read, missing: [...new Set(missing)] };
  }

  /** Whose account answered: its name, else its host; and whether it is a test account. Salesforce may refuse to say, and that
      decides nothing: the host still tells a sandbox and a Developer Edition. */
  async function accountOf(s: Session) {
    const { host } = new URL(s.origin);
    let org: z.infer<typeof organization> = {};
    try {
      org = organization.parse(pageOf(await ask(queryRoute(ORGANIZATION), s)).records?.[0]);
    } catch {
      /* no name: the host stands for it */
    }
    const isTest =
      org.IsSandbox === true ||
      org.OrganizationType === "Developer Edition" ||
      host.endsWith(".sandbox.my.salesforce.com") ||
      /-dev-ed\./.test(host);
    return { account: short(text(org.Name) ?? host), ...(isTest ? { testAccount: true } : {}) };
  }

  return {
    label: "Salesforce",
    logo: { box: "0 0 24 24", paths: [["#00a1e0", LOGO]] },
    connect: {
      /** true with no key, and with one that does not hold: the server tells the two apart */
      needsKey: async () => {
        const given = keyInUse();
        return !given || !("origin" in held(given));
      },
      /* A new access token, then what the copy cannot do without, then whose account it is and whether the
         e-mail opt-out is hidden. An accepted key is kept in memory for the calls that follow; a refused one leaves the key in
         use as it was. With no key at all the recorded replies answer. */
      async test({ key: given }: ConnectTestInput = {}): Promise<ConnectTestOutput> {
        const tested = given || keyInUse();
        const k = tested ? held(tested) : null;
        if (k && !("origin" in k)) return { state: "failed", code: "refused", ...k };
        const s = k ? { ...k, token: null } : null;
        try {
          const { noApi, read, missing } = await readAll(s);
          if (noApi) return { state: "failed", mark: "no-api", reason: "This Salesforce gives no access to its API." };
          if (missing.length)
            return {
              state: "failed",
              code: "refused",
              reason: `Missing: ${missing[0]}${missing.length > 1 ? `, +${missing.length - 1}` : ""}`,
              missing: missing.slice(0, 20).map(m => m.slice(0, 80)),
              read
            };
          const account = s ? await accountOf(s) : {};
          const hidden = (await hidesOptOut(s)) ? { hidden: [OPT_OUT] } : {};
          if (given) typedKey = given;
          if (keyInUse() === tested) inUse = s;
          return { state: "connected", ...account, ...hidden };
        } catch (e) {
          if (!(e instanceof ConnectorError)) return { state: "failed", reason: "The test did not finish." };
          const code = TOLD.find(word => word === e.code);
          return { state: "failed", reason: e.message, ...(code ? { code } : {}), ...(e.mark ? { mark: e.mark } : {}) };
        }
      }
    },

    async listNeeds(args: unknown) {
      const { state = set.needs_state === "all" ? "all" : "open", after } = input("listNeeds", F.listNeeds.input, args);
      const where = state === "open" ? ` WHERE ${O.need.fields.closed} = false` : "";
      const page = await query(select("need", where), after ? locator(after) : null);
      return { items: page.records.map(needOf), next: page.next };
    },

    async getNeed(args: unknown) {
      const { id } = input("getNeed", F.getNeed.input, args);
      if (!RECORD_ID_RE.test(id)) throw new ConnectorError("not-found", "no need with this id");
      const { records } = await query(select("need", ` WHERE ${O.need.fields.id} = '${soqlText(id)}' LIMIT 1`));
      if (!records.length) throw new ConnectorError("not-found", "no need with this id");
      return needOf(records[0]);
    },

    async listPeople(args: unknown) {
      const { query: q, after } = input("listPeople", F.listPeople.input, args);
      return peoplePage(q, after);
    },

    async getPerson(args: unknown) {
      const { id } = input("getPerson", F.getPerson.input, args);
      return onePerson(id);
    },

    async listClients(args: unknown) {
      const { after } = input("listClients", F.listClients.input, args);
      const page = await query(select("client"), after ? locator(after) : null);
      return { items: page.records.map(clientOf), next: page.next };
    },

    /* The mode in use: "live" (a key is there, whether it holds or not) or "recorded". */
    mode: () => (keyInUse() ? "live" : "recorded")
  };
}

export default function create({
  own = {},
  env = process.env,
  key = null
}: {
  own?: Own | null;
  env?: { [name: string]: string | undefined };
  key?: string | null;
} = {}) {
  const { address = null, ...rest } = own ?? {};
  return createSalesforce({
    address: (address && String(address)) || env.MOONSHINE_SALESFORCE_URL || null,
    key: key || env.MOONSHINE_KEY_CRM_SALESFORCE || null,
    own: rest
  });
}
