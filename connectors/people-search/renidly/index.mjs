/* The renidly people-search connector (kind people-search: server/connectors/contracts/people-search.mjs, guide
   docs/connectors/people-search.md). create({ settings, env, db }) answers the connector object.

   The paid switch: APP_RENIDLY_LIVE, read at each call. "1" lets search() and getProfile() call the provider; any other value
   (absent, empty, "0", "false") calls nothing and answers the typed not-connected error that says how to switch it on.
   The key: one typed on the Connections screen (kept by the server, read through the core's key store when a database is
   given) wins over the server's setting: the file named by APP_RENIDLY_KEY_FILE (default ~/.app-secrets/renidly.key, the key
   alone, the file the Connections screen reads too), else APP_RENIDLY_API_KEY (keyFor of server/connectors/keys.mjs). It goes in a request
   header only: never in an answer, an error text or a log. A redirect is refused (lib/connector/call.mjs).
   APP_RENIDLY_BASE: the provider's address (default BASE); the tests point it at a stand-in on 127.0.0.1.

   Loaded without settings (the kind's contract tests: npm run test:connector -- people-search renidly), it answers from
   its recorded replies (recorded/: invented data written by hand in the provider's shape) and never calls out. The server
   always loads it with its settings, so it calls the provider.

   What a raw record keeps: the contract's person only (lib/connector/person.mjs, an allow-list); the private part
   (gender, birth date, age) and every picture address are dropped before anything is answered or stored. */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { ConnectorError } from "../../../server/connectors/errors.mjs";
import { keyFor } from "../../../server/connectors/keys.mjs";
import { renidlyGet } from "./lib/connector/call.mjs";
import { toPerson } from "./lib/connector/person.mjs";
import { queriesOf } from "./lib/connector/sections.mjs";
import { replayFetch, NOBODY } from "./recorded/replay.mjs";

export const KEY_VAR = "APP_RENIDLY_API_KEY";
export const KEY_FILE_VAR = "APP_RENIDLY_KEY_FILE";
export const LIVE_VAR = "APP_RENIDLY_LIVE";
export const SWITCH_OFF = `the paid switch of this people search is off on this server: set ${LIVE_VAR} to 1 to let a search spend credits; no request was sent`;
export const BASE_VAR = "APP_RENIDLY_BASE";
export const BASE = "https://renidly.com/api/data/v1";
/** People a call: the provider's own most. */
export const PAGE = 50;
/** One credit a search call that finds people, one a full record (lib/client.mjs SEARCH_PRICE, CONTACT_PRICES.record). */
export const COSTS = Object.freeze({ search: 1, profile: 1 });

/** The server's setting of the key: the file named by APP_RENIDLY_KEY_FILE, else APP_RENIDLY_API_KEY; "" when neither. Never logged. */
export function settingKey(env) {
  const named = String(env[KEY_FILE_VAR] ?? "").trim() || "~/.app-secrets/renidly.key";
  const file = named.startsWith("~/") ? path.join(homedir(), named.slice(2)) : named;
  let key = "";
  try { key = readFileSync(file, "utf8").trim(); } catch { key = ""; }
  return key || String(env[KEY_VAR] ?? "").trim();
}

/** The key typed on the Connections screen, from the core's key store; "" when none or no database. */
async function typedKey(db) {
  if (!db) return "";
  const { providerKey } = await import("../../../server/app/adapters/providers/store.mjs");
  const k = await providerKey("renidly", async () => "", db);
  return k.from === "typed" && !k.error ? k.key : "";
}

export default async function create({ settings = null, env = process.env, db = null } = {}) {
  const recorded = settings == null;
  const base = String(env[BASE_VAR] || "").trim() || BASE;
  const fetch = recorded ? replayFetch(base) : undefined;
  const keyNow = async () => (recorded ? "recorded-replies" : keyFor({ typed: await typedKey(db), env: settingKey(env) }).key);
  /* the recorded replies cost nothing: the switch guards the provider only */
  const paidOff = () => !recorded && env[LIVE_VAR] !== "1";
  const get = async (route, query, key) => renidlyGet({ base, key: key ?? (await keyNow()), route, query, fetch });
  /* the cursor of each page after the first, by query: the provider pages by cursor, the contract by number */
  const cursors = new Map();

  async function searchOne(params, page) {
    const at = JSON.stringify(params);
    const cursor = page > 1 ? cursors.get(`${at}#${page}`) : null;
    if (page > 1 && !cursor) throw new ConnectorError("invalid", `page ${page} of this search was not reached yet: ask page ${page - 1} first`);
    const r = await get("/people/search", { ...params, limit: PAGE, ...(cursor ? { cursor } : {}) });
    if (!Array.isArray(r.data)) throw new ConnectorError("unavailable", "the people search answered without a list of people");
    const pg = r.pagination || {}, next = typeof pg.next_cursor === "string" && pg.next_cursor && pg.has_more === true && r.data.length ? pg.next_cursor : null;
    if (next) cursors.set(`${at}#${page + 1}`, next);
    return { rows: r.data, next: next ? page + 1 : null };
  }

  return {
    label: "Renidly",
    connect: {
      async test({ key } = {}) {
        const k = (typeof key === "string" && key.trim()) || (await keyNow());
        if (!k) return { state: "failed", reason: `no key: type the key here, or set ${KEY_VAR} on the server` };
        try {
          await get("/people/search", { title: NOBODY, limit: 1 }, k);
          return { state: "connected" };
        } catch (e) {
          return { state: "failed", reason: e instanceof ConnectorError ? e.message : "the test could not be made" };
        }
      },
    },
    async search({ sections = {}, keywords, page = 1 } = {}) {
      if (paidOff()) throw new ConnectorError("not-connected", SWITCH_OFF);
      const queries = queriesOf({ sections, keywords });
      if (queries.length > 1 && page > 1) throw new ConnectorError("invalid", "a search of several values per section has one page");
      const seen = new Set(), people = [];
      let next = null;
      for (const q of queries) {
        const r = await searchOne(q.params, page);
        if (queries.length === 1) next = r.next;
        for (const row of r.rows) {
          const p = toPerson(row);
          if (!p.id || seen.has(p.id)) continue;
          seen.add(p.id); people.push(p);
        }
      }
      return { people, total: null, next };
    },
    async getProfile({ id }) {
      if (typeof id !== "string" || !id.trim()) throw new ConnectorError("invalid", "an id is needed");
      if (paidOff()) throw new ConnectorError("not-connected", SWITCH_OFF);
      const r = await get("/people/profile", { id: id.trim() });
      if (!r.data || typeof r.data !== "object" || Array.isArray(r.data)) throw new ConnectorError("not-found");
      return toPerson(r.data);
    },
    async cost({ action }) {
      if (!Object.hasOwn(COSTS, action)) throw new ConnectorError("invalid", "this people search offers search and profile");
      return { amount: COSTS[action], unit: "credits" };
    },
  };
}
