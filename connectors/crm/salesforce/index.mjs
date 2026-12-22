/* The Salesforce CRM connector (kind crm, docs/connectors/crm.md). It reads the agency's own Salesforce instance through
   the REST API over HTTPS, with SOQL queries:
     POST <address>/services/oauth2/token                    the OAuth 2.0 client credentials flow of a connected app:
                                                            client id and client secret -> a short access token
     GET  <address>/services/data/<version>/query?q=<SOQL>   one page of records: { totalSize, done, nextRecordsUrl?, records }
     GET  <address>/services/data/<version>/query/<locator>  the next page (nextRecordsUrl of the page before)
   A Contact is a person (a Lead too when lead_people is on), an Account is a client, an Opportunity is a need; a
   person's history is read from Task and Event records. Every object and field name read is in OBJECTS below; the
   connector's own settings (connector_settings.crm.salesforce) override them.

   The key is the client id and the client secret of the connected app joined by "|" (the Connect window joins its two
   boxes; an instance address typed there comes first: "<address>|<client id>|<client secret>"). It is the key typed on
   Connections, else MOONSHINE_KEY_CRM_SALESFORCE. The access token is kept in memory only. Neither is ever logged,
   answered or written to a file.

   With no key or no address it answers from recorded/replies.json (invented replies shaped as Salesforce's) and calls
   nothing. The default export is the registry's create({ own, env, key }); createSalesforce({ address, key, own, fetch,
   replies }) is the same connector with each of them given (tests). */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
/** @import { z } from "zod" */
import { ConnectorError, messageOf } from "../../../server/connectors/errors.mjs";
import contract from "../../../server/connectors/contracts/crm.mjs";

/* The Salesforce objects and fields read, by role. A setting <role>_object names another object (person_object:
   Candidate__c); a setting <role>_<field> names another field (person_title: Job_Title__c). A dotted name reads a field
   of a related record (Account.Name). Nothing else is read: no phone, no birth date, no gender, no age. */
/** A value of a Salesforce record: a field, or the related record a dotted name walks into.
    @typedef {string | number | boolean | null | { [field: string]: SfValue }} SfValue */
/** @typedef {{ [field: string]: SfValue }} SfRecord */
/** One error of an error body. @typedef {{ errorCode?: string, error?: string }} SfError */
/** A body: a query page, a token, or an error. @typedef {{ errorCode?: string, error?: string, access_token?: string,
      records?: SfRecord[], done?: boolean, nextRecordsUrl?: string }} SfBodyObj */
