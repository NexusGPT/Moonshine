/* PersonLine and Person (docs/CRM-MAP.md "PersonLine", "Person") from CRM candidate or resource rows.
   A list line never holds an email or a phone (rule 3); only toPerson adds them, for the person route. */

import {
  CANDIDATE_STATE,
  RESOURCE_STATE,
  DO_NOT_CONTACT_STATE,
  EXPERIENCE,
  EXPERIENCE_FLOOR,
  NOT_STATED,
  AVAILABILITY,
  LANGUAGE_LEVEL_LABEL,
  CEFR_TO_LEVEL,
  coded
} from "./codes.mjs";
import { checked, text, isoDay, related, nameOf } from "./map-common.mjs";

/** A job of a person: the start and the end as the CRM gave them. @typedef {{ from: string | null, to: string | null }} Position */

const MAX_SKILLS = 30;
const YEAR_MS = 365.25 * 24 * 3600 * 1000;

/** { code, label } of the experience code; -1 reads "not stated"; no code: null. */
/** @param {unknown} code */
export function experienceOf(code) {
  if (code === null || code === undefined || code === "") return null;
  if (Number(code) === NOT_STATED) return { code: NOT_STATED, label: "not stated" };
  return coded(EXPERIENCE, code);
}

/** `skills` split on commas, semicolons and line ends, then the names of `tools`; no duplicates; at most 30. */
/** @param {{ [name: string]: unknown }} a */
export function skillsOf(a) {
  /** @type {string[]} */
  const out = [];
  /** @type {Set<string>} */
  const seen = new Set();
  const add = (/** @type {unknown} */ s) => {
    const t = text(s);
    if (t && !seen.has(t.toLowerCase()) && out.length < MAX_SKILLS) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  };
  if (typeof a.skills === "string") a.skills.split(/[,;\r\n]+/).forEach(add);
  for (const t of Array.isArray(a.tools) ? a.tools : []) add(typeof t === "string" ? t : t?.tool);
  return out;
}

/** The Moonshine level of a CRM language level id (or its CEFR label), or null. */
/** @param {unknown} level */
export function languageLevel(level) {
  if (typeof level !== "string") return null;
  const cefr = LANGUAGE_LEVEL_LABEL[level] ?? (/^[ABC][12]\b/.test(level.trim()) ? level.trim().slice(0, 2) : null);
  return cefr ? (CEFR_TO_LEVEL[cefr] ?? null) : null;
}

const languagesOf = (/** @type {{ [name: string]: unknown }} */ a) =>
  (Array.isArray(a.languages) ? a.languages : []).filter(l => text(l?.language));

const linkedinOf = (/** @type {{ [name: string]: unknown }} */ a) => {
  const hit = (Array.isArray(a.socialNetworks) ? a.socialNetworks : []).find(
    s => /linkedin/i.test(String(s?.network ?? "")) && text(s?.url)
  );
  return hit ? text(hit.url) : null;
};

/** PersonLine. kind: "candidate" | "resource" (a resource is a "consultant"). */
/** @param {unknown} raw @param {string} kind @param {unknown} included */
export function toPersonLine(raw, kind, included) {
  const row = checked(raw, kind);
  const a = row.attributes;
  const first = text(a.firstName);
  const last = text(a.lastName);
  const name = text(`${first ?? ""} ${last ?? ""}`);
  const state = coded(kind === "candidate" ? CANDIDATE_STATE : RESOURCE_STATE, a.state);
  const owner = nameOf(related(row, "mainManager", included));
  return {
    id: `${kind}:${row.id}`,
    kind: kind === "candidate" ? "candidate" : "consultant",
    name,
    short: first ? (last ? `${first} ${last[0]}.` : first) : name,
    title: text(a.title),
    city: kind === "candidate" ? text(a.town) : null,
    country: kind === "candidate" ? text(a.country) : null,
    experience: experienceOf(a.experience),
    skills: skillsOf(a),
    languages: languagesOf(a).map(l => text(l.language)),
    state,
    doNotContact: kind === "candidate" && state !== null && state.code === DO_NOT_CONTACT_STATE,
    availability:
      kind === "resource"
        ? (isoDay(a.realAvailability) ?? text(a.realAvailability) ?? isoDay(a.availability) ?? text(a.availability))
        : a.availability === null || a.availability === undefined || Number(a.availability) === NOT_STATED
          ? null
          : (AVAILABILITY[Number(a.availability)] ?? null),
    linkedin: linkedinOf(a),
    since: isoDay(a.creationDate),
    owner: owner ? { name: owner } : null
  };
}

