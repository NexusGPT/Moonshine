/* One People Data Labs person record -> the people-search contract's person (server/connectors/contracts/people-search.ts
   rawPerson). Only the contract's fields are read: the private part of the record (gender, birth year and date, e-mails,
   phones, interests, the raw record) is never copied, so no answer of this connector carries it.
   From the seed's mapPerson (server/app/routes/v3/people-search.ts), which kept that part; here it is dropped. */

import { isRecord, records } from "../../../_lib/outside.ts";

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const nameOf = (v: unknown) => str(isRecord(v) ? v.name : v);
/** The vendor answers in lower case: each word gets its first letter upper case. */
const capitals = (v: string) => v.replace(/(^|[\s,(/])([a-z])/g, (_, a, b) => a + b.toUpperCase());
export const titleCase = (v: string | null) => (v == null ? null : capitals(v));
/** A vendor date ("YYYY", "YYYY-MM" or "YYYY-MM-DD") as the contract's day; null when it is none of them. */
export function dayOf(v: unknown) {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(str(v) ?? "");
  return m ? `${m[1]}-${m[2] ?? "01"}-${m[3] ?? "01"}` : null;
}
const urlOf = (v: unknown) => {
  const s = str(v);
  return s ? (/^https?:\/\//.test(s) ? s : `https://${s}`) : null;
};
const joined = (v: unknown) => (Array.isArray(v) ? str(v.filter(x => typeof x === "string").join(", ")) : null);
const LEVELS: Record<string, string> = {
  1: "elementary",
  2: "limited working",
  3: "professional working",
  4: "full professional",
  5: "native or bilingual"
};

export function personOf(
  record: unknown
): import("../../../../server/connectors/contracts/people-search.ts").RawPerson {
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
