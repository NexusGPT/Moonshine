import type { Person, Position, ServicePerson } from "../../../../src/screen-types.ts";
import { rnContact } from "./contact.ts";
import { PRIV, str, yr } from "./base.ts";

export function pdlPerson(x: ServicePerson, k: number | string): Person {
  const name = str(x.name) || "Name not given",
    ini =
      name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0].toUpperCase())
        .join("") || "?";
  /* the job held today stands first: every screen reads the first one as the person's job */
  const all = Array.isArray(x.experience) ? x.experience : [],
    now = all.find(e => e?.current === true),
    ex = (now ? [now, ...all.filter(e => e !== now)] : all).map(e => ({
      title: str(e?.title),
      company: str(e?.company),
      from: yr(e?.from),
      /* a past job with no end date: no year is not "until now" */
      to: yr(e?.to) || (e?.current === false ? "unknown" : null),
      description: str(e?.summary),
      location: str(e?.location)
    }));
  /* no job held today: the first line is the headline, so a job that is over is not read as the current one */
  if (!ex.length || (!x.title && all.every(e => e?.current === false)))
    ex.unshift({
      title: str(x.title) || str(x.headline),
      company: "",
      from: null,
      to: null,
      description: "",
      location: ""
    });
  const pos0: Position = ex[0];
  if (x.title) pos0.title = str(x.title);
  if (x.company) pos0.company = str(x.company);
  pos0.website = str(x.companyWebsite); /* the host name the server kept, for the company icon */
  const li = str(x.linkedin),
    link = !li ? "" : /^https?:\/\//i.test(li) ? li : /^[\w.-]*linkedin\.com\//i.test(li) ? "https://" + li : "";
  return {
    pdl: true,
    id: "pdl-" + (str(x.id) || k),
    name,
    short: name,
    initials: ini,
    headline: str(x.title) || str(x.headline),
    current: [str(x.title), str(x.company)].filter(Boolean).join(" at ") || str(x.headline) || "Role not given",
    location: str(x.location),
    linkedin: link,
    years_total:
      Number.isFinite(Number(x.years)) && x.years !== null && x.years !== "" ? Math.round(Number(x.years)) : null,
    positions: [pos0, ...ex.slice(1)],
    languages: (Array.isArray(x.languages) ? x.languages : []).map(n => ({ name: str(n) })).filter(l => l.name),
    skills: (Array.isArray(x.skills) ? x.skills : []).map(str).filter(Boolean),
    summary: str(x.summary),
    education: Array.isArray(x.education) ? x.education : [],
    evaluation: [],
    to_check: [],
    reason: "",
    score: null,
    ...contactOf(x),
    open_to_work: x.openToWork === true || x.open_to_work === true ? true : null,
    ...(https(x.picture) ? { picture: https(x.picture) } : {}),
    ...(x.fit && typeof x.fit === "object"
      ? { fit: x.fit }
      : {}) /* the search's picture and its own fit (judged.ts) */,
    /* for the widen actions and Find similar only (kept apart from the fields the rules read) */
    wdp: { industry: str(x.industry) || null, seniority: str(x.seniority) || null },
    ...(x.source === "renidly"
      ? { contact: rnContact(x, contactOf(x).contact) }
      : {}) /* what a "Get full info" press stored (confidence, asked parts) */,
    ...(x.source === "renidly"
      ? { vendor: "renidly", lite: x.lite === true, headline: str(x.headline) || str(x.title) }
      : {}),
    ...(Array.isArray(x.mismatch) && x.mismatch.length && x.lite !== true
      ? { nomatch: x.mismatch.map(nmWhy).filter(Boolean) }
      : {})
  }; /* what the full record misses, from the server */
}
/* The named contact fields the server gives (people-search.ts). An absent value stays null or []. Gender, birth year, birth date and
 the whole record go to PRIV, never onto the person. */
