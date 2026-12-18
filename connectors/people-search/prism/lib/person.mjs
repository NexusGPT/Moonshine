/* A person of the service (a search result or a refreshed profile) -> the contract's person (rawPerson of
   server/connectors/contracts/people-search.mjs). An allow-list: only id, name, headline, location, the profile address,
   experience, education, skills and languages are read, so the picture address, the e-mail, the match score and reason,
   the intent band, the feedback and any field the service adds later are dropped here, before anything is kept or stored.
   A language's level is read from language_details for a language the profile lists (declared), in the words the person
   screens show (LEVEL below); null when the profile declares none.
   Pure: no network, no log. */

import { protectedPaths } from "../../../../server/connectors/protected.mjs";

const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
const objs = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object" && !Array.isArray(x)) : []);

/** The service's date "YYYY-MM" or "YYYY" -> the contract's day "YYYY-MM-01" ("YYYY-01-01" with no month); else null. */
export function dateOf(v) {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(str(v) ?? "");
  if (!m) return null;
  const month = m[2] && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? m[2] : "01";
  return `${m[1]}-${month}-01`;
}
/** The service's language levels -> the level words of the person screens (public/app/ui/screen-person.js and screen-profile.js LV). */
export const LEVEL = Object.freeze({ elementary: "ELEMENTARY", limited_working: "LIMITED_WORKING", professional_working: "PROFESSIONAL_WORKING", full_professional: "FULL_PROFESSIONAL", native: "NATIVE_OR_BILINGUAL" });
const linkOf = (v) => { const u = str(v); return u && /^https?:\/\//i.test(u) ? u.replace(/^http:/i, "https:") : null; };

export function toPerson(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const levels = new Map(objs(r.language_details).filter((l) => l.declared === true && str(l.language) && Object.hasOwn(LEVEL, l.level)).map((l) => [str(l.language).toLowerCase(), LEVEL[l.level]]));
  const p = {
    id: str(r.id),
    name: str(r.name) || "(no name)",
    headline: str(r.headline),
    location: str(r.location),
    url: linkOf(r.linkedin_url),
    positions: objs(r.experience).filter((e) => str(e.title)).map((e) => ({ title: str(e.title), company: str(e.company), from: dateOf(e.start_date), to: dateOf(e.end_date) })),
    education: objs(r.education).filter((e) => str(e.school)).map((e) => ({ school: str(e.school), degree: str(e.degree), field: str(e.field) })),
    skills: (Array.isArray(r.skills) ? r.skills : []).map(str).filter(Boolean),
    languages: (Array.isArray(r.languages) ? r.languages : []).map(str).filter(Boolean).map((name) => ({ name, level: levels.get(name.toLowerCase()) ?? null })),
  };
  /* the allow-list above reads no protected field; this line keeps it so if a later edit adds one */
  if (protectedPaths(p).length) throw new Error("toPerson kept a protected field");
  return p;
}
