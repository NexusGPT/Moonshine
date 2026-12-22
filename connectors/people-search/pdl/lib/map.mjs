/* One People Data Labs person record -> the people-search contract's person (server/connectors/contracts/people-search.mjs
   rawPerson). Only the contract's fields are read: the private part of the record (gender, birth year and date, e-mails,
   phones, interests, the raw record) is never copied, so no answer of this connector carries it.
   From the seed's mapPerson (server/app/routes/v3/people-search.mjs), which kept that part; here it is dropped. */

import { isRecord, records } from "../../../_lib/outside.mjs";

/** @param {unknown} v */
const str = v => (typeof v === "string" && v.trim() ? v.trim() : null);
/** @param {unknown} v */
const nameOf = v => str(isRecord(v) ? v.name : v);
/** The vendor answers in lower case: each word gets its first letter upper case. @param {string} v */
const capitals = v => v.replace(/(^|[\s,(/])([a-z])/g, (_, a, b) => a + b.toUpperCase());
/** @param {string | null} v */
export const titleCase = v => (v == null ? null : capitals(v));
/** A vendor date ("YYYY", "YYYY-MM" or "YYYY-MM-DD") as the contract's day; null when it is none of them. @param {unknown} v */
export function dayOf(v) {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(str(v) ?? "");
  return m ? `${m[1]}-${m[2] ?? "01"}-${m[3] ?? "01"}` : null;
}
/** @param {unknown} v */
const urlOf = v => {
  const s = str(v);
  return s ? (/^https?:\/\//.test(s) ? s : `https://${s}`) : null;
};
/** @param {unknown} v */
const joined = v => (Array.isArray(v) ? str(v.filter(x => typeof x === "string").join(", ")) : null);
/** @type {Record<string, string>} */
const LEVELS = {
  1: "elementary",
  2: "limited working",
  3: "professional working",
  4: "full professional",
  5: "native or bilingual"
};

/** @param {unknown} record @returns {import("../../../../server/connectors/contracts/people-search.mjs").RawPerson} */
export function personOf(record) {
  const r = isRecord(record) ? record : {};
  const title = titleCase(str(r.job_title)),
    company = titleCase(str(r.job_company_name));
  return {
    id: String(r.id),
    name: titleCase(str(r.full_name)) ?? "No name",
    headline: str(r.headline) ?? (title && company ? `${title} at ${company}` : (title ?? company)),
    location: titleCase(str(r.location_name)),
    url: urlOf(r.linkedin_url),
    positions: records(r.experience)
      .filter(e => nameOf(e.title))
      .map(e => ({
        title: titleCase(nameOf(e.title)) ?? "",
        company: titleCase(nameOf(e.company)),
        from: dayOf(e.start_date),
        to: dayOf(e.end_date)
      })),
    education: records(r.education)
      .filter(e => nameOf(e.school))
      .map(e => ({ school: titleCase(nameOf(e.school)) ?? "", degree: joined(e.degrees), field: joined(e.majors) })),
    skills: (Array.isArray(r.skills) ? r.skills : []).map(nameOf).filter(x => x !== null),
    languages: (Array.isArray(r.languages) ? r.languages : [])
      .filter(l => nameOf(l))
      .map(l => ({
        name: titleCase(nameOf(l)) ?? "",
        level: (isRecord(l) && LEVELS[String(l.proficiency)]) || null
      }))
  };
}
