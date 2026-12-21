/* The People Data Labs people search (kind "people-search", name "pdl"). Contract: server/connectors/contracts/people-search.mjs,
   guide docs/connectors/people-search.md. Moved from the seed's routes (server/app/routes/v3/people-search.mjs and
   people-run.mjs); the private part of a record (gender, birth date, e-mails, phones, the raw record) is dropped (lib/map.mjs).

   create({ env }) answers the connector. Read from the environment:
     APP_PDL_LIVE       the paid switch, read at each call: "1" calls the vendor; anything else calls nothing and answers
                        the recorded, invented replies of recorded/ (the in-process stand-in, lib/stand-in.mjs)
     APP_PDL_KEY_FILE   the file of the server's key (default ~/.app-secrets/pdl.key, the key alone; the file the Connections
                        screen reads too), else
     APP_PDL_KEY        the server's key (a key typed on the Connections screen wins: connect.use, keyFor of server/connectors/keys.mjs)
     APP_PDL_BASE       the vendor's address (default https://api.peopledatalabs.com/v5; else only 127.0.0.1, for the stand-in)
     APP_PDL_PAGE_SIZE  people a page, 1 to 100 (default 100, the seed's PAGE_SIZE); the vendor bills one credit a person returned
   Functions:
     search({ sections, keywords, page })  the contract's; page 1 is one POST of the vendor's search, page n sends the vendor's
                                           scroll token of page n - 1 (asked in this process: pages go in order, else invalid)
     getProfile({ id })                    a person read by a search costs nothing more; any other is one GET of the vendor's
                                           enrich (one credit); unknown: not-found
     cost({ action })                      credits: a search at most one page, a profile 1
     run(input, { max })                   the pages of a search one after the other, up to max people (default 100, the seed's RUN_MAX_DEFAULT)
     plan(input)                           { notSearched: [{ section, value }] }: the values the vendor cannot search (no call)
     connect.test({ key? })                one search for a title nobody has, size 1 (free when nobody matches; the seed's key test)
     connect.use({ key })                  keeps the key typed on the Connections screen, in memory -> connect.state()
     connect.state()                       { state, last4, source }: never the key */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { keyFor, last4 } from "../../../server/connectors/keys.mjs";
import { planOf } from "./lib/query.mjs";
import { personOf } from "./lib/map.mjs";
import { answer } from "./lib/stand-in.mjs";
import { baseOf, refusalOf, transportOf } from "./lib/client.mjs";
import RECORDS from "./recorded/records.mjs";

export const LIVE_VAR = "APP_PDL_LIVE";
export const KEY_VAR = "APP_PDL_KEY";
export const KEY_FILE_VAR = "APP_PDL_KEY_FILE";
/** The server's setting of the key: the file named by APP_PDL_KEY_FILE, else APP_PDL_KEY; "" when neither. Never logged. */
export function settingKey(env) {
  const named = String(env[KEY_FILE_VAR] ?? "").trim() || "~/.app-secrets/pdl.key";
  const file = named.startsWith("~/") ? path.join(homedir(), named.slice(2)) : named;
  let key = "";
  try {
    key = readFileSync(file, "utf8").trim();
  } catch {
    key = "";
  }
  return key || String(env[KEY_VAR] ?? "").trim();
}
export const PAGE_SIZE = 100;
export const RUN_MAX = 100;
/** A title nobody has: the key test finds no one, so it costs nothing (server/app/adapters/providers/check.mjs). */
export const NOBODY = "app key test zq7x nobody";
const SWITCH_OFF = `the paid switch is off on this server (${LIVE_VAR} is not 1): no call was made, and searches answer the recorded, invented replies`;
const NO_KEY = `no key: type the key here, or set ${KEY_VAR} on the server`;
const SEEN_MAX = 5000;

