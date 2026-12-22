/*
   A search row (mapSearchRow) knows no job, no company, no experience, no education and no skills: those stay null or [] and lite is true;
   nothing is guessed from the headline. A full record (mapFullRecord, people/profile) fills them and lite is false. Pure: no network, no database, no log. */

import { isRecord, records } from "../../../_lib/outside.mjs";

export const PROFILE_BASE = "https://www.linkedin.com/in/";
/** S20: pictures by pattern. A key whose name holds one of these words (any case) is removed at any depth, and so is
    every string that is a picture address (PICTURE_ADDRESS). */
export const PICTURE_KEY = /picture|photo|avatar|logo|image|banner/i;
export const PICTURE_ADDRESS =
  /^https?:\/\/(?:[^/?#]*licdn[^/?#]*(?:[/?#].*)?|[^?#]*\.(?:jpe?g|png|webp|gif)(?:[?#].*)?)$/i;

/** @typedef {Record<string, unknown>} Fields */
/** @typedef {string | number | boolean | null | undefined | JsonList | { [k: string]: JsonValue }} JsonValue */
/** @typedef {JsonValue[]} JsonList */
/** @param {unknown} v */
const str = v => (typeof v === "string" && v.trim() ? v.trim() : null);
/** @param {unknown} v @param {number} lo @param {number} hi */
const int = (v, lo, hi) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
/** @param {number} n */
const pad = n => String(n).padStart(2, "0");
/** A vendor date { year, month } -> "YYYY" or "YYYY-MM"; null with no year. @param {unknown} d */
export function dateOf(d) {
  if (!isRecord(d)) return null;
  const y = int(d.year, 1900, 2100);
  if (y == null) return null;
  const m = int(d.month, 1, 12);
  return m == null ? String(y) : `${y}-${pad(m)}`;
}
/** The record without any picture address, at any depth (a copy; the vendor's object is not changed).
    @template T @overload @param {T} v @returns {T} */
/** @param {unknown} v @returns {unknown} */
export function withoutPictures(v) {
  const pic = (/** @type {unknown} */ x) => typeof x === "string" && PICTURE_ADDRESS.test(x.trim());
  if (Array.isArray(v)) return v.filter(x => !pic(x)).map(x => withoutPictures(x));
  if (!v || typeof v !== "object") return v;
  /** @type {Fields} */
  const out = {};
  for (const [k, x] of Object.entries(v)) if (!PICTURE_KEY.test(k) && !pic(x)) out[k] = withoutPictures(x);
  return out;
}
/** The vendor's record as it is kept: it came from JSON.parse, so it holds only JSON. @param {unknown} v @returns {v is { [k: string]: JsonValue }} */
const isKept = v => isRecord(v);
/** Whole years from the earliest start to `now`, as yearsSince of people-search.mjs counts them (months; a missing month is January).
    @param {unknown} positions */
export function yearsOf(positions, now = new Date()) {
  const starts = records(positions).flatMap(p => {
    const y = isRecord(p.start) ? int(p.start.year, 1900, 2100) : null;
    return isRecord(p.start) && y != null ? [y * 12 + (int(p.start.month, 1, 12) ?? 1) - 1] : [];
  });
  if (!starts.length) return null;
  const months = now.getUTCFullYear() * 12 + now.getUTCMonth() - Math.min(...starts);
  return months >= 0 ? Math.floor(months / 12) : null;
}
/** @param {Fields} r */
const linkOf = r => {
  const u = str(r.url);
  if (u && /^https?:\/\//i.test(u)) return u.replace(/^http:/i, "https:");
  const h = str(r.handle);
  return h ? PROFILE_BASE + h : null;
};
/** @param {Fields} r */
const geoOf = r => {
  const g = isRecord(r.geo) ? r.geo : {};
  return {
    full: str(g.full) ?? str(r.geo_full),
    city: str(g.city) ?? str(r.geo_city),
    country: str(g.country) ?? str(r.geo_country),
    code: str(g.countryCode) ?? str(r.geo_country_code)
  };
};
/** @param {unknown} v */
const openOf = v => (v === true ? true : v === false ? false : null);

/** The fields every renidly person has, from a search row or a full record. @param {Fields} r @param {boolean} lite */
function common(r, lite) {
  const g = geoOf(r),
    langs = records(r.languages).filter(l => str(l.name));
  const first = str(r.first_name),
    last = str(r.last_name);
  const kept = withoutPictures(r);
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
    raw: isKept(kept) ? kept : {},
    source: "renidly",
    handle: str(r.handle),
    headline: str(r.headline),
    openToWork: openOf(r.is_open_to_work),
    languagesLevel: langs.map(l => ({ name: str(l.name), level: str(l.proficiency) })),
    recordAt: str(r.updated_at),
    lite
  };
}
/** S6: one row of the database search -> a lite person. @param {unknown} row */
export function mapSearchRow(row) {
  return withoutPictures(common(isRecord(row) ? row : {}, true));
}
/** The current position: the one with is_current, the latest start when several; null when none is current. @param {unknown} positions */
export function currentOf(positions) {
  const cur = records(positions).filter(p => p.is_current === true);
  if (!cur.length) return null;
  const key = (/** @type {Fields} */ p) => {
    const start = isRecord(p.start) ? p.start : {};
    return (int(start.year, 1900, 2100) ?? 0) * 12 + (int(start.month, 1, 12) ?? 1);
  };
  return cur.reduce((a, b) => (key(b) > key(a) ? b : a));
}
/** S7: one full record (people/profile data) -> a full person (lite false). @param {unknown} rec */
export function mapFullRecord(rec, now = new Date()) {
  const r = isRecord(rec) ? rec : {};
  const pos = records(r.full_positions),
    cur = currentOf(pos);
  const page = cur ? str(cur.organization_url) : null;
  return withoutPictures({
    ...common(r, false),
    title: cur ? str(cur.title) : null,
    company: cur ? str(cur.organization_name) : null,
    companySize: cur ? str(cur.organization_headcount_range) : null,
    companyIndustry: cur ? str(cur.organization_industry) : null,
    companyLinkedin: page && /^https?:\/\//i.test(page) ? page : null,
    currentSince: cur ? dateOf(cur.start) : null,
    years: yearsOf(pos, now),
    experience: pos.map(e => ({
      title: str(e.title),
      company: str(e.organization_name),
      from: dateOf(e.start),
      to: dateOf(e.end),
      summary: str(e.description),
      location: str(e.location),
      current: e.is_current === true,
      level: null
    })),
    education: records(r.education).map(e => ({
      school: str(e.school_name),
      degree: str(e.degree),
      field: str(e.field_of_study),
      from: dateOf(e.start),
      to: dateOf(e.end)
    })),
    skills: records(r.skills)
      .map(s => str(s.name))
      .filter(x => x !== null)
  });
}
