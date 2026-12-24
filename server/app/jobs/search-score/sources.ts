/* Where the people of a search come from TONIGHT: two sample sources (the real people-data route is not built).
   - LinkedIn sample: the 12 invented people of the LinkedIn fixture, converted to the contract person by the
     seed part's `castPeople` (the hosted image has no journeys/ folder: there this source gives 0 people and
     logs why; the job goes on with the other source).
   - CRM sample: the consultants of the need's unit (`listBench`) and every past candidate
     (`listPastCandidates("")`) of the sample CRM adapter, as thin persons, id = the CRM record id.
   Without the sample agency (usecases/setup/start.ts) no invented person comes: the LinkedIn sample is left out, and the
   CRM too unless CRM_MODE is "real", where its people are the agency's own.
   Every person carries `sample: true` and a `source` kind. A profile's `key` is its person id. */

import { castPeople } from "../../seed/builders/people.ts";
import { createCrmPort, crmMode } from "../../../../src/contracts/crm-connector.ts";
import { sampleChosen } from "../../usecases/setup/start.ts";

import type { Database } from "../../db/database.ts";
import type { Person, CrmAdapter } from "../../../../src/contracts/types.ts";
/** A person of a search; `extraLines` are more facts for the judge, one per line. */
export type SearchPerson = Person & { extraLines?: string[] };
export type Profile = { key: string; person: SearchPerson; sourceKind: string; sourceDetail: string | null };

const LOG = "[app:search-job]";

export async function linkedinSample(): Promise<Profile[]> {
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
export function crmToProfile(
  b: {
    id: string;
    name: string;
    unit?: string | null;
    benchEnd?: string | null;
    lastInterview?: string | null;
    sample?: boolean;
  },
  kind: string,
  fetchedAt: string
): Profile {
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

export async function crmSample({
  db,
  unit,
  now
}: {
  db: Database;
  unit: string | null;
  now: () => Date;
}): Promise<Profile[]> {
  const crm: CrmAdapter = createCrmPort({ db }); // CRM_MODE: "sample" (default) or "real"
  const at = now().toISOString();
  const bench = unit ? await crm.listBench({ unit }) : [];
  const past = await crm.listPastCandidates({ text: "" });
  return [
    ...bench.map(b => crmToProfile(b, "consultant", at)),
    ...past.map(b => crmToProfile(b, "past candidate", at))
  ];
}

/** Both sources, LinkedIn first, one profile per key (the first seen wins); without the sample agency only a real CRM's own people. */
export async function samplePeople({
  db,
  unit,
  now
}: {
  db: Database;
  unit: string | null;
  now: () => Date;
}): Promise<Profile[]> {
  const chosen = await sampleChosen(db);
  const all = [
    ...(chosen ? await linkedinSample() : []),
    ...(chosen || crmMode() === "real" ? await crmSample({ db, unit, now }) : [])
  ];
  const seen = new Set();
  return all.filter(p => (seen.has(p.key) ? false : (seen.add(p.key), true)));
}
