/* Sample applications: the two events of the cast C9 (journeys/fixtures/app/application-events.json),
   held here as well (the hosted image has no journeys/), each with its invented person and its source.
   Seniority by signed choice 6: Senior from 10 years, Medior from 5, else Junior. */

import { row } from "../rows.mjs";

export const APPLICATIONS = [
  {
    id: "app-evt-01",
    personId: "person-app-elise",
    firstName: "Elise",
    lastName: "Vanhoutte",
    source: "website form",
    unit: "Projects unit",
    yearsExperience: 11,
    arrivedAt: "2026-12-02T08:12:00Z",
    headline: "Contract Manager, rail and energy projects"
  },
  {
    id: "app-evt-02",
    personId: "person-app-baptiste",
    firstName: "Baptiste",
    lastName: "Kerckhove",
    source: "LinkedIn job post",
    unit: "Finance unit",
    yearsExperience: 5,
    arrivedAt: "2026-12-02T08:40:00Z",
    headline: "Financial controller"
  }
];

export const seniorityOf = (/** @type {number} */ years) => (years >= 10 ? "Senior" : years >= 5 ? "Medior" : "Junior");

export function sampleApplications() {
  return APPLICATIONS.flatMap(a => [
    row("person", {
      id: a.personId,
      firstName: a.firstName,
      lastName: a.lastName,
      headline: a.headline,
      location: { city: "Brussels", country: "Belgium" },
      profileUrl: null,
      languages: [],
      experiences: [],
      education: [],
      notice: null,
      fetchedAt: a.arrivedAt,
      sample: true
    }),
    row("source", {
      id: `src-${a.id}`,
      personId: a.personId,
      threadId: null,
      kind: a.source,
      detail: `application ${a.id}`,
      at: a.arrivedAt,
      sample: true
    }),
    row("application", {
      id: a.id,
      personId: a.personId,
      unit: a.unit,
      yearsExperience: a.yearsExperience,
      seniority: seniorityOf(a.yearsExperience),
      source: a.source,
      arrivedAt: a.arrivedAt,
      taken: null,
      sample: true
    })
  ]);
}
