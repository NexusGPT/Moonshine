/* The fixture CRM connector: invented data only, held in memory. Every core lane tests against it; it is the
   smallest connector that passes the CRM contract (npm run test:connector -- crm fixture). */

import { ConnectorError } from "../../errors.mjs";

const NEEDS = [
  { id: "need-1", title: "Invented planner", client: { id: "client-1", name: "Brivane" }, state: "open", openedOn: "2026-11-02", owner: "Ysolde Vantreck", description: "Invented need for the contract tests." },
  { id: "need-2", title: "Invented site engineer", client: { id: "client-2", name: "Lumenhal" }, state: "won", openedOn: "2026-10-14", owner: "Corwin Halbeck", description: null },
];
const PEOPLE = [
  { id: "person-1", name: "Neliah Brustor", headline: "Planner", email: "neliah.brustor@example.test", location: "Ghent", skills: ["planning"], positions: [{ title: "Planner", company: "Ostrelle", from: "2021-01-01", to: null }], history: [{ at: "2026-11-03T09:00", kind: "note", text: "Invented note." }] },
  { id: "person-2", name: "Tobiah Quellmar", headline: "Site engineer", email: null, location: null, skills: [], positions: [], history: [] },
];
const CLIENTS = [
  { id: "client-1", name: "Brivane", site: null, own: true },
  { id: "client-2", name: "Lumenhal", site: null, own: false },
];
/* Two invented saved views: views() answers their id and label, viewPeople({ id }) the people each holds. */
const VIEWS = [
  { id: "all-people", label: "All people", test: () => true },
  { id: "my-people", label: "My people", test: (p) => p.history.length > 0 },
];
const page = (items) => ({ items, next: null });
const one = (list, id) => { const r = list.find((x) => x.id === id); if (!r) throw new ConnectorError("not-found"); return r; };

export default {
  label: "Fixture CRM",
  connect: { test: async ({ key } = {}) => (key === "wrong" ? { state: "failed", reason: "the key was refused" } : { state: "connected" }) },
  listNeeds: async ({ state = "open" } = {}) => page(NEEDS.filter((n) => state === "all" || n.state === "open")),
  getNeed: async ({ id }) => one(NEEDS, id),
  listPeople: async ({ query } = {}) => page(PEOPLE.filter((p) => !query || p.name.toLowerCase().includes(query.toLowerCase()))),
  getPerson: async ({ id }) => one(PEOPLE, id),
  listClients: async () => page(CLIENTS),
  views: async () => VIEWS.map(({ id, label }) => ({ id, label })),
  viewPeople: async ({ id } = {}) => page(PEOPLE.filter(one(VIEWS, id).test)),
};
