/* Where the people of a search come from TONIGHT: two sample sources (the real people-data route is not built).
   - LinkedIn sample: the 12 invented people of the LinkedIn fixture, converted to the contract person by the
     seed part's `castPeople` (the hosted image has no journeys/ folder: there this source gives 0 people and
     logs why; the job goes on with the other source).
   - CRM sample: the consultants of the need's unit (`listBench`) and every past candidate
     (`listPastCandidates("")`) of the sample CRM adapter, as thin persons, id = the CRM record id.
   Every person carries `sample: true` and a `source` kind. A profile's `key` is its person id. */

import { castPeople } from "../../seed/builders/people.mjs";
import { createCrmPort } from "../../../../src/contracts/crm-connector.mjs";

/** @import { Database } from "../../db/database.mjs" */
/** @import { Person, CrmAdapter } from "../../../../src/contracts/types.ts" */
/** A person of a search; `extraLines` are more facts for the judge, one per line.
    @typedef {Person & { extraLines?: string[] }} SearchPerson
    A person a source found, with the source's kind and detail; `key` is the person id.
    @typedef {{ key: string, person: SearchPerson, sourceKind: string, sourceDetail: string | null }} Profile */

const LOG = "[app:search-job]";

/** @returns {Promise<Profile[]>} */
export async function linkedinSample() {
  try {
    return castPeople().map(person => ({
      key: person.id,
      person: { ...person, sample: true },
      sourceKind: "campaign search",
      sourceDetail: "LinkedIn sample"
    }));
  } catch (e) {
    console.error(
      `${LOG} the LinkedIn sample source is not readable here (${e instanceof Error ? e.message : e}); it gives 0 people`
    );
    return [];
  }
}

/** A CRM person as a thin contract person: name split at the first space, no job history. */
/** @param {{ id: string, name: string, unit?: string | null, benchEnd?: string | null, lastInterview?: string | null, sample?: boolean }} b
    @param {string} kind @param {string} fetchedAt @returns {Profile} */
export function crmToProfile(b, kind, fetchedAt) {
  const name = b.name.trim();
  const cut = name.indexOf(" ");
  const firstName = cut > 0 ? name.slice(0, cut) : name;
  const lastName = cut > 0 ? name.slice(cut + 1) : "";
  const headline =
    kind === "consultant"
      ? `Consultant on the CRM bench${b.unit ? `, unit ${b.unit}` : ""}${b.benchEnd ? `, free from ${b.benchEnd}` : ""}`
      : `Past candidate in CRM${b.lastInterview ? `, last interview ${b.lastInterview}` : ""}`;
  return {
    key: b.id,
    person: {
      id: b.id,
      firstName,
      lastName,
      headline,
      location: null,
      profileUrl: null,
      languages: [],
      experiences: [],
      education: [],
      notice: null,
      fetchedAt,
      sample: b.sample !== false
    },
    sourceKind: "CRM",
    sourceDetail: kind === "consultant" ? "CRM bench" : "CRM past candidate"
  };
}

/** @param {{ db: Database, unit: string | null, now: () => Date }} args @returns {Promise<Profile[]>} */
export async function crmSample({ db, unit, now }) {
  /** @type {CrmAdapter} */
  const crm = createCrmPort({ db }); // CRM_MODE: "sample" (default) or "real"
  const at = now().toISOString();
  const bench = unit ? await crm.listBench({ unit }) : [];
  const past = await crm.listPastCandidates({ text: "" });
  return [
    ...bench.map(b => crmToProfile(b, "consultant", at)),
    ...past.map(b => crmToProfile(b, "past candidate", at))
  ];
}

/** Both sources, LinkedIn first, one profile per key (the first seen wins).
    @param {{ db: Database, unit: string | null, now: () => Date }} args @returns {Promise<Profile[]>} */
export async function samplePeople({ db, unit, now }) {
  const all = [...(await linkedinSample()), ...(await crmSample({ db, unit, now }))];
  const seen = new Set();
  return all.filter(p => (seen.has(p.key) ? false : (seen.add(p.key), true)));
}
