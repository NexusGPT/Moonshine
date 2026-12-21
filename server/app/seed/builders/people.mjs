/* People of the test states: the 12 invented people of C2/C3 (journeys/fixtures/app/
   people-search-contract-manager.json) converted to the contract's `person` shape, and invented people a
   state adds. The fixture is not in that shape: education is a list of objects (here one text line
   per study, the LinkedIn adapter's own form "School · Degree, Field · 2008-2013"), `notice` is
   missing (null here), `publicIdentifier` and `profilePicture` are dropped. */

import { row } from "../rows.mjs";
/* One study line, "School · Degree, Field · 2010-2014": the seed read it from its LinkedIn data adapter, which Moonshine
   leaves out (outside service, exclude class 5); the same few lines live here. */
const text = v => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const year = d => (Number.isInteger(d?.year) && d.year > 0 ? String(d.year) : null);
function studyLine(e) {
  const course = [text(e?.degree), text(e?.fieldOfStudy)].filter(Boolean).join(", ");
  const from = year(e?.start),
    to = year(e?.end);
  const years = from && to ? `${from}-${to}` : (from ?? to);
  return [text(e?.schoolName), course || null, years].filter(Boolean).join(" · ");
}
import { fixture } from "./fixtures.mjs";

/** The fixture person as a contract person (wire object, not yet a row). */
export function toPerson(f) {
  return {
    id: f.id,
    firstName: f.firstName,
    lastName: f.lastName,
    headline: f.headline ?? null,
    location: f.location ? { city: f.location.city ?? null, country: f.location.country ?? null } : null,
    profileUrl: f.profileUrl ?? null,
    languages: (f.languages ?? []).map(l => ({ name: l.name, level: l.level ?? null })),
    experiences: (f.experiences ?? []).map(e => ({
      title: e.title,
      company: e.company,
      location: e.location ?? null,
      startDate: e.startDate ?? null,
      endDate: e.endDate ?? null,
      description: e.description ?? null
    })),
    education: (f.education ?? [])
      .map(e =>
        studyLine({ schoolName: e.school, degree: e.degree, fieldOfStudy: e.field ?? null, start: e.start, end: e.end })
      )
      .filter(Boolean),
    notice: null,
    fetchedAt: f.fetchedAt,
    sample: true
  };
}

/** The 12 people of C2/C3 in file order. */
export const castPeople = () => fixture("people-search-contract-manager.json").people.map(toPerson);

/** Ids of the cast by short name. */
export const P = {
  matheo: "test-person-01",
  zoe: "test-person-02",
  ines: "test-person-03",
  pieterJan: "test-person-04",
  aurelie: "test-person-05",
  casper: "test-person-06",
  marthe: "test-person-07",
  silvan: "test-person-08",
  delphine: "test-person-09",
  tibo: "test-person-10",
  noor: "test-person-11",
  lucien: "test-person-12"
};

export const personRows = people => people.map(p => row("person", p));

/** An invented person with a short profile. */
export function invented({
  id,
  firstName,
  lastName,
  headline,
  company,
  title,
  city = "Brussels",
  languages = ["French", "English"],
  fetchedAt
}) {
  return {
    id,
    firstName,
    lastName,
    headline,
    location: { city, country: "Belgium" },
    profileUrl: null,
    languages: languages.map(name => ({ name, level: "professional" })),
    experiences: [
      { title, company, location: `${city}, Belgium`, startDate: "2020-01", endDate: null, description: null }
    ],
    education: [],
    notice: null,
    fetchedAt,
    sample: true
  };
}
