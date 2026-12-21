/*
   A search row (mapSearchRow) knows no job, no company, no experience, no education and no skills: those stay null or [] and lite is true;
   nothing is guessed from the headline. A full record (mapFullRecord, people/profile) fills them and lite is false. Pure: no network, no database, no log. */

export const PROFILE_BASE = "https://www.linkedin.com/in/";
/** S20: pictures by pattern. A key whose name holds one of these words (any case) is removed at any depth, and so is
    every string that is a picture address (PICTURE_ADDRESS). */
export const PICTURE_KEY = /picture|photo|avatar|logo|image|banner/i;
export const PICTURE_ADDRESS =
  /^https?:\/\/(?:[^/?#]*licdn[^/?#]*(?:[/?#].*)?|[^?#]*\.(?:jpe?g|png|webp|gif)(?:[?#].*)?)$/i;

const str = v => (typeof v === "string" && v.trim() ? v.trim() : null);
const objs = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object" && !Array.isArray(x)) : []);
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const pad = n => String(n).padStart(2, "0");
/** A vendor date { year, month } -> "YYYY" or "YYYY-MM"; null with no year. */
export function dateOf(d) {
  const y = d && typeof d === "object" ? int(d.year, 1900, 2100) : null;
  if (y == null) return null;
  const m = int(d.month, 1, 12);
  return m == null ? String(y) : `${y}-${pad(m)}`;
}
/** The record without any picture address, at any depth (a copy; the vendor's object is not changed). */
export function withoutPictures(v) {
  const pic = x => typeof x === "string" && PICTURE_ADDRESS.test(x.trim());
  if (Array.isArray(v)) return v.filter(x => !pic(x)).map(withoutPictures);
  if (!v || typeof v !== "object") return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) if (!PICTURE_KEY.test(k) && !pic(x)) out[k] = withoutPictures(x);
  return out;
}
/** Whole years from the earliest start to `now`, as yearsSince of people-search.mjs counts them (months; a missing month is January). */
export function yearsOf(positions, now = new Date()) {
  const starts = objs(positions)
    .map(p => p.start)
    .filter(d => d && int(d.year, 1900, 2100) != null)
    .map(d => d.year * 12 + (int(d.month, 1, 12) ?? 1) - 1);
  if (!starts.length) return null;
  const months = now.getUTCFullYear() * 12 + now.getUTCMonth() - Math.min(...starts);
  return months >= 0 ? Math.floor(months / 12) : null;
}
const linkOf = r => {
  const u = str(r.url);
  if (u && /^https?:\/\//i.test(u)) return u.replace(/^http:/i, "https:");
  const h = str(r.handle);
  return h ? PROFILE_BASE + h : null;
};
const geoOf = r => {
  const g = r.geo && typeof r.geo === "object" ? r.geo : {};
  return {
    full: str(g.full) ?? str(r.geo_full),
    city: str(g.city) ?? str(r.geo_city),
    country: str(g.country) ?? str(r.geo_country),
    code: str(g.countryCode) ?? str(r.geo_country_code)
  };
};
const openOf = v => (v === true ? true : v === false ? false : null);

/** The fields every renidly person has, from a search row or a full record. */
function common(r, lite) {
  const g = geoOf(r),
    langs = objs(r.languages).filter(l => str(l.name));
  const first = str(r.first_name),
    last = str(r.last_name);
  return {
    id: str(r.id),
    name: [first, last].filter(Boolean).join(" ") || null,
    title: null,
    company: null,
    companyWebsite: null,
    location: g.full ?? ([g.city, g.country].filter(Boolean).join(", ") || null),
    linkedin: linkOf(r),
    years: null,
    industry: null,
    skills: [],
    languages: langs.map(l => str(l.name)),
    summary: str(r.summary),
    seniority: null,
    function: null,
    companySize: null,
    companyIndustry: null,
    currentSince: null,
    experience: [],
    education: [],
    workEmail: null,
    emailConfidence: null,
    emailCatchAll: null,
    contactAskedAt: null,
    personalEmails: [],
    recommendedPersonalEmail: null,
    emails: [],
    phoneNumbers: [],
    mobilePhone: null,
    profiles: [],
    firstName: first,
    lastName: last,
    gender: null,
    birthYear: null,
    birthDate: null,
    interests: [],
    place: {
      name: g.full,
      locality: g.city,
      region: null,
      country: g.country,
      continent: null,
      geo: null,
      names: [],
      countryCode: g.code ? g.code.toUpperCase() : null
    },
    jobLastVerified: null,
    companyLinkedin: null,
    companyFounded: null,
    companyAddress: null,
    raw: withoutPictures(r),
    source: "renidly",
    handle: str(r.handle),
    headline: str(r.headline),
    openToWork: openOf(r.is_open_to_work),
    languagesLevel: langs.map(l => ({ name: str(l.name), level: str(l.proficiency) })),
    recordAt: str(r.updated_at),
    lite
  };
}
/** S6: one row of the database search -> a lite person. */
export function mapSearchRow(row) {
  return withoutPictures(common(row && typeof row === "object" ? row : {}, true));
}
/** The current position: the one with is_current, the latest start when several; null when none is current. */
export function currentOf(positions) {
  const cur = objs(positions).filter(p => p.is_current === true);
  if (!cur.length) return null;
  const key = p => (int(p.start?.year, 1900, 2100) ?? 0) * 12 + (int(p.start?.month, 1, 12) ?? 1);
  return cur.reduce((a, b) => (key(b) > key(a) ? b : a));
}
/** S7: one full record (people/profile data) -> a full person (lite false). */
export function mapFullRecord(rec, now = new Date()) {
  const r = rec && typeof rec === "object" ? rec : {};
  const pos = objs(r.full_positions),
    cur = currentOf(pos);
  const p = common(r, false);
  p.title = cur ? str(cur.title) : null;
  p.company = cur ? str(cur.organization_name) : null;
  p.companySize = cur ? str(cur.organization_headcount_range) : null;
  p.companyIndustry = cur ? str(cur.organization_industry) : null;
  p.companyLinkedin =
    cur && str(cur.organization_url) && /^https?:\/\//i.test(cur.organization_url) ? str(cur.organization_url) : null;
  p.currentSince = cur ? dateOf(cur.start) : null;
  p.years = yearsOf(pos, now);
  p.experience = pos.map(e => ({
    title: str(e.title),
    company: str(e.organization_name),
    from: dateOf(e.start),
    to: dateOf(e.end),
    summary: str(e.description),
    location: str(e.location),
    current: e.is_current === true,
    level: null
  }));
  p.education = objs(r.education).map(e => ({
    school: str(e.school_name),
    degree: str(e.degree),
    field: str(e.field_of_study),
    from: dateOf(e.start),
    to: dateOf(e.end)
  }));
  p.skills = objs(r.skills)
    .map(s => str(s.name))
    .filter(Boolean);
  return withoutPictures(p);
}