/** The trimmed text of a text or a number (never of an object). */
const part = (/** @type {unknown} */ v) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

/** A reference's start or end: the ISO day when CRM gives one, else "YYYY-MM" for a year and a month 1 to 12, else "YYYY", else null.
    A month with no year is null. */
const edge = (/** @type {{ [name: string]: unknown } | null | undefined} */ r, /** @type {string} */ which) => {
  const day = isoDay(r?.[`${which}Date`]);
  if (day) return day;
  const year = part(r?.[`${which}Year`]);
  if (!/^\d{4}$/.test(year)) return null;
  const month = part(r?.[`${which}Month`]);
  return /^\d{1,2}$/.test(month) && Number(month) >= 1 && Number(month) <= 12
    ? `${year}-${month.padStart(2, "0")}`
    : year;
};

/** The edges compare as texts: "2019-05" after "2019", a missing start last; the same start: the ongoing job (no end) first, then the later end. */
const newestFirst = (/** @type {Position} */ x, /** @type {Position} */ y) =>
  x.from === y.from
    ? x.to === y.to
      ? 0
      : x.to === null
        ? -1
        : y.to === null
          ? 1
          : x.to < y.to
            ? 1
            : -1
    : x.from === null
      ? 1
      : y.from === null
        ? -1
        : x.from < y.from
          ? 1
          : -1;

/** @param {{ [name: string]: unknown } | null | undefined} a */
export function positionsOf(a) {
  return (Array.isArray(a?.references) ? a.references : [])
    .map(r => ({
      title: text(r?.title),
      company: text(r?.company),
      from: edge(r, "start"),
      to: edge(r, "end"),
      location: text(r?.location),
      description: text(r?.description)
    }))
    .sort(newestFirst);
}

const startMs = (/** @type {string} */ v) => Date.parse(v.length === 4 ? `${v}-01-01` : v);
const endMs = (/** @type {string | null} */ v, /** @type {number} */ now) =>
  v === null ? now : Date.parse(v.length === 4 ? `${v}-12-31` : v);

/** Span of the positions in whole years when at least one has a start; else the experience label's lower bound; else null. */
/** @param {Position[]} positions @param {{ code: number } | null | undefined} experience @param {number} now */
export function yearsTotal(positions, experience, now) {
  const started = positions.filter(
    /** @param {Position} p @returns {p is Position & { from: string }} */ p => !!p.from
  );
  if (started.length) {
    const from = Math.min(...started.map(p => startMs(p.from)));
    const to = Math.max(...positions.map(p => endMs(p.to, now)));
    return Math.max(0, Math.floor((to - from) / YEAR_MS));
  }
  if (!experience || experience.code === NOT_STATED) return null;
  return EXPERIENCE_FLOOR[experience.code] ?? null;
}

/**
 * Person: the PersonLine of the information row (with the technical data's skills, languages, experience), plus
 * summary, positions, education, languages with levels, years_total, email, phone, inNeeds.
 */
/** @param {unknown} infoRaw @param {unknown} techRaw @param {string} kind @param {unknown} included @param {number} now */
export function toPerson(infoRaw, techRaw, kind, included, now) {
  const info = checked(infoRaw, kind);
  const tech = checked(techRaw, `${kind} technical data`);
  const merged = { ...info, attributes: { ...tech.attributes, ...info.attributes } };
  for (const k of ["skills", "tools", "languages", "experience"])
    if (tech.attributes[k] !== undefined) merged.attributes[k] = tech.attributes[k];
  const line = toPersonLine(merged, kind, included);
  const t = tech.attributes;
  const positions = positionsOf(t);
  const education = [...(Array.isArray(t.diplomas) ? t.diplomas : []).map(text), text(t.training)]
    .filter(Boolean)
    .map(degree => ({ degree }));
  const inNeeds = Number(info.attributes.numberOfActivePositionings);
  return {
    ...line,
    summary: text(t.summary) ?? text(t.description),
    positions,
    education,
    languages: languagesOf(t).map(l => ({ name: text(l.language), level: languageLevel(l.level) })),
    years_total: yearsTotal(positions, line.experience, now),
    email: text(info.attributes.email1),
    phone: text(info.attributes.phone1),
    inNeeds: Number.isFinite(inNeeds) ? inNeeds : null
  };
}
