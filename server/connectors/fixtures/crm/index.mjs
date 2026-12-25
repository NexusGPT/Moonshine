/* The fixture CRM connector: invented data only, held in memory. Every core lane tests against it; it is the
   smallest connector that passes the CRM contract (pnpm run test:connector crm fixture). */
/** @import { CrmConnector, Need } from "../../contracts/crm.ts" */

import { ConnectorError } from "../../errors.ts";

/** @type {Need[]} */
const NEEDS = [
  {
    id: "need-1",
    title: "Invented planner",
    client: { id: "client-1", name: "Brivane" },
    state: "open",
    openedOn: "2026-11-02",
    owner: "Ysolde Vantreck",
    description: "Invented need for the contract tests."
  },
  {
    id: "need-2",
    title: "Invented site engineer",
    client: { id: "client-2", name: "Lumenhal" },
    state: "won",
    openedOn: "2026-10-14",
    owner: "Corwin Halbeck",
    description: null
  }
];
/** A person of the fixture CRM; the gender and the birth date are kept only to prove the copy leaves them out.
    @typedef {{ id: string, name: string, headline: string | null, email: string | null, location: string | null, skills: string[],
      positions: { title: string, company: string, from: string, to: string | null }[], history: { at: string, kind: string, text: string }[],
      noEmail?: boolean | null, noCalls?: boolean | null, gender?: string, birthDate?: string }} FixturePerson */
/** @type {FixturePerson[]} */
const PEOPLE = [
  {
    id: "person-1",
    name: "Neliah Brustor",
    headline: "Planner",
    email: "neliah.brustor@example.test",
    location: "Ghent",
    skills: ["planning"],
    positions: [{ title: "Planner", company: "Ostrelle", from: "2021-01-01", to: null }],
    history: [{ at: "2026-11-03T09:00", kind: "note", text: "Invented note." }]
  },
  {
    id: "person-2",
    name: "Tobiah Quellmar",
    headline: "Site engineer",
    email: null,
    location: null,
    skills: [],
    positions: [],
    history: []
  }
];
const CLIENTS = [
  { id: "client-1", name: "Brivane", site: null, own: true },
  { id: "client-2", name: "Lumenhal", site: null, own: false }
];
/* Two invented groups: the first holds one person, the second nobody. */
/** @type {{ id: string, label: string, people: string[] }[]} */
const GROUPS = [
  { id: "group-1", label: "Candidates", people: ["person-2"] },
  { id: "group-2", label: "Newsletter", people: [] }
];
/* Two invented saved views: views() answers their id and label, viewPeople({ id }) the people each holds. */
/** @type {{ id: string, label: string, test: (p: (typeof PEOPLE)[number]) => boolean }[]} */
const VIEWS = [
  { id: "all-people", label: "All people", test: () => true },
  { id: "my-people", label: "My people", test: p => p.history.length > 0 }
];
/** @template T @param {T[]} items */
const page = items => ({ items, next: null });
/** @template {{ id: string }} T @param {T[]} list @param {string} id */
const one = (list, id) => {
  const r = list.find(x => x.id === id);
  if (!r) throw new ConnectorError("not-found");
  return r;
};

/** A fixture CRM made with its own people, paged: { connector, people } (the list can be changed between two calls).
    pageSize: the lines of one page of listPeople (the cursor `after` is the offset, as text); failPage: a page number (1, 2...)
    whose listPeople throws, or null; failWith: what it throws, "unavailable" when not given. The clients and needs are the fixture's own. */
/** @param {{ people?: FixturePerson[], pageSize?: number, failPage?: number | null,
    failWith?: { code: import("../../errors.ts").ErrorCode, retryAfter?: number, missing?: string[] } }} [opts] */
export function createFixtureCrm({
  people = PEOPLE,
  pageSize = 2,
  failPage = null,
  failWith = { code: "unavailable" }
} = {}) {
  const held = { people: people.slice(), failPage, failWith };
  const paged = (/** @type {(typeof PEOPLE)[number][]} */ list, /** @type {string | undefined} */ after) => {
    const from = after ? Number(after) : 0,
      to = from + pageSize;
    if (held.failPage && from / pageSize + 1 === held.failPage)
      throw Object.assign(new ConnectorError(held.failWith.code), held.failWith);
    return { items: list.slice(from, to), next: to < list.length ? String(to) : null };
  };
  /** @type {CrmConnector} */
  const connector = {
    label: "Fixture CRM, paged",
    connect: { test: async () => ({ state: "connected" }) },
    listNeeds: async ({ state = "open" } = {}) => page(NEEDS.filter(n => state === "all" || n.state === "open")),
    getNeed: async ({ id }) => one(NEEDS, id),
    listPeople: async ({ after } = {}) => paged(held.people, after),
    getPerson: async ({ id }) => one(held.people, id),
    listClients: async () => page(CLIENTS)
  };
  return { connector, held };
}

/** @type {CrmConnector} */
const connector = {
  label: "Fixture CRM",
  connect: {
    test: async ({ key } = {}) =>
      key === "wrong" ? { state: "failed", reason: "the key was refused" } : { state: "connected" }
  },
  listNeeds: async ({ state = "open" } = {}) => page(NEEDS.filter(n => state === "all" || n.state === "open")),
  getNeed: async ({ id }) => one(NEEDS, id),
  listPeople: async ({ query, group } = {}) => {
    const only = group ? one(GROUPS, group).people : null;
    return page(
      PEOPLE.filter(
        p => (!only || only.includes(p.id)) && (!query || p.name.toLowerCase().includes(query.toLowerCase()))
      )
    );
  },
  groups: async () =>
    GROUPS.map(({ id, label, people }) => ({ id, label, people: PEOPLE.filter(p => people.includes(p.id)).length })),
  getPerson: async ({ id }) => one(PEOPLE, id),
  listClients: async () => page(CLIENTS),
  views: async () => VIEWS.map(({ id, label }) => ({ id, label })),
  viewPeople: async ({ id } = { id: "" }) => page(PEOPLE.filter(one(VIEWS, id).test))
};
export default connector;
