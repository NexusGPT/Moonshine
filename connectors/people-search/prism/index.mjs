/* The prism people-search connector (kind people-search: server/connectors/contracts/people-search.mjs, guide
   docs/connectors/people-search.md). create({ settings, env, typedKey, key }) answers the connector object.

   search()      the service's "Start a search" (POST /searches) in mode fast, which answers in the same request; the next page
                 is its "Get more results" (POST /searches/{id}/more) of the search of the page before, whose id is kept here
                 by the contract's page number. A short page is not the end (the service checks every person against the
                 requirements after its supplier answers), nor is one empty page; the service names no end of a search, so
                 EMPTY_END empty pages in a row are the end. max_results: APP_PRISM_PAGE_SIZE (1 to PAGE_MAX), else PAGE.
                 include_email is always false: an e-mail is a person's contact detail and costs credits.
   getProfile()  the service's "refresh" (POST /people/{person_id}/refresh): it fetches a fresh profile and uses credits. An id
                 the service could not have given (not per_ and 24 hex characters) is not-found, with no call.
   searchCriteria()  the same pages for a need's criteria themselves (lib/query.mjs criteriaBody): the filters go to the service's
                 requirements and preferences, with notSearched naming what the service has no field for and what is only asked
                 near (approximate). filtered and leftOutBy are what the checks left out of the page: the service's `removed`, and
                 the people of a place sent as its town whose place names another country (lib/query.mjs keepPlaces, leftOutOf).
                 search() keeps the same people of its places.
   similar()     a fast search with like_person_ids: the one id given; any other shape of id is refused, with no call.
   cost()        not offered: the rate per person is in the account's agreement with the service, which the connector does
                 not know (a search holds credits_reserved and gives back all but credits_charged).
   Every request that uses credits sends a new Idempotency-Key (a UUID); a brief outage is sent once more with the same key
   (lib/call.mjs). The error codes of the service become the contract's error words there, with the service's references.

   The paid switch: APP_PRISM_LIVE, read at each call. "1" lets search(), searchCriteria(), getProfile() and similar() call the service;
   any other value (absent, empty, "0", "false") calls nothing and answers the typed not-connected error that says how to switch it on.
   The Connect window's test reads the balance (GET /balance), which uses no credits: it is not behind the switch.
   The key: one typed on the Connections screen (the core's key store: read at each call when a database is given, else the
   one the registry hands as typedKey) wins over the
   server's setting: the file named by APP_PRISM_KEY_FILE (default ~/.app-secrets/prism.key, the key alone), else
   APP_PRISM_API_KEY, else MOONSHINE_KEY_PEOPLE_SEARCH_PRISM. It goes in the Authorization header only (Bearer): never in an
   answer, an error text or a log. A redirect is refused (lib/call.mjs).
   APP_PRISM_BASE: the service's address (default BASE); the tests point it at a stand-in on 127.0.0.1.

   Loaded without settings (the kind's contract tests: npm run test:connector -- people-search prism), it answers from its
   recorded replies (recorded/: invented data written by hand in the service's shape) and never calls out. The server
   always loads it with its settings, so it calls the service.

   What a raw record keeps: the contract's person only (lib/person.mjs, an allow-list); the picture address, the e-mail, the
   match score and reason, the intent band and the feedback are dropped before anything is answered or stored. */

import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { keyFor } from "../../../server/connectors/keys.mjs";
import { prismCall } from "./lib/call.mjs";
import { toPerson } from "./lib/person.mjs";
import { bodyOf, criteriaBody, leftOutOf, placesOf, keepPlaces } from "./lib/query.mjs";
import { replayFetch } from "./recorded/replay.mjs";

export const KEY_VAR = "APP_PRISM_API_KEY";
export const KEY_FILE_VAR = "APP_PRISM_KEY_FILE";
export const LIVE_VAR = "APP_PRISM_LIVE";
export const SWITCH_OFF = `the paid switch of this people search is off on this server: set ${LIVE_VAR} to 1 to let a search spend credits; no request was sent`;
export const BASE_VAR = "APP_PRISM_BASE";
export const BASE = "https://tryprism.com/api/v1";
export const PAGE_VAR = "APP_PRISM_PAGE_SIZE";
/** People a page when APP_PRISM_PAGE_SIZE names none: the service's own default (each person returned is charged). */
export const PAGE = 25;
/** The most people one page of the service returns (its max_results takes 1 to 100). */
export const PAGE_MAX = 100;
/** Empty pages in a row that end a search: the service never says a search has no more people. */
export const EMPTY_END = 2;
/** A fast search answers in the same request, at most about 90 seconds. */
export const SEARCH_TIMEOUT_MS = 100000;
/** The pattern of an id the service gives a person. */
export const PERSON_ID = /^per_[0-9a-f]{24}$/;
const ENV_KEY_VAR = "MOONSHINE_KEY_PEOPLE_SEARCH_PRISM";

/** The server's setting of the key: the file named by APP_PRISM_KEY_FILE, else APP_PRISM_API_KEY; "" when neither. Never logged. */
export function settingKey(env) {
  const named = String(env[KEY_FILE_VAR] ?? "").trim() || "~/.app-secrets/prism.key";
  const file = named.startsWith("~/") ? path.join(homedir(), named.slice(2)) : named;
  let key = "";
  try { key = readFileSync(file, "utf8").trim(); } catch { key = ""; }
  return key || String(env[KEY_VAR] ?? "").trim() || String(env[ENV_KEY_VAR] ?? "").trim();
}

/** The key typed on the Connections screen: read again from the core's key store when a database is given (a key typed after
    the start is used from the next call on), else the one the registry handed at load; "" when none. */
