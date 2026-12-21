/* One People Data Labs person record -> the people-search contract's person (server/connectors/contracts/people-search.mjs
   rawPerson). Only the contract's fields are read: the private part of the record (gender, birth year and date, e-mails,
   phones, interests, the raw record) is never copied, so no answer of this connector carries it.
   From the seed's mapPerson (server/app/routes/v3/people-search.mjs), which kept that part; here it is dropped. */

const str = v => (typeof v === "string" && v.trim() ? v.trim() : null);
const nameOf = v => (typeof v === "string" ? str(v) : v && typeof v === "object" ? str(v.name) : null);
/** The vendor answers in lower case: each word gets its first letter upper case. */
export const titleCase = v => (v == null ? null : v.replace(/(^|[\s,(/])([a-z])/g, (_, a, b) => a + b.toUpperCase()));
/** A vendor date ("YYYY", "YYYY-MM" or "YYYY-MM-DD") as the contract's day; null when it is none of them. */
export function dayOf(v) {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(str(v) ?? "");
  return m ? `${m[1]}-${m[2] ?? "01"}-${m[3] ?? "01"}` : null;
}
const urlOf = v => {
  const s = str(v);
  return s ? (/^https?:\/\//.test(s) ? s : `https://${s}`) : null;
};
const joined = v => (Array.isArray(v) ? str(v.filter(x => typeof x === "string").join(", ")) : null);
const LEVELS = {
  1: "elementary",
  2: "limited working",
  3: "professional working",
  4: "full professional",
  5: "native or bilingual"
};

export function personOf(record) {
  const r = record && typeof record === "object" ? record : {};
  const title = titleCase(str(r.job_title)),
    company = titleCase(str(r.job_company_name));
  const exp = Array.isArray(r.experience) ? r.experience.filter(e => e && typeof e === "object") : [];
  return {
    id: String(r.id),
    name: titleCase(str(r.full_name)) ?? "No name",
    headline: str(r.headline) ?? (title && company ? `${title} at ${company}` : (title ?? company)),
    location: titleCase(str(r.location_name)),
    url: urlOf(r.linkedin_url),
    positions: exp
      .filter(e => nameOf(e.title))
      .map(e => ({
        title: titleCase(nameOf(e.title)),
        company: titleCase(nameOf(e.company)),
        from: dayOf(e.start_date),
        to: dayOf(e.end_date)
      })),
    education: (Array.isArray(r.education) ? r.education : [])
      .filter(e => nameOf(e?.school))
      .map(e => ({ school: titleCase(nameOf(e.school)), degree: joined(e.degrees), field: joined(e.majors) })),
    skills: (Array.isArray(r.skills) ? r.skills : []).map(nameOf).filter(Boolean),
    languages: (Array.isArray(r.languages) ? r.languages : [])
      .filter(l => nameOf(l))
      .map(l => ({ name: titleCase(nameOf(l)), level: LEVELS[l?.proficiency] ?? null }))
  };
}
