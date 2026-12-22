/* One enriched record of the similar-people vendor (R53, R-047) -> the person record the people search gives the screens
   (mapPerson of server/app/routes/v3/people-search.mjs): the same keys, filled from this vendor's fields, plus `headline`,
   `level`, `from` (the id of the person it came from), `seed` (the id of the seed at the top of its chain) and `languageUnknown`.

   Built from an allow-list: a field this file does not name never reaches the record. So the record has no `gender`, `birthYear`, `birthDate` and no `raw` copy of the vendor record (mapPerson keeps `raw`;
   a raw copy here would carry the picture addresses). Dates are { year, month, day }. Both spellings are read (the tool's first); one
   person gives the same record from either.
   Pure: no network, no database, no log. */

/** A date as the vendor gives it. @typedef {{ year?: number | null, month?: number | null, day?: number | null }} VDate */
/** A position of the vendor's record, in either spelling of its fields.
    @typedef {{ title?: string, description?: string, location?: string, start?: VDate | null, end?: VDate | null,
      companyName?: string, organizationName?: string, companyIndustry?: string, organizationIndustry?: string,
      companyStaffCountRange?: string, organizationHeadcountRange?: string }} VPosition */
/** @typedef {{ schoolName?: string, degree?: string, fieldOfStudy?: string, start?: VDate | null, end?: VDate | null }} VSchool */
/** One enriched record of the vendor: only the fields this file reads.
    @typedef {{ entityId?: string, handle?: string, firstName?: string, lastName?: string, headline?: string, summary?: string,
      industry?: string | { name?: string }, geo?: { city?: string, country?: string, countryCode?: string, full?: string } | null,
      languages?: (string | { name?: string } | null)[], skills?: (string | { name?: string })[], fullPositions?: VPosition[],
      educations?: VSchool[], education?: VSchool[] }} VRecord */

/** The profile address built from a vendor handle. */
export const PROFILE_BASE = "https://www.linkedin.com/in/";

/** @param {unknown} v */
const str = v => (typeof v === "string" && v.trim() ? v.trim() : null);
/** @param {string | { name?: string } | null | undefined} v */
const nameOf = v => (typeof v === "string" ? str(v) : v && typeof v === "object" ? str(v.name) : null);
/** @param {(string | { name?: string } | null)[] | null | undefined} v */
const names = v => (Array.isArray(v) ? v.map(nameOf).filter(x => x != null) : []);
/** @template T @param {T[] | null | undefined} v @returns {T[]} */
const objs = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object" && !Array.isArray(x)) : []);
const int = (/** @type {number | null | undefined} */ v, /** @type {number} */ lo, /** @type {number} */ hi) =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null;
const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");
/** A position's employer, its industry and its size, in either spelling (the tool's, then the direct service's). */
/** @param {VPosition | null | undefined} p */
const companyOf = p => str(p?.companyName) ?? str(p?.organizationName);
/** @param {VPosition | null | undefined} p */
const industryOf = p => str(p?.companyIndustry) ?? str(p?.organizationIndustry);
/** @param {VPosition | null | undefined} p */
const sizeOf = p => str(p?.companyStaffCountRange) ?? str(p?.organizationHeadcountRange);
/** The schools of a record, in either spelling. */
/** @param {VRecord} r */
const schoolsOf = r => objs(Array.isArray(r.educations) ? r.educations : r.education);

/** A vendor date { year, month, day } -> "YYYY", "YYYY-MM" or "YYYY-MM-DD" (the people search's form); null with no year. */
/** @param {VDate | null | undefined} d */
export function dateOf(d) {
  if (!d || typeof d !== "object") return null;
  const y = int(d.year, 1900, 2100);
  if (y == null) return null;
  const m = int(d.month, 1, 12),
    dd = m == null ? null : int(d.day, 1, 31);
  return m == null ? String(y) : dd == null ? `${y}-${pad(m)}` : `${y}-${pad(m)}-${pad(dd)}`;
}
/** A position is current when it has no end year. */
/** @param {VPosition} p */
const isCurrent = p => dateOf(p.end) == null;