async function typedNow(db, typedKey, env) {
  if (db && typeof db.query === "function") {
    const { typedKeyOf } = await import("../../../server/app/usecases/connections/connector-keys.mjs");
    const k = await typedKeyOf(db, "people-search", "prism", { env });
    if (k) return k;
  }
  return typeof typedKey === "function" ? typedKey() || "" : "";
}

export default async function create({ settings = null, env = process.env, db = null, typedKey = null } = {}) {
  const recorded = settings == null;
  const base = String(env[BASE_VAR] || "").trim() || BASE;
  const fetch = recorded ? replayFetch(base) : undefined;
  const keyNow = async () => (recorded ? "recorded-replies" : keyFor({ typed: await typedNow(db, typedKey, env), env: settingKey(env) }).key);
  /* the recorded replies cost nothing: the switch guards the service only */
  const paidOff = () => !recorded && env[LIVE_VAR] !== "1";
  const pageSize = () => { const n = Number(env[PAGE_VAR]); return Number.isInteger(n) && n >= 1 && n <= PAGE_MAX ? n : PAGE; };
  const call = async (method, route, body, { key, timeoutMs, paid = true } = {}) =>
    prismCall({ base, key: key ?? (await keyNow()), method, route, body, idem: paid ? randomUUID() : undefined, fetch, ...(timeoutMs ? { timeoutMs } : {}) });
  /* the search id of each page before the next, and the empty pages in a row up to it, by search: the service continues a
     search by its id, the contract by page number */
  const chains = new Map();

  /* a failed search is thrown by lib/call.mjs */
  const peopleOf = (r) => {
    if (!r || r.status !== "done") throw new ConnectorError("unavailable", "the search is still running at the people search: try again in a moment");
    if (!Array.isArray(r.results)) throw new ConnectorError("unavailable", "the people search answered without a list of people");
    const seen = new Set(), people = [];
    for (const row of r.results) {
      const p = toPerson(row);
      if (!p.id || seen.has(p.id)) continue;
      seen.add(p.id); people.push(p);
    }
    return people;
  };

  /* one page of a search of this body: page 1 starts it, page n goes on from the search of page n - 1 (r: the service's answer) */
  async function pageOf(body, page) {
    const max = pageSize(), at = JSON.stringify(body);
    let r, before = { empty: 0 };
    if (page > 1) {
      before = chains.get(`${at}#${page}`);
      if (!before) throw new ConnectorError("invalid", `page ${page} of this search was not reached yet: ask page ${page - 1} first`);
      r = await call("POST", `/searches/${encodeURIComponent(before.id)}/more`, { max_results: max }, { timeoutMs: SEARCH_TIMEOUT_MS });
    } else {
      r = await call("POST", "/searches", { ...body, mode: "fast", max_results: max, include_email: false }, { timeoutMs: SEARCH_TIMEOUT_MS });
    }
    const people = peopleOf(r);
    const empty = r.results.length ? 0 : before.empty + 1;
    const more = typeof r.id === "string" && r.id && empty < EMPTY_END;
    if (more) chains.set(`${at}#${page + 1}`, { id: r.id, empty });
    return { r, out: { people, total: null, next: more ? page + 1 : null } };
  }

  return {
    label: "Prism",
    connect: {
      async test({ key } = {}) {
        const k = (typeof key === "string" && key.trim()) || (await keyNow());
        if (!k) return { state: "failed", reason: `no key: type the key here, or set ${KEY_VAR} on the server` };
        try {
          await call("GET", "/balance", undefined, { key: k, paid: false });
          return { state: "connected" };
        } catch (e) {
          return { state: "failed", reason: e instanceof ConnectorError ? e.message : "the test could not be made" };
        }
      },
    },
    async search({ sections = {}, keywords, page = 1 } = {}) {
      if (paidOff()) throw new ConnectorError("not-connected", SWITCH_OFF);
      const { out } = await pageOf(bodyOf({ sections, keywords }), page);
      return { ...out, people: keepPlaces(out.people, placesOf(Array.isArray(sections.loc) ? sections.loc.map((v) => String(v).trim()).filter(Boolean) : [])).people };
    },
    async searchCriteria({ criteria, page = 1 } = {}) {
      if (paidOff()) throw new ConnectorError("not-connected", SWITCH_OFF);
      const { body, notSearched, places } = criteriaBody(criteria);
      const { r, out } = await pageOf(body, page), kept = keepPlaces(out.people, places);
      return { ...out, people: kept.people, notSearched, ...leftOutOf(r, kept.line) };
    },
    async getProfile({ id }) {
      const pid = typeof id === "string" ? id.trim() : "";
      if (!pid) throw new ConnectorError("invalid", "an id is needed");
      if (!PERSON_ID.test(pid)) throw new ConnectorError("not-found", "no person with this id at the people search: its ids are per_ and 24 hex characters");
      if (paidOff()) throw new ConnectorError("not-connected", SWITCH_OFF);
      const r = await call("POST", `/people/${pid}/refresh`, undefined, { timeoutMs: SEARCH_TIMEOUT_MS });
      if (!r.person || typeof r.person !== "object" || Array.isArray(r.person)) throw new ConnectorError("not-found");
      return toPerson(r.person);
    },
    async similar({ id }) {
      const pid = typeof id === "string" ? id.trim() : "";
      if (!PERSON_ID.test(pid)) throw new ConnectorError("invalid", "this people search finds people like one it found itself: its ids are per_ and 24 hex characters");
      if (paidOff()) throw new ConnectorError("not-connected", SWITCH_OFF);
      const r = await call("POST", "/searches", {
        query: "Find people with a profile like the people given.", like_person_ids: [pid], mode: "fast", max_results: pageSize(), include_email: false,
      }, { timeoutMs: SEARCH_TIMEOUT_MS });
      return { people: peopleOf(r) };
    },
  };
}
