/* A person of the service (a search result or a refreshed profile) -> the contract's person (rawPerson of
   server/connectors/contracts/people-search.mjs). An allow-list: only id, name, headline, summary, location, the profile and
   picture addresses (photo_url: photoOf below), the total years, experience with its descriptions, education, skills, languages
   and the search's own judgment (match_score, match_reason, and the requirements and preferences it checked, as fit) are read, so
   the e-mail, the intent band, the feedback and any field the service adds later are dropped here, before anything is kept or
   stored. A text longer than the contract's LIMITS is cut to them.
   A language's level is read from language_details for a language the profile lists (declared), in the words the person
   screens show (LEVEL below); null when the profile declares none.
   Pure: no network, no log. */

import { protectedPaths } from "../../../../server/connectors/protected.mjs";
import { LIMITS, VERDICTS, rawPerson } from "../../../../server/connectors/contracts/people-search.mjs";

const str = v => (typeof v === "string" && v.trim() ? v.trim() : null);
const objs = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object" && !Array.isArray(x)) : []);

/** The service's date "YYYY-MM" or "YYYY" -> the contract's day "YYYY-MM-01" ("YYYY-01-01" with no month); else null. */
export function dateOf(v) {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(str(v) ?? "");
  if (!m) return null;
  const month = m[2] && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? m[2] : "01";
  return `${m[1]}-${month}-01`;
}
/** The service's language levels -> the level words of the person screens (public/app/ui/screen-person.js and screen-profile.js LV). */
export const LEVEL = Object.freeze({
  elementary: "ELEMENTARY",
  limited_working: "LIMITED_WORKING",
  professional_working: "PROFESSIONAL_WORKING",
  full_professional: "FULL_PROFESSIONAL",
  native: "NATIVE_OR_BILINGUAL"
});
const linkOf = v => {
  const u = str(v);
  return u && /^https?:\/\//i.test(u) ? u.replace(/^http:/i, "https:") : null;
};
const upTo = (v, n) => {
  const t = str(v);
  return t && t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
/** v when it holds in the contract's own shape of the person's part k, else null. */
const held = (k, v) => (v != null && rawPerson.shape[k].safeParse(v).success ? v : null);
/** The picture of photo_url, only where the service keeps its photos: https on LinkedIn's image host (PHOTO_HOST, no other port), or
    on the host of the connector's base address (APP_PRISM_BASE, so a self-hosted base works) under its /photos/. Any other host, a
    look-alike, plain http or a user part in the address gives no picture. */
export const PHOTO_HOST = "media.licdn.com";
export function photoOf(v, base) {
  let u, b;
  try {
    u = new URL(str(v) ?? "");
    b = new URL(base);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const own = u.host === b.host && u.pathname.startsWith(`${b.pathname.replace(/\/+$/, "")}/photos/`);
  return (u.hostname === PHOTO_HOST && !u.port) || own ? held("picture", u.href) : null;
}
/** The service's requirements and preferences, each judged on the profile ({ requirement | preference, verdict, evidence }), as the
    contract's checks; a verdict word the contract does not know is left out. */
const checksOf = (rows, field) =>
  objs(rows)
    .filter(c => str(c[field]) && VERDICTS.includes(c.verdict))
    .map(c => ({
      field,
      label: upTo(c[field], LIMITS.label),
      verdict: c.verdict,
      evidence: upTo(c.evidence, LIMITS.evidence)
    }));
function fitOf(r) {
  const score = Number.isFinite(r.match_score) && r.match_score >= 0 && r.match_score <= 100 ? r.match_score : null,
    reason = upTo(r.match_reason, LIMITS.reason);
  const checks = [...checksOf(r.requirements, "requirement"), ...checksOf(r.preferences, "preference")].slice(
    0,
    LIMITS.checks
  );
  return score == null && reason == null && !checks.length ? null : { score, reason, checks };
}

/** base: the service's address the connector calls (index.mjs base), whose host may hold the photos. */
export function toPerson(raw, base) {
  const r = raw && typeof raw === "object" ? raw : {};
  const levels = new Map(
    objs(r.language_details)
      .filter(l => l.declared === true && str(l.language) && Object.hasOwn(LEVEL, l.level))
      .map(l => [str(l.language).toLowerCase(), LEVEL[l.level]])
  );
  const fit = fitOf(r);
  const p = {
    id: str(r.id),
    name: str(r.name) || "(no name)",
    headline: str(r.headline),
    location: str(r.location),
    url: linkOf(r.linkedin_url),
    positions: objs(r.experience)
      .filter(e => str(e.title))
      .map(e => ({
        title: str(e.title),
        company: str(e.company),
        from: dateOf(e.start_date),
        to: dateOf(e.end_date),
        ...(str(e.description) ? { description: upTo(e.description, LIMITS.description) } : {})
      })),
    education: objs(r.education)
      .filter(e => str(e.school))
      .map(e => ({ school: str(e.school), degree: str(e.degree), field: str(e.field) })),
    skills: (Array.isArray(r.skills) ? r.skills : []).map(str).filter(Boolean),
    languages: (Array.isArray(r.languages) ? r.languages : [])
      .map(str)
      .filter(Boolean)
      .map(name => ({ name, level: levels.get(name.toLowerCase()) ?? null })),
    ...(photoOf(r.photo_url, base) ? { picture: photoOf(r.photo_url, base) } : {}),
    ...(str(r.summary) ? { summary: upTo(r.summary, LIMITS.summary) } : {}),
    ...(held("totalYears", r.total_experience_years) != null ? { totalYears: r.total_experience_years } : {}),
    ...(fit ? { fit } : {})
  };
  /* the allow-list above reads no protected field; this line keeps it so if a later edit adds one */
  if (protectedPaths(p).length) throw new Error("toPerson kept a protected field");
  return p;
}
