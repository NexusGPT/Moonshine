/* The fixture people-search connector: invented people, held in memory. It accepts one value of each of the
   seven sections of "Select manually" (public/app/ui/lists.js) and answers the invented people for it. */
/** @import { PeopleSearchConnector } from "../../contracts/people-search.mjs" */

import { ConnectorError } from "../../errors.mjs";
import { SECTIONS } from "../../contracts/people-search.mjs";

const PEOPLE = [
  {
    id: "ps-1",
    name: "Saskia Ondervel",
    headline: "Invented planner",
    location: "Antwerp",
    url: null,
    positions: [{ title: "Planner", company: "Talmerei", from: "2020-03-01", to: null }],
    education: [{ school: "Invented school", degree: "Master", field: "Engineering" }],
    skills: ["planning", "scheduling"],
    languages: [{ name: "English", level: "Full professional" }]
  },
  {
    id: "ps-2",
    name: "Elric Mavendor",
    headline: "Invented cost engineer",
    location: "Brussels",
    url: null,
    positions: [],
    education: [],
    skills: ["cost control"],
    languages: []
  }
];
const one = (/** @type {string} */ id) => {
  const p = PEOPLE.find(x => x.id === id);
  if (!p) throw new ConnectorError("not-found");
  return p;
};

/** @type {PeopleSearchConnector} */
const connector = {
  label: "Fixture people search",
  connect: { test: async () => ({ state: "connected" }) },
  search: async ({ sections = {}, keywords, page } = { sections: {} }) => {
    if (page != null && !(typeof page === "number" && Number.isInteger(page) && page >= 1))
      throw new ConnectorError("invalid", "page must be a whole number from 1");
    for (const k of Object.keys(sections))
      if (!SECTIONS.includes(k)) throw new ConnectorError("invalid", `no section ${k}`);
    const people = keywords
      ? PEOPLE.filter(p => `${p.headline} ${p.skills.join(" ")}`.toLowerCase().includes(keywords.toLowerCase()))
      : PEOPLE;
    return { people, total: people.length, next: null };
  },
  getProfile: async ({ id }) => one(id),
  cost: async ({ action }) => ({ amount: action === "search" ? 0 : 1, unit: "credits" }),
  similar: async ({ id }) => ({ people: PEOPLE.filter(p => p.id !== one(id).id) })
};
export default connector;
