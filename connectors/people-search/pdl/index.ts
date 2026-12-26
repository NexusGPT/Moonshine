/* The People Data Labs people search (kind "people-search", name "pdl"). Contract: server/connectors/contracts/people-search.ts,
   guide docs/connectors/people-search.md. Moved from the seed's routes (server/app/routes/v3/people-search.ts and
   people-run.ts); the private part of a record (gender, birth date, e-mails, phones, the raw record) is dropped (lib/map.ts).

   create({ settings, env, db }) answers the connector. Loaded without settings (the kind's contract tests) it answers the recorded,
   invented replies of recorded/ (the in-process stand-in, lib/stand-in.ts); the server always loads it with its settings, so it
   calls the vendor, and a key is all it needs. Read from the environment:
     APP_PDL_KEY_FILE   the file of the server's key (default ~/.app-secrets/pdl.key, the key alone; the file the Connections
                        screen reads too), else
     APP_PDL_KEY        the server's key (a key typed on the Connections screen wins: keyFor of server/connectors/keys.ts)
     APP_PDL_BASE       the vendor's address (default https://api.peopledatalabs.com/v5; else only 127.0.0.1, for the stand-in)
     APP_PDL_PAGE_SIZE  people a page, 1 to 100 (default 100, the seed's PAGE_SIZE); the vendor bills one credit a person returned
   Functions:
     search({ sections, keywords, page, size })  the contract's; page 1 is one POST of the vendor's search; the next page is a text,
                                           "<people read>:<the vendor's scroll token>", so it goes on after a restart too.
                                           size: the room a run has left, never more is paid for. exclude is not used:
                                           the vendor's next page needs the very query of the first
     searchCriteria({ criteria, page, size })  the same pages for a need's criteria themselves, with what the vendor cannot search
     getProfile({ id })                    a person read by a search costs nothing more; any other is one GET of the vendor's
                                           enrich (one credit); unknown: not-found
     cost({ action })                      credits: a search at most one page, a profile 1
     run(input, { max })                   the pages of a search one after the other, up to max people (default 100, the seed's RUN_MAX_DEFAULT)
     plan(input)                           { notSearched: [{ section, value }] }: the values the vendor cannot search (no call)
     connect.test({ key? })                one search for a title nobody has, size 1 (free when nobody matches; the seed's key test) */

import { refuseWhenOff } from "../../_lib/paid-switch.ts";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { keyFor } from "../../../server/connectors/keys.ts";
import { isRecord, records } from "../../_lib/outside.ts";
import { typedNow } from "../../_lib/typed-now.ts";
import { criteriaPlanOf, planOf } from "./lib/query.ts";
import { personOf } from "./lib/map.ts";
import { answer } from "./lib/stand-in.ts";
import { baseOf, refusalOf, transportOf } from "./lib/client.ts";
import RECORDS from "./recorded/records.ts";

/* the mark of its logo, from peopledatalabs.com, in the first of its two colours */
const LOGO = {
  box: "0 -0.9 16 16",
  paths: [
    [
      "#6155f2",
      "M4.184 0.165C4.334 0.029 4.543 -0.027 4.743 0.013L11.843 1.436C11.972 1.461 12.09 1.526 12.18 1.62L15.331 4.934C15.42 5.027 15.477 5.145 15.494 5.271L15.995 9.077C16.024 9.298 15.927 9.514 15.747 9.646L15.71 9.671L11.437 12.342L11.398 13.345C11.387 13.622 11.187 13.855 10.913 13.919L9.63 14.218C9.38 14.276 9.117 14.182 8.967 13.977L6.638 10.793L4.78 9.789C4.776 9.787 4.771 9.784 4.767 9.781L2.997 8.769L1.455 8.457C1.22 8.409 1.031 8.236 0.971 8.007L0.02 4.369C-0.038 4.151 0.033 3.921 0.201 3.769L4.184 0.165ZM7.367 9.782L7.379 9.788C7.461 9.832 7.532 9.894 7.587 9.969L9.751 12.927L10.151 12.833L10.185 11.98L10.25 9.781L5.731 9.125L7.367 9.782ZM5.133 5.416L11.207 8.717C11.411 8.828 11.538 9.04 11.531 9.27L11.484 10.852L13.151 9.811L13.152 9.81L14.22 9.143L7.203 4.534L5.133 5.416ZM1.338 4.419L2.101 7.333L3.338 7.582L7.625 8.178L3.406 5.886C3.171 5.758 3.043 5.499 3.093 5.238L3.646 2.331L1.338 4.419ZM8.594 3.965L14.562 7.885L14.264 5.622L11.55 2.769L8.594 3.965ZM4.554 4.321L7.014 3.273L7.024 3.27L9.579 2.235L5.12 1.343L4.554 4.321Z"
    ]
  ]
};