export const strs = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
export const https = (v: unknown) => {
  const u = str(v);
  return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : "";
};
export function contactOf(x: ServicePerson) {
  const pl = x.place && typeof x.place === "object" ? x.place : {};
  /* the contact details kept for this person ("Get contact details", people-run.ts readPeople): drawn at once, nothing asked again */
  const kept = x.contactKept && typeof x.contactKept === "object" && str(x.contactKept.askedAt) ? x.contactKept : null;
  return {
    contact: {
      workEmail: str(x.workEmail) || null,
      personalEmails: strs(x.personalEmails),
      recommendedPersonalEmail: str(x.recommendedPersonalEmail) || null,
      emails: [
        ...(Array.isArray(x.emails) ? x.emails : [])
          .filter(e => e && str(e.address))
          .map(e => ({ address: str(e.address), type: str(e.type) || null })),
        ...(kept && str(kept.email) ? [{ address: str(kept.email), type: null }] : [])
      ],
      phones: [...strs(x.phoneNumbers), ...(kept && str(kept.phone) ? [str(kept.phone)] : [])],
      mobilePhone: str(x.mobilePhone) || null,
      ...(kept ? { askedAt: str(kept.askedAt) } : {}),
      profiles: (Array.isArray(x.profiles) ? x.profiles : [])
        .filter(q => q && https(q.url))
        .map(q => ({ network: str(q.network) || null, url: https(q.url) }))
    },
    firstName: str(x.firstName) || null,
    lastName: str(x.lastName) || null,
    interests: strs(x.interests),
    jobLastVerified: str(x.jobLastVerified) || null,
    place: {
      name: str(pl.name) || null,
      locality: str(pl.locality) || null,
      region: str(pl.region) || null,
      country: str(pl.country) || null,
      continent: str(pl.continent) || null,
      geo: str(pl.geo) || null,
      names: strs(pl.names)
    },
    company: {
      website: str(x.companyWebsite) || null,
      linkedin: https(x.companyLinkedin) || null,
      founded: typeof x.companyFounded === "number" && Number.isInteger(x.companyFounded) ? x.companyFounded : null,
      address: str(x.companyAddress) || null
    }
  };
}
export function keepPriv(x: ServicePerson, p: Person) {
  PRIV.set(p.id, {
    raw: x.raw && typeof x.raw === "object" ? x.raw : null,
    gender: str(x.gender) || null,
    birthYear: typeof x.birthYear === "number" && Number.isInteger(x.birthYear) ? x.birthYear : null,
    birthDate: /^\d{4}(-\d{2}){0,2}$/.test(str(x.birthDate)) ? str(x.birthDate) : null
  });
  return p;
}
const nmWhy = (x: { rule?: string; language?: string; words?: string[] } | null | undefined) =>
  !x
    ? ""
    : x.rule === "languages"
      ? `does not speak ${str(x.language)}`
      : x.rule === "keywords"
        ? `none of: ${(Array.isArray(x.words) ? x.words : []).map(str).filter(Boolean).join(", ")}`
        : "";
export const nm = (p: Person) => !!(p && Array.isArray(p.nomatch) && p.nomatch.length);
/* a lite row of renidly holds a headline and no title or company: the headline stands where they stood (list line, table
 cell, panel head) until the full record replaces the person */
export const rnHead = (x: ServicePerson, p: Person) => {
  if (!p) return p;
  const raw = !!x && x.source === "renidly";
  if (raw && !p.vendor) p.vendor = "renidly";
  if (p.vendor === "renidly" && (p.lite || (raw && x.lite === true))) {
    const h = str(x?.headline) || str(p.headline);
    if (h) {
      p.headline = h;
      p.current = h;
    }
  }
  return p;
};
export const liKey = (p: Partial<Person>) =>
  str(p?.linkedin)
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
export const cap = (raw: unknown) => {
  const v = str(raw);
  return v ? v[0].toUpperCase() + v.slice(1) : "";
};
export const shortName = (p: Partial<Person>) => {
  const w = str(p && (p.name || p.short))
    .split(/\s+/)
    .filter(Boolean);
  return w.length > 1 ? `${w[0]} ${w[w.length - 1][0].toUpperCase()}.` : w[0] || "this person";
};
export const spanOf = (a: unknown, b: unknown) => [str(a), str(b) || (a ? "now" : "")].filter(Boolean).join(" to ");
export function profOf(p: Person) {
  const ps = Array.isArray(p.positions) ? p.positions.filter(x => x && (x.title || x.company)) : [],
    ed = Array.isArray(p.education) ? p.education.filter(x => x && (x.school || x.degree)) : [];
  const skills: (string | { name?: string; v?: string })[] = Array.isArray(p.skills) ? p.skills : [];
  const sk = skills.map(x => str(typeof x === "string" ? x : x && (x.name || x.v))).filter(Boolean);
  const lg = (Array.isArray(p.languages) ? p.languages : [])
    .map(l => (typeof l === "string" ? { name: l } : l))
    .filter(l => l && str(l.name));
  return { ps, ed, sk, lg, about: str(p.summary) };
}
/* the year a job or a study ended; one that goes on ends after every year */
const endOf = (to: unknown) => (to == null || to === "" || to === "now" ? 1e4 : yr(to) || 0);
/* most recent first: one that goes on, then the later end, then the later start; the order given stays for a tie */
export const recent = <T extends { to?: unknown; from?: unknown }>(L: T[]): T[] =>
  L.map((x, k): [T, number] => [x, k])
    .sort(([a, i], [b, j]) => endOf(b.to) - endOf(a.to) || (yr(b.from) || 0) - (yr(a.from) || 0) || i - j)
    .map(([x]) => x);