/** The person's place as the vendor gives it: { city, country, countryCode, full }, each a text or null. */
/** @param {VRecord | null | undefined} r */
export function placeOf(r) {
  const g = r && typeof r === "object" && r.geo && typeof r.geo === "object" ? r.geo : {};
  return { city: str(g.city), country: str(g.country), countryCode: str(g.countryCode), full: str(g.full) };
}
/** The person's languages as texts (an item is a text or an object with a `name`). */
/** @param {VRecord | null | undefined} r */
export const languagesOf = r => names(r && typeof r === "object" ? r.languages : null);

/** The profile address of a handle: a LinkedIn address given whole is kept (https), a bare handle is put after PROFILE_BASE. */
/** @param {unknown} handle */
export function profileAddress(handle) {
  const h = str(handle);
  if (!h) return null;
  if (/^(https?:\/\/)?([a-z]+\.)?linkedin\.com\/in\/[^\s/?#]+/i.test(h))
    return (/^https?:\/\//i.test(h) ? h : `https://${h}`).replace(/^http:/i, "https:");
  return /^[A-Za-z0-9_%.-]+$/.test(h) ? PROFILE_BASE + h : null;
}

/** Whole years from the earliest position start to `now`; null with no start. */
/** @param {VPosition[]} positions @param {Date | undefined} now */
export function yearsSince(positions, now) {
  const starts = positions
    .map(p => p.start)
    .flatMap(d => (d && int(d.year, 1900, 2100) != null ? [d] : []))
    .map(d => Number(d.year) * 12 + (int(d.month, 1, 12) ?? 1) - 1);
  if (!starts.length || !(now instanceof Date) || Number.isNaN(now.getTime())) return null;
  const months = now.getUTCFullYear() * 12 + now.getUTCMonth() - Math.min(...starts);
  return months >= 0 ? Math.floor(months / 12) : null;
}

/** One enriched vendor record -> the person record. `at`: { level, from, seed, languageUnknown, now }. */
/** @param {VRecord | null | undefined} record @param {{ level?: number | null, from?: string | null, seed?: string | null, languageUnknown?: boolean, now?: Date }} [at] */
export function mapRenidly(record, at = {}) {
  const r = record && typeof record === "object" ? record : {};
  const place = placeOf(r);
  const positions = objs(r.fullPositions);
  const current = positions.find(isCurrent) ?? null;
  const headline = str(r.headline);
  const firstName = str(r.firstName),
    lastName = str(r.lastName);
  const location = place.full ?? ([place.city, place.country].filter(Boolean).join(", ") || null);
  return {
    id: str(r.entityId),
    name: [firstName, lastName].filter(Boolean).join(" ") || null,
    title: str(current?.title) ?? headline,
    headline,
    company: current ? companyOf(current) : null,
    companyWebsite: null,
    location,
    linkedin: profileAddress(r.handle),
    years: yearsSince(positions, at.now),
    industry: r.industry && typeof r.industry === "object" ? str(r.industry.name) : str(r.industry),
    skills: names(r.skills),
    languages: languagesOf(r),
    summary: str(r.summary),
    seniority: null,
    function: null,
    companySize: current ? sizeOf(current) : null,
    companyIndustry: current ? industryOf(current) : null,
    currentSince: current ? dateOf(current.start) : null,
    experience: positions.map(p => ({
      title: str(p.title),
      company: companyOf(p),
      from: dateOf(p.start),
      to: dateOf(p.end),
      summary: str(p.description),
      location: str(p.location),
      current: isCurrent(p),
      level: null
    })),
    education: schoolsOf(r).map(e => ({
      school: str(e.schoolName),
      degree: str(e.degree),
      field: str(e.fieldOfStudy),
      from: dateOf(e.start),
      to: dateOf(e.end)
    })),
    workEmail: null,
    personalEmails: [],
    recommendedPersonalEmail: null,
    emails: [],
    phoneNumbers: [],
    mobilePhone: null,
    profiles: [],
    firstName,
    lastName,
    interests: [],
    place: {
      name: place.full,
      locality: place.city,
      region: null,
      country: place.country,
      continent: null,
      geo: null,
      names: [],
      countryCode: place.countryCode
    },
    jobLastVerified: null,
    companyLinkedin: null,
    companyFounded: null,
    companyAddress: null,
    level: Number.isInteger(at.level) ? at.level : null,
    from: str(at.from),
    seed: str(at.seed),
    languageUnknown: at.languageUnknown === true
  };
}