export const KEY_VAR = "APP_PDL_KEY";
export const KEY_FILE_VAR = "APP_PDL_KEY_FILE";
export type SearchInput = import("../../../server/connectors/contracts/people-search.ts").SearchInput;
type CriteriaInput = import("../../../server/connectors/contracts/people-search.ts").CriteriaInput;
type JsonObject = import("../../../server/connectors/contracts/_shapes.ts").JsonObject;
export type Ask = import("./lib/client.ts").Ask;
/** The server's setting of the key: the file named by APP_PDL_KEY_FILE, else APP_PDL_KEY; "" when neither. Never logged. */
export function settingKey(env: Record<string, string | undefined>) {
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
/** A title nobody has: the key test finds no one, so it costs nothing (server/app/adapters/providers/check.ts). */
export const NOBODY = "app key test zq7x nobody";
const NO_KEY = `no key: type the key here, or set ${KEY_VAR} on the server`;
const SEEN_MAX = 5000;

export default function create({
  settings = null,
  env = process.env,
  db = null,
  typedKey = null
}: import("../../../server/connectors/contracts/_shapes.ts").Given = {}) {
  const recorded = settings == null;
  const keyNow = async () =>
    keyFor({ typed: await typedNow({ db, typedKey, env }, "people-search", "pdl"), env: settingKey(env) }).key;
  const pageSize = () => {
    const n = Number(env.APP_PDL_PAGE_SIZE);
    return Number.isInteger(n) && n >= 1 && n <= 100 ? n : PAGE_SIZE;
  };
  const seen: Map<
    string,
    Record<string, unknown>
  > = new Map(); /* id -> the vendor record a search answered (a profile of it costs nothing more) */
  const remember = (r: Record<string, unknown>) => {
    if (r.id == null) return;
    const id = String(r.id);
    seen.delete(id);
    seen.set(id, r);
    const [oldest] = seen.keys();
    if (seen.size > SEEN_MAX && oldest !== undefined) seen.delete(oldest);
  };

  /** One call: the vendor with the key, or the stand-in on the recorded replies. */
  async function call(req: Ask, withKey?: string): Promise<{ status: number; json: unknown }> {
    if (recorded) return answer(RECORDS, req);
    refuseWhenOff(env, "APP_PDL_LIVE");
    const k = withKey ?? (await keyNow());
    if (!k) throw new ConnectorError("not-connected", NO_KEY);
    return transportOf({ base: baseOf(env.APP_PDL_BASE), key: k })(req);
  }

  /** One page of a query, from its first page or the cursor the page before it named. */
  async function pageOf(query: JsonObject, page: SearchInput["page"] = 1, room?: number) {
    const [, before, token] = page === 1 ? [] : (/^(\d{1,9}):(.+)$/s.exec(String(page)) ?? []);
    if (page !== 1 && !token)
      throw new ConnectorError("invalid", "page is 1, or the next page the search before it named");
    const size = Math.min(pageSize(), room ?? PAGE_SIZE);
    const r = await call({
      method: "POST",
      path: "/person/search",
      body: { query, size, ...(token ? { scroll_token: token } : {}) }
    });
    if (r.status === 404) return { people: [], total: 0, next: null };
    if (r.status < 200 || r.status > 299) throw refusalOf(r.status, r.json);
    const json = isRecord(r.json) ? r.json : {};
    if (!Array.isArray(json.data))
      throw new ConnectorError("unavailable", "the people search answered without a list of people");
    const data = records(json.data).filter(x => x.id != null);
    data.forEach(remember);
    const total = typeof json.total === "number" && Number.isInteger(json.total) ? json.total : null;
    const scroll = typeof json.scroll_token === "string" ? json.scroll_token : "",
      read = Number(before ?? 0) + json.data.length,
      more = scroll && data.length > 0 && (total == null || read < total);
    return { people: data.map(personOf), total, next: more ? `${read}:${scroll}` : null };
  }

  const search = async ({ sections = {}, keywords, page, size }: Partial<SearchInput> = {}) =>
    pageOf(planOf({ sections, keywords }).query, page, size);
  async function searchCriteria({ criteria, page, size }: CriteriaInput) {
    const { query, notSearched } = criteriaPlanOf(criteria);
    return { ...(await pageOf(query, page, size)), notSearched };
  }

  async function getProfile({ id }: { id: string }) {
    const held = seen.get(id);
    if (held) return personOf(held);
    const r = await call({ method: "GET", path: "/person/enrich", query: { pdl_id: id } });
    if (r.status === 404) throw new ConnectorError("not-found");
    if (r.status < 200 || r.status > 299) throw refusalOf(r.status, r.json);
    const data = isRecord(r.json) ? r.json.data : null;
    if (!isRecord(data)) throw new ConnectorError("not-found");
    remember(data);
    return personOf(data);
  }

  async function run(input: Partial<SearchInput> = {}, { max = RUN_MAX } = {}) {
    const people: import("../../../server/connectors/contracts/people-search.ts").RawPerson[] = [];
    const at: { page: SearchInput["page"] | null; total: number | null } = { page: 1, total: null };
    let pages = 0;
    while (at.page && people.length < max) {
      const r = await search({ ...input, page: at.page });
      pages++;
      at.total = r.total;
      people.push(...r.people.slice(0, max - people.length));
      at.page = r.next;
    }
    return { people, total: at.total, pages };
  }

  const connect = {
    async test({
      key: given
    }: {
      key?: string;
    } = {}): Promise<import("../../../server/connectors/contracts/_shapes.ts").ConnectTestOutput> {
      if (recorded) return { state: "connected" };
      const k = given?.trim() || (await keyNow());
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
        if ((r.status >= 200 && r.status < 300) || r.status === 404 || r.status === 402) return { state: "connected" };
        return { state: "failed", reason: refusalOf(r.status, r.json).message };
      } catch (e) {
        return { state: "failed", reason: e instanceof ConnectorError ? e.message : "the test failed" };
      }
    }
  };

  const connector = {
    label: recorded ? "People Data Labs (recorded replies)" : "People Data Labs",
    logo: LOGO,
    connect,
    employerKinds: true,
    search,
    searchCriteria,
    getProfile,
    cost: async ({ action }) => ({
      amount: action === "search" ? pageSize() : action === "profile" ? 1 : 0,
      unit: "credits"
    }),
    run,
    plan: ({ sections = {}, keywords } = {}) => ({ notSearched: planOf({ sections, keywords }).notSearched })
  } satisfies import("../../../server/connectors/contracts/people-search.ts").PeopleSearchConnector & {
    run: typeof run;
    plan: (asked?: Partial<SearchInput>) => object;
  };
  return connector;
}