export default function create({ env = process.env } = {}) {
  let typed = null,
    tested = false;
  const live = () => env[LIVE_VAR] === "1";
  const key = () => keyFor({ typed, env: settingKey(env) });
  const pageSize = () => {
    const n = Number(env.APP_PDL_PAGE_SIZE);
    return Number.isInteger(n) && n >= 1 && n <= 100 ? n : PAGE_SIZE;
  };
  const tokens = new Map(); /* query and size -> Map(page -> the vendor's scroll token of that page) */
  const seen = new Map(); /* id -> the vendor record a search answered (a profile of it costs nothing more) */
  const remember = r => {
    if (r?.id == null) return;
    const id = String(r.id);
    seen.delete(id);
    seen.set(id, r);
    if (seen.size > SEEN_MAX) seen.delete(seen.keys().next().value);
  };

  /** One call: the stand-in when the paid switch is off, else the vendor with the key. */
  async function call(req, withKey) {
    if (!live()) return answer(RECORDS, req);
    const k = withKey ?? key().key;
    if (!k) throw new ConnectorError("not-connected", NO_KEY);
    return transportOf({ base: baseOf(env.APP_PDL_BASE), key: k })(req);
  }

  async function search({ sections = {}, keywords, page = 1 } = {}) {
    if (!Number.isInteger(page) || page < 1)
      throw new ConnectorError("invalid", "page is a whole number from 1: this people search names no other page");
    const { query } = planOf({ sections, keywords });
    const size = pageSize(),
      at = JSON.stringify(query) + "|" + size;
    const token = page > 1 ? tokens.get(at)?.get(page) : null;
    if (page > 1 && !token)
      throw new ConnectorError("invalid", `page ${page} follows page ${page - 1}: ask the pages in order`);
    const r = await call({
      method: "POST",
      path: "/person/search",
      body: { query, size, ...(token ? { scroll_token: token } : {}) }
    });
    if (r.status === 404) return { people: [], total: 0, next: null };
    if (r.status < 200 || r.status > 299) throw refusalOf(r.status, r.json);
    if (!Array.isArray(r.json?.data))
      throw new ConnectorError("unavailable", "the people search answered without a list of people");
    const data = r.json.data.filter(x => x && typeof x === "object" && x.id != null);
    data.forEach(remember);
    const total = Number.isInteger(r.json.total) ? r.json.total : null;
    const more =
      typeof r.json.scroll_token === "string" &&
      r.json.scroll_token &&
      data.length > 0 &&
      (total == null || page * size < total);
    if (more) {
      if (!tokens.has(at)) tokens.set(at, new Map());
      tokens.get(at).set(page + 1, r.json.scroll_token);
    }
    return { people: data.map(personOf), total, next: more ? page + 1 : null };
  }

  async function getProfile({ id }) {
    if (seen.has(id)) return personOf(seen.get(id));
    const r = await call({ method: "GET", path: "/person/enrich", query: { pdl_id: id } });
    if (r.status === 404) throw new ConnectorError("not-found");
    if (r.status < 200 || r.status > 299) throw refusalOf(r.status, r.json);
    if (!r.json?.data || typeof r.json.data !== "object") throw new ConnectorError("not-found");
    remember(r.json.data);
    return personOf(r.json.data);
  }

  async function run(input = {}, { max = RUN_MAX } = {}) {
    const people = [];
    let page = 1,
      pages = 0,
      total = null;
    while (page && people.length < max) {
      const r = await search({ ...input, page });
      pages++;
      total = r.total;
      people.push(...r.people.slice(0, max - people.length));
      page = r.next;
    }
    return { people, total, pages };
  }

  const connect = {
    async test({ key: given } = {}) {
      if (!live()) return { state: "failed", reason: SWITCH_OFF };
      const k = keyFor({ typed: given ?? typed, env: settingKey(env) }).key;
      if (!k) return { state: "failed", reason: NO_KEY };
      try {
        const r = await call(
          {
            method: "POST",
            path: "/person/search",
            body: { query: { bool: { must: [{ term: { job_title: NOBODY } }] } }, size: 1 }
          },
          k
        );
        if ((r.status >= 200 && r.status < 300) || r.status === 404 || r.status === 402) {
          if (given) typed = given.trim();
          tested = true;
          return { state: "connected" };
        }
        return { state: "failed", reason: refusalOf(r.status, r.json).message };
      } catch (e) {
        return { state: "failed", reason: e instanceof ConnectorError ? e.message : "the test failed" };
      }
    },
    use({ key: k } = {}) {
      typed = typeof k === "string" && k.trim() ? k.trim() : null;
      tested = false;
      return connect.state();
    },
    state() {
      const k = key();
      return { state: tested ? "connected" : "not-connected", last4: last4(k.key), source: k.source };
    }
  };

  return {
    label: live() ? "People Data Labs" : "People Data Labs (recorded replies)",
    connect,
    search,
    getProfile,
    cost: async ({ action }) => ({
      amount: action === "search" ? pageSize() : action === "profile" ? 1 : 0,
      unit: "credits"
    }),
    run,
    plan: ({ sections = {}, keywords } = {}) => ({ notSearched: planOf({ sections, keywords }).notSearched })
  };
}
