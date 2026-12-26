/* A person of the service (a search result or a refreshed profile) -> the contract's person (rawPerson of
   server/connectors/contracts/people-search.ts). An allow-list: only id, name, headline, summary, location, the profile and
   picture addresses (photo_url: photoOf below), the total years, experience with its descriptions, education, skills, languages
   and the search's own judgment (match_score, match_reason, and the requirements and preferences it checked, as fit) are read, so
   the e-mail, the intent band, the feedback and any field the service adds later are dropped here, before anything is kept or
   stored. A text longer than the contract's LIMITS is cut to them.
   A language's level is read from language_details for a language the profile lists (declared), in the words the person
   screens show (LEVEL below); null when the profile declares none.
   Pure: no network, no log. */

import { isRecord, records } from "../../../_lib/outside.ts";
import { protectedPaths } from "../../../../server/connectors/protected.ts";
import { LIMITS, VERDICTS, fit, rawPerson } from "../../../../server/connectors/contracts/people-search.ts";

export type RawPerson = import("../../../../server/connectors/contracts/people-search.ts").RawPerson;
export type FitCheck = import("../../../../server/connectors/contracts/people-search.ts").FitCheck;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** The service's date "YYYY-MM" or "YYYY" -> the contract's day "YYYY-MM-01" ("YYYY-01-01" with no month); else null. */
export function dateOf(v: unknown) {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(str(v) ?? "");
  if (!m) return null;
  const month = m[2] && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? m[2] : "01";
  return `${m[1]}-${month}-01`;
}
/** The service's language levels -> the level words of the person screens (public/app/ui/screen-person.ts and screen-profile.ts LV). */
export const LEVEL: Readonly<Record<string, string>> = Object.freeze({
  elementary: "ELEMENTARY",
  limited_working: "LIMITED_WORKING",
  professional_working: "PROFESSIONAL_WORKING",
  full_professional: "FULL_PROFESSIONAL",
  native: "NATIVE_OR_BILINGUAL"
});
const linkOf = (v: unknown) => {
  const u = str(v);
  return u && /^https?:\/\//i.test(u) ? u.replace(/^http:/i, "https:") : null;
};
const upTo = (v: unknown, n: number) => {
  const t = str(v);
  return t && t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
/** v when it holds in the contract's own shape of a person's part, else null. */
const held = <T>(shape: import("zod").ZodType<T>, v: unknown) => (v != null ? (shape.safeParse(v).data ?? null) : null);
/** The picture of photo_url, only where the service keeps its photos: https on LinkedIn's image host (PHOTO_HOST, no other port), or
    on the host of the connector's base address (APP_PRISM_BASE, so a self-hosted base works) under its /photos/. Any other host, a
    look-alike, plain http or a user part in the address gives no picture. */
export const PHOTO_HOST = "media.licdn.com";
export function photoOf(v: unknown, base: string) {
  let u, b;
  try {
    u = new URL(str(v) ?? "");
    b = new URL(base);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const own = u.host === b.host && u.pathname.startsWith(`${b.pathname.replace(/\/+$/, "")}/photos/`);
  return (u.hostname === PHOTO_HOST && !u.port) || own ? held(rawPerson.shape.picture, u.href) : null;
}
/**
 * The service's requirements and preferences, each judged on the profile ({ requirement | preference, verdict, evidence }), as the
 * contract's checks; a verdict word the contract does not know is left out.
 */
const checksOf = (rows: unknown, field: FitCheck["field"]): FitCheck[] =>
  records(rows).flatMap(c => {
    const label = upTo(c[field], LIMITS.label),
      verdict = VERDICTS.find(x => x === c.verdict);
    return label && verdict ? [{ field, label, verdict, evidence: upTo(c.evidence, LIMITS.evidence) }] : [];
  });
function fitOf(r: Record<string, unknown>) {
  const score = held(fit.shape.score, r.match_score),
    reason = upTo(r.match_reason, LIMITS.reason);
  const checks = [...checksOf(r.requirements, "requirement"), ...checksOf(r.preferences, "preference")].slice(
    0,
    LIMITS.checks
  );
  return score == null && reason == null && !checks.length ? null : { score, reason, checks };
}

/** base: the service's address the connector calls (index.mjs base), whose host may hold the photos. */
export function toPerson(raw: unknown, base: string): RawPerson {
  const r = isRecord(raw) ? raw : {};
  const levels = new Map(
    records(r.language_details)
      .filter(l => l.declared === true && typeof l.level === "string" && Object.hasOwn(LEVEL, l.level))
      .flatMap(l => {
        const language = str(l.language);
        return language ? [[language.toLowerCase(), LEVEL[String(l.level)]]] : [];
      })
  );
  const judged = fitOf(r),
    picture = photoOf(r.photo_url, base),
    years = held(rawPerson.shape.totalYears, r.total_experience_years);
  const p = {
    id: str(r.id) ?? "",
    name: str(r.name) || "(no name)",
    headline: str(r.headline),
    location: str(r.location),
    url: linkOf(r.linkedin_url),
    positions: records(r.experience)
      .filter(e => str(e.title))
      .map(e => ({
        title: str(e.title) ?? "",
        company: str(e.company),
        from: dateOf(e.start_date),
        to: dateOf(e.end_date),
        ...(typeof e.is_current === "boolean" ? { current: e.is_current } : {}),
        ...(str(e.description) ? { description: upTo(e.description, LIMITS.description) } : {})
      })),
    education: records(r.education)
      .filter(e => str(e.school))
      .map(e => ({ school: str(e.school) ?? "", degree: str(e.degree), field: str(e.field) })),
    skills: (Array.isArray(r.skills) ? r.skills : []).map(str).filter(x => x !== null),
    languages: (Array.isArray(r.languages) ? r.languages : [])
      .map(str)
      .filter(x => x !== null)
      .map(name => ({ name, level: levels.get(name.toLowerCase()) ?? null })),
    ...(picture ? { picture } : {}),
    ...(str(r.summary) ? { summary: upTo(r.summary, LIMITS.summary) } : {}),
    ...(years != null ? { totalYears: years } : {}),
    ...(judged ? { fit: judged } : {})
  };
  /* the allow-list above reads no protected field; this line keeps it so if a later edit adds one */
  if (protectedPaths(p).length) throw new Error("toPerson kept a protected field");
  return p;
}
