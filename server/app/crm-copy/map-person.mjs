/* A CRM candidate or consultant (resource) to its row of crm_person. Keys: "candidate:<n>" and "resource:<n>" (adapters/crm/v3/ids.mjs).
   The list line (searchCandidates, searchResources) gives most columns. The full record (information + technical data) adds the
   managers, comments, summary, description, training and the complete lists of mails and phones.
   do_not_contact: the rule of adapters/crm/v3/map-person.mjs: a candidate whose state is DO_NOT_CONTACT_STATE. */

import { DO_NOT_CONTACT_STATE } from "../../../src/contracts/crm-connector.mjs";
import { at, attrsOf, idOf, text, int, isoTs, relId, plain, arr, texts } from "./common.mjs";

/** "first last" in lower case without accents. @param {string | null} first @param {string | null} last */
export const nameSearchOf = (first, last) => plain(`${first ?? ""} ${last ?? ""}`);

/** @typedef {import("./schema.mjs").PersonKind} PersonKind */

/** @param {Record<string, unknown>} a the attributes of a record */
const mailsOf = a => texts([a.email1, a.email2, a.email3]);
/** @param {Record<string, unknown>} a */
const phonesOf = a => texts([a.phone1, a.phone2, a.phone3]);
/** @param {Record<string, unknown>} a */
const linkedinOf = a => {
  const hit = arr(a.socialNetworks).find(s => /linkedin/i.test(String(at(s, "network") ?? "")) && text(at(s, "url")));
  return hit ? text(at(hit, "url")) : null;
};

/** @param {unknown} row a record of the CRM @param {PersonKind} kind */
export function mapPersonList(row, kind) {
  const a = attrsOf(row);
  const crmId = idOf(row);
  const first = text(a.firstName),
    last = text(a.lastName);
  const state = int(a.state);
  return {
    id: `${kind}:${crmId}`,
    kind,
    crm_id: crmId,
    first_name: first,
    last_name: last,
    title: text(a.title),
    town: text(a.town),
    country: text(a.country),
    state,
    type_of: int(a.typeOf),
    emails: mailsOf(a),
    phones: phonesOf(a),
    linkedin_url: linkedinOf(a),
    availability: text(a.availability),
    real_availability: text(a.realAvailability),
    experience: int(a.experience),
    skills: text(a.skills),
    tools: arr(a.tools),
    languages: arr(a.languages),
    diplomas: arr(a.diplomas),
    expertise_areas: arr(a.expertiseAreas),
    activity_areas: arr(a.activityAreas),
    mobility_areas: arr(a.mobilityAreas),
    source: a.source && typeof a.source === "object" ? a.source : null,
    evaluations: Array.isArray(a.evaluations) ? a.evaluations : null,
    do_not_contact: kind === "candidate" && state === DO_NOT_CONTACT_STATE,
    main_manager_id: relId(row, "mainManager"),
    agency_id: relId(row, "agency"),
    crm_created_at: isoTs(a.creationDate),
    crm_updated_at: isoTs(a.updateDate),
    raw_list: row,
    name_search: nameSearchOf(first, last)
  };
}

/** What the full record adds or refreshes. A column the record does not give is null: the update keeps the list's value for it.
    @param {unknown} info @param {unknown} tech @param {PersonKind} kind */
export function mapPersonDetail(info, tech, kind) {
  const a = attrsOf(info),
    t = attrsOf(tech);
  const crmId = idOf(info);
  return {
    id: `${kind}:${crmId}`,
    hr_manager_id: relId(info, "hrManager"),
    comments: text(a.informationComments),
    summary: text(t.summary),
    description: text(t.description),
    training: text(t.training),
    title: text(t.title) ?? text(a.title),
    town: text(a.town),
    country: text(a.country),
    state: int(a.state),
    type_of: int(a.typeOf),
    emails: mailsOf(a),
    phones: phonesOf(a),
    linkedin_url: linkedinOf(a),
    availability: text(a.availability),
    real_availability: text(a.realAvailability),
    experience: int(t.experience),
    skills: text(t.skills),
    tools: Array.isArray(t.tools) ? t.tools : null,
    languages: Array.isArray(t.languages) ? t.languages : null,
    diplomas: Array.isArray(t.diplomas) ? t.diplomas : null,
    expertise_areas: Array.isArray(t.expertiseAreas) ? t.expertiseAreas : null,
    activity_areas: Array.isArray(t.activityAreas) ? t.activityAreas : null,
    mobility_areas: Array.isArray(a.mobilityAreas) ? a.mobilityAreas : null,
    source: a.source && typeof a.source === "object" ? a.source : null,
    evaluations: Array.isArray(a.evaluations) ? a.evaluations : null,
    do_not_contact:
      kind === "candidate" && int(a.state) === DO_NOT_CONTACT_STATE
        ? true
        : kind === "candidate" && int(a.state) !== null
          ? false
          : null,
    raw_information: info,
    raw_technical: tech
  };
}
