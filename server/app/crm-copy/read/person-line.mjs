/* A line of the copy as a PersonLine (the names of adapters/crm/v3/map-person.mjs `toPersonLine`, so X.crm.toPerson of the browser keeps working).
   A line never holds a mail or a phone: they are not even selected by the list queries (LINE_COLUMNS). */

import {
  CANDIDATE_STATE,
  RESOURCE_STATE,
  AVAILABILITY,
  NOT_STATED,
  coded
} from "../../../../src/contracts/crm-connector.mjs";
import { experienceOf, skillsOf } from "../../../../src/contracts/crm-connector.mjs";
import { text, isoDay } from "../../../../src/contracts/crm-connector.mjs";
import { at } from "../common.mjs";
import { fullName, dayOf, personRef } from "./common.mjs";
import { linkedinOf } from "../person-linkedin.mjs"; /* lane person-linkedin: CRM's own link, else the one read from the person's files */

/** The columns a list query selects (`p` is the table). No mail, no phone, no raw record. */
export const LINE_COLUMNS = `p.id, p.kind, p.first_name, p.last_name, p.title, p.town, p.country, p.state, p.experience, p.skills, p.tools, p.languages, p.do_not_contact,
  p.linkedin_url, p.availability, p.real_availability, p.main_manager_id, p.crm_created_at, p.crm_updated_at, p.removed_at`;

/** The columns of LINE_COLUMNS, and the kept file link when the statement looked it up.
    @typedef {Pick<import("../schema.mjs").PersonRow, "id" | "kind" | "firstName" | "lastName" | "title" | "town" | "country" | "state" | "experience" | "skills" | "tools" | "languages" | "doNotContact" | "linkedinUrl" | "availability" | "realAvailability" | "mainManagerId" | "crmCreatedAt" | "crmUpdatedAt" | "removedAt"> & { linkedinFile?: string | null }} LineRow */

/** "first L." @param {string | null} first @param {string | null} last @param {string | null} name */
const shortOf = (first, last, name) => (first ? (last ? `${first} ${last[0]}.` : first) : name);

/** The availability: a consultant's `real_availability`, else `availability`, as a day when it is one; a candidate's is a label of the list.
    @param {LineRow} r */
function availabilityOf(r) {
  if (r.kind === "resource")
    return isoDay(r.realAvailability) ?? text(r.realAvailability) ?? isoDay(r.availability) ?? text(r.availability);
  const code =
    r.availability === null || r.availability === undefined || r.availability === "" ? null : Number(r.availability);
  return code === null || !Number.isFinite(code) || code === NOT_STATED ? null : (AVAILABILITY[code] ?? null);
}

/** PersonLine of a row of crm_person (camel-cased by the database layer); `names` is the Map of manager names.
    @param {LineRow} r @param {import("./common.mjs").Names} names */
export function personLine(r, names) {
  const first = text(r.firstName),
    last = text(r.lastName),
    name = fullName(first, last);
  const state = coded(r.kind === "candidate" ? CANDIDATE_STATE : RESOURCE_STATE, r.state);
  return {
    id: r.id,
    kind: r.kind === "candidate" ? "candidate" : "consultant",
    name,
    short: shortOf(first, last, name),
    title: text(r.title),
    city: text(r.town),
    country: text(r.country),
    experience: experienceOf(r.experience),
    skills: skillsOf({ skills: r.skills, tools: r.tools }),
    languages: (Array.isArray(r.languages) ? r.languages : []).map(l => text(at(l, "language"))).filter(Boolean),
    state,
    doNotContact: Boolean(r.doNotContact),
    availability: availabilityOf(r),
    ...linkedinOf(
      text(r.linkedinUrl),
      r.linkedinFile
    ) /* linkedin, linkedinFrom: "crm" | "file" | null (`linkedinFile`: person-linkedin.mjs withFileLink) */,
    since: dayOf(r.crmCreatedAt),
    owner: personRef(names, r.mainManagerId),
    updatedAt: r.crmUpdatedAt ?? null,
    removedAt: r.removedAt ?? null
  };
}