/** @typedef {SfBodyObj | SfError[] | null} SfBody */
/** The connector's settings, by setting name. @typedef {{ [name: string]: string | number | boolean | undefined }} Own */
/** What a role reads: its object and, by field role, the field. @typedef {{ object: string, fields: { [role: string]: string } }} Read */
/** @type {{ [role: string]: Read }} */
export const OBJECTS = {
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

/* The connector's own settings that are not object or field names. */
const DEFAULTS = { api_version: "v62.0", lead_people: false, needs_state: "open", history: true, own_account_id: "" };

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
/** @template {z.ZodType} S @param {string} fn @param {S} schema @param {unknown} value @returns {z.output<S>} */
function input(fn, schema, value) {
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
/** @param {Own} [own] */
export function objectsOf(own = {}) {
  /** @type {{ [role: string]: Read }} */
  const out = {};
  /** The value of a setting when it is a plain name that is not protected, else the error. */
  const checked = (/** @type {string} */ name, /** @type {unknown} */ value) => {
    if (typeof value !== "string" || !NAME_RE.test(value))
      throw new Error(`the setting ${name} is not a Salesforce object or field name`);
    if (PROTECTED_RE.test(value))
      throw new Error(`the setting ${name} names a field the connector never reads (a birth date, a gender or an age)`);
    return value;
  };
  for (const [role, { object, fields }] of Object.entries(OBJECTS)) {
    const o = { object: checked(`${role}_object`, own[`${role}_object`] ?? object), fields: { ...fields } };
    for (const f of Object.keys(fields)) o.fields[f] = checked(`${role}_${f}`, own[`${role}_${f}`] ?? fields[f]);
    out[role] = o;
  }
  return out;
}

/** The key -> { address, clientId, clientSecret }, or null when it is not "[address|]client id|client secret". */
/** @param {unknown} key */
export function splitKey(key) {
  const parts = typeof key === "string" ? key.trim().split("|") : [];
  if (parts.length === 2 && parts.every(Boolean)) return { address: null, clientId: parts[0], clientSecret: parts[1] };
  if (parts.length === 3 && parts.every(Boolean))
    return { address: parts[0], clientId: parts[1], clientSecret: parts[2] };
  return null;
}

/** An https address -> its origin, or null. */
function originOf(/** @type {string | null | undefined} */ address) {
  if (!address) return null;
  try {
    const u = new URL(address);
    return u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

/** A Salesforce date-time (2025-03-04T09:15:00.000+0000) -> YYYY-MM-DDThh:mm in UTC, or null. */
/** @param {unknown} value */
export function isoTime(value) {
  if (typeof value !== "string") return null;
  const t = Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 16);
}
const isoDay = (/** @type {unknown} */ value) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : (isoTime(value)?.slice(0, 10) ?? null);

/** A field of a record by its name; a dotted name walks the related records (Account.Name). */
const read = (/** @type {SfRecord} */ record, /** @type {string} */ name) =>
  name
    .split(".")
    .reduce((/** @type {SfValue} */ r, k) => (r == null || typeof r !== "object" ? null : (r[k] ?? null)), record);
/** A text in lower case; a value that is not a text stops here, as a name of a record must be one. */
const lowerOf = (/** @type {SfValue} */ v) => {
  if (typeof v !== "string") throw new TypeError("the name of a record is not a text");
  return v.toLowerCase();
};
const text = (/** @type {unknown} */ v) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** A text put inside a SOQL string literal: backslash and quote escaped; for LIKE, % and _ too. */
const soqlText = (/** @type {unknown} */ v, like = false) => String(v).replace(like ? /[\\'%_]/g : /[\\']/g, "\\$&");

/** A REST API answer's status and body -> the error code of the contract, or null for a 2xx. Only what the REST API
    guide documents decides (Status Codes and Error Responses): the status, and the errorCode REQUEST_LIMIT_EXCEEDED
    with a 403. Any other errorCode changes nothing; a status not named here is the catch-all "unavailable". A 429 is
    not in the guide: it is read as rate-limited too. */
/** @param {number} status @param {SfBody} body */
export function errorOf(status, body) {
  if (status >= 200 && status < 300) return null;
  const codes = Array.isArray(body) ? body.map(e => e?.errorCode) : [body?.errorCode];
  if (status === 403 && codes.includes("REQUEST_LIMIT_EXCEEDED")) return "rate-limited";
  if (status === 429) return "rate-limited";
  if (status === 401 || status === 403) return "refused";
  if (status === 404) return "not-found";
  if (status === 400) return "invalid";
  return "unavailable";
}

/** The token address's status -> the error code of the contract, or null for a 2xx. Its body is never read for this
    (the token errors are not in the readable guides): any other status is a refusal of the client, except 429
    (rate-limited) and a 5xx (unavailable). */
export function tokenErrorOf(/** @type {number} */ status) {
  if (status >= 200 && status < 300) return null;
  if (status === 429) return "rate-limited";
  if (status >= 500) return "unavailable";
  return "refused";
}
/** The first errorCode of a Salesforce error body (never its message: a message may quote a record). */
const codeOf = (/** @type {SfBody} */ body) =>
  (Array.isArray(body) ? body[0]?.errorCode : (body?.errorCode ?? body?.error)) || null;

/** @returns {{ [route: string]: { status: number, body: SfBody } }} */
const loadReplies = () => JSON.parse(readFileSync(path.join(HERE, "recorded/replies.json"), "utf8")).replies;

/** @param {{ address?: string | null, key?: string | null, own?: Own, fetch?: (url: string, init: RequestInit) => Promise<Pick<Response, "status" | "json">>,
      replies?: { [route: string]: { status: number, body: SfBody } } | null }} [given] */
export function createSalesforce({
  address = null,
  key = null,
  own = {},
  fetch = globalThis.fetch,
  replies = null
} = {}) {
  /** @type {Own} */
  const set = { ...DEFAULTS, ...own };
  if (!VERSION_RE.test(String(set.api_version)))
    throw new Error("the setting api_version is not a Salesforce API version (v62.0)");
  const O = objectsOf(own);
  const DATA = `/services/data/${set.api_version}`;
  const leadPeople = set.lead_people === true || set.lead_people === "yes";
  const history = !(set.history === false || set.history === "no");
  const ownAccount = text(set.own_account_id);

  /** @type {string | null} */
  let typedKey = null;
  /** @type {string | null} */
  let token = null;
  let recorded = replies;
  const creds = () => {
    const k = splitKey(typedKey || key);
    if (!k) return null;
    const origin = originOf(k.address || address);
    return origin ? { ...k, origin } : null;
  };

  /** @param {string} url @param {RequestInit} init @returns {Promise<{ status: number, body: SfBody }>} */
  async function call(url, init) {
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new ConnectorError("unavailable", "Salesforce did not answer");
    }
    /** @type {SfBody} */
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: res.status, body };
  }

  /** A new access token from the token address of the instance; kept in memory only. */
  async function signIn(/** @type {{ origin: string, clientId: string, clientSecret: string }} */ c) {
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
    if (code)
      throw new ConnectorError(
        code,
        `the token address answered ${r.status}${codeOf(r.body) ? " " + codeOf(r.body) : ""}`
      );
    if (Array.isArray(r.body) || typeof r.body?.access_token !== "string" || !r.body.access_token)
      throw new ConnectorError("unavailable", "the token address answered no access token");
    return r.body.access_token;
  }

  /** One GET of the REST API (or its recorded reply): the body of a 2xx, else ConnectorError. An answer 401 (the token
      ended; told by the status alone, whatever the body) signs in again once. */
  /** @param {string} route @param {ReturnType<typeof creds>} [c] @returns {Promise<SfBodyObj>} */
  async function get(route, c = creds()) {
    if (!c) {
      recorded ??= loadReplies();
      const r = recorded[`GET ${decodeURIComponent(route)}`];
      if (!r) throw new ConnectorError("unavailable", "no recorded reply for this request");
      const code = errorOf(r.status, r.body);
      if (code)
        throw new ConnectorError(code, `Salesforce answered ${r.status}${codeOf(r.body) ? " " + codeOf(r.body) : ""}`);
      if (!r.body || Array.isArray(r.body))
        throw new ConnectorError("unavailable", "no recorded reply for this request");
      return r.body;
    }
    for (let tries = 0; ; tries++) {
      token ??= await signIn(c);
      const r = await call(`${c.origin}${route}`, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" }
      });
      if (r.status === 401 && tries === 0) {
        token = null;
        continue;
      }
      const code = errorOf(r.status, r.body);
      if (code)
        throw new ConnectorError(code, `Salesforce answered ${r.status}${codeOf(r.body) ? " " + codeOf(r.body) : ""}`);
      if (!r.body || Array.isArray(r.body) || !Array.isArray(r.body.records))
        throw new ConnectorError("unavailable", "Salesforce answered a body that is not a query result");
      return r.body;
    }
  }

  /** One page of a SOQL query (after: the locator of nextRecordsUrl) -> { records, next }. */
  async function query(/** @type {string} */ soql, /** @type {string | null} */ after = null) {
    const body = await get(after ? `${DATA}/query/${after}` : queryRoute(soql));
    const m = /\/query\/([A-Za-z0-9-]+)$/.exec(body.done === false ? (body.nextRecordsUrl ?? "") : "");
    return { records: body.records ?? [], next: m ? m[1] : null };
  }
  const queryRoute = (/** @type {string} */ soql) => `${DATA}/query?q=${encodeURIComponent(soql)}`;
  /** SELECT <every field of the role, once> FROM <its object><extra>. */
  const select = (/** @type {string} */ role, extra = "") =>
    `SELECT ${[...new Set(Object.values(O[role].fields))].join(", ")} FROM ${O[role].object}${extra}`;
  const locator = (/** @type {string} */ after) => {
    if (!LOCATOR_RE.test(after)) throw new ConnectorError("invalid", "after is not a cursor this connector answered");
    return after;
  };

  const personOf = (/** @type {string} */ role) => (/** @type {SfRecord} */ r) => {
    const f = O[role].fields;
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
      history: []
    };
  };
  const clientOf = (/** @type {SfRecord} */ r) => {
    const f = O.client.fields;
    return {
      id: read(r, f.id),
      name: text(read(r, f.name)) ?? read(r, f.id),
      site: text(read(r, f.site)),
      own: Boolean(ownAccount) && read(r, f.id) === ownAccount
    };
  };
  const needOf = (/** @type {SfRecord} */ r) => {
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
  async function historyOf(/** @type {string} */ id) {
    if (!history) return [];
    /** @type {{ at: string, kind: string, text: string }[]} */
    const out = [];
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
  async function peoplePage(
    /** @type {string | null | undefined} */ query_,
    /** @type {string | null | undefined} */ after
  ) {
    const words = (query_ ?? "")
      .toLowerCase()
      .split(/\s+/)
      .map(w => w.replace(/[^\p{L}\p{N}'.-]/gu, ""))
      .filter(Boolean);
    /* the recorded replies hold whole lists: there the names are filtered below only */
    const where = (/** @type {string} */ role) =>
      words.length && creds()
        ? ` WHERE ${words.map(w => `${O[role].fields.name} LIKE '%${soqlText(w, true)}%'`).join(" AND ")}`
        : "";
    const m = after == null ? ["", "contact", ""] : /^(contact|lead):(.*)$/.exec(after);
    if (!m || (m[1] === "contact" && after != null && !m[2]) || (m[1] === "lead" && !leadPeople))
      throw new ConnectorError("invalid", "after is not a cursor this connector answered");
    const role = m[1] === "contact" ? "person" : "lead";
    const page = await query(select(role, where(role)), m[2] ? locator(m[2]) : null);
    const items = page.records.map(personOf(role)).filter(p => words.every(w => lowerOf(p.name).includes(w)));
    const next = page.next ? `${m[1]}:${page.next}` : role === "person" && leadPeople ? "lead:" : null;
    return { items, next };
  }

  async function onePerson(/** @type {string} */ id) {
    if (!RECORD_ID_RE.test(id)) throw new ConnectorError("not-found", "no person with this id");
    for (const role of leadPeople ? ["person", "lead"] : ["person"]) {
      const { records } = await query(select(role, ` WHERE ${O[role].fields.id} = '${soqlText(id)}' LIMIT 1`));
      if (records.length) return { ...personOf(role)(records[0]), history: await historyOf(id) };
    }
    throw new ConnectorError("not-found", "no person with this id");
  }

  return {
    label: "Salesforce CRM",
    connect: {
      needsKey: false,
      /* With a key: a new access token and one query of the person object; an accepted key is kept in memory for the
         calls that follow. With no key: the key of the environment when the address is set, else the recorded replies. */
      async test(/** @type {{ key?: string }} */ { key: given } = {}) {
        /** @type {ReturnType<typeof creds>} */
        let c = null;
        if (given) {
          const k = splitKey(given);
          if (!k)
            return {
              state: "failed",
              reason: "the key is the client id and the client secret of the connected app, joined by |"
            };
          const origin = originOf(k.address || address);
          if (!origin)
            return {
              state: "failed",
              reason:
                "the instance address is not set (an https address: connector_settings.crm.salesforce.address or the Connect window)"
            };
          c = { ...k, origin };
        }
        const before = token;
        try {
          if (c) token = null;
          await get(queryRoute(`SELECT ${O.person.fields.id} FROM ${O.person.object} LIMIT 1`), c || creds());
          if (given) typedKey = given;
          return { state: "connected" };
        } catch (e) {
          if (c) token = before;
          return { state: "failed", reason: messageOf(e) };
        }
      }
    },

    async listNeeds(/** @type {unknown} */ args) {
      const { state = set.needs_state === "all" ? "all" : "open", after } = input("listNeeds", F.listNeeds.input, args);
      const where = state === "open" ? ` WHERE ${O.need.fields.closed} = false` : "";
      const page = await query(select("need", where), after ? locator(after) : null);
      return { items: page.records.map(needOf), next: page.next };
    },

    async getNeed(/** @type {unknown} */ args) {
      const { id } = input("getNeed", F.getNeed.input, args);
      if (!RECORD_ID_RE.test(id)) throw new ConnectorError("not-found", "no need with this id");
      const { records } = await query(select("need", ` WHERE ${O.need.fields.id} = '${soqlText(id)}' LIMIT 1`));
      if (!records.length) throw new ConnectorError("not-found", "no need with this id");
      return needOf(records[0]);
    },

    async listPeople(/** @type {unknown} */ args) {
      const { query: q, after } = input("listPeople", F.listPeople.input, args);
      return peoplePage(q, after);
    },

    async getPerson(/** @type {unknown} */ args) {
      const { id } = input("getPerson", F.getPerson.input, args);
      return onePerson(id);
    },

    async listClients(/** @type {unknown} */ args) {
      const { after } = input("listClients", F.listClients.input, args);
      const page = await query(select("client"), after ? locator(after) : null);
      return { items: page.records.map(clientOf), next: page.next };
    },

    /* The mode in use: "live" (address and key set) or "recorded". */
    mode: () => (creds() ? "live" : "recorded")
  };
}

/** @param {{ own?: Own | null, env?: { [name: string]: string | undefined }, key?: string | null }} [given] */
export default function create({ own = {}, env = process.env, key = null } = {}) {
  const { address = null, ...rest } = own ?? {};
  return createSalesforce({
    address: (address && String(address)) || env.MOONSHINE_SALESFORCE_URL || null,
    key: key || env.MOONSHINE_KEY_CRM_SALESFORCE || null,
    own: rest
  });
}
