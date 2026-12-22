// The practice round: when a need has too few people to calibrate (a new need, before any search), Moonshine writes
// practice profiles from the need's own text and criteria, in pairs that differ on one or two factors, so the member
// can calibrate first. Pure and deterministic: the same need always gets the same profiles and pairs, no AI call,
// nothing stored. Practice people live only in the calibration use cases: never in person, score, People,
// campaigns or outreach. Their answers are stored in pair_answer with their `pp-` ids, like any answer.
import { FACTORS } from "../../../../src/contracts/index.mjs";
import { MIN_PEOPLE_TO_CALIBRATE } from "./constants.mjs";

/** Pairs asked in the round, then the pairs an `unsure` may add (the same budget as a real round: 10, then at most 6). */
export const PRACTICE_BASE_PAIRS = 10;
export const PRACTICE_EXTRA_PAIRS = 6;
/** The prefix of a practice person's id. */
export const PRACTICE_ID_PREFIX = "pp-";

export const isPracticeId = (/** @type {string} */ id) => id.startsWith(PRACTICE_ID_PREFIX);

const FIRST = [
  "Lotte",
  "Julien",
  "Sofie",
  "Thomas",
  "Elise",
  "Pieter",
  "Camille",
  "Wout",
  "Manon",
  "Arnaud",
  "Hanne",
  "Bram",
  "Chloé",
  "Nicolas",
  "Jolien",
  "Maxime",
  "Laura",
  "Simon",
  "Eline",
  "Antoine",
  "Ines",
  "Ruben",
  "Margaux",
  "Jens",
  "Charlotte",
  "Kobe",
  "Amélie",
  "Jonas",
  "Lucie",
  "Matthias",
  "Emma",
  "Hugo"
];
const LAST = [
  "Vermeiren",
  "Marchal",
  "Claes",
  "Dubois",
  "Peeters",
  "Lambert",
  "Wouters",
  "Dupont",
  "Maes",
  "Renard",
  "Jacobs",
  "Lemaire",
  "Willems",
  "Mertens",
  "Lefèvre",
  "Goossens",
  "Hermans",
  "Collard",
  "Smets",
  "Delvaux",
  "Aerts",
  "Gilson",
  "Janssens",
  "Leclercq",
  "Verstraete",
  "Thiry",
  "De Smet",
  "Hubert"
];
const COMPANIES = [
  "Scheldt Civil Works",
  "Meuse Grid Services",
  "Brabant Infra Partners",
  "Kempen Rail Systems",
  "Sonian Utilities",
  "Lys Construct",
  "Dender Engineering",
  "Ardenne Energy Works",
  "Zenne Project Group",
  "Haspengouw Contracting",
  "Nete Mobility",
  "Ourthe Technical Services",
  "Durme Industrial",
  "Senne Consulting Engineers",
  "Vesdre Networks",
  "Demer Building Group"
];
const PREVIOUS = [
  "Project Engineer",
  "Commercial Engineer",
  "Procurement Officer",
  "Project Controller",
  "Junior Consultant",
  "Site Engineer"
];

/** A small seeded generator (mulberry32) from a string, so a need always gets the same practice round. */
function rng(/** @type {string} */ seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** @template T @param {T[]} xs @returns {T} */
    pick: xs => xs[Math.floor(next() * xs.length)],
    chance: (/** @type {number} */ p) => next() < p
  };
}

/** The role a need asks for, from the first line of its text: "X is looking for a Contract Manager for…" or "Contract Manager". */
export function roleOf(/** @type {string} */ first) {
  let t =
    first.match(/(?:looking for|seeks?|searching for|recherche)\s+(.+)/i)?.[1] ??
    (first.includes(":") ? first.slice(first.indexOf(":") + 1) : first);
  t = t
    .replace(/^\s*(an?|the|un|une)\s+/i, "")
    .split(/\s+(?:for|to|in|at|pour)\s+|[.,;(]/i)[0]
    .trim();
  if (t && t === t.toLowerCase()) t = t.replace(/\b\p{L}/gu, c => c.toUpperCase());
  return t.length >= 3 && t.length <= 60 ? t : "Consultant";
}

/** What the need asks, read from its text and criteria: role, years, field of study, sector, languages. */
export function readNeed(
  /** @type {string | null} */ needText,
  /** @type {{ text: string, priority: string, factor: string | null }[]} */ criteria
) {
  const all = [needText ?? "", ...criteria.map(c => c.text)].join("\n").toLowerCase();
  const first =
    (needText ?? "")
      .split("\n")
      .map(l => l.trim())
      .find(Boolean) ?? "";
  const role = roleOf(first);
  const yearsAsked = Number(
    all.match(/(\d+)\s*(?:\+\s*)?(?:years|yrs|ans)/)?.[1] ??
      (/\bfive years\b/.test(all) ? 5 : /\bthree years\b/.test(all) ? 3 : /\bten years\b/.test(all) ? 10 : 5)
  );
  const field =
    /legal|law\b|juri/.test(all) && !/technical|engineer/.test(all)
      ? "Law"
      : /technical|engineer/.test(all)
        ? "Civil Engineering"
        : /commercial|business|econom/.test(all)
          ? "Business Administration"
          : /it\b|software|computer/.test(all)
            ? "Computer Science"
            : "Engineering";
  const sector = /infrastructure/.test(all)
    ? "Infrastructure"
    : /energy|grid|power/.test(all)
      ? "Energy"
      : /rail/.test(all)
        ? "Rail"
        : /construction|building/.test(all)
          ? "Construction"
          : /bank|financ|insur/.test(all)
            ? "Finance"
            : /pharma|health/.test(all)
              ? "Life sciences"
              : "Industry";
  const wantsDutch = /dutch|nederlands|néerlandais|bilingual|trilingual/.test(all);
  const wantsFrench = /french|français|bilingual|trilingual/.test(all);
  return {
    role,
    years: Math.min(Math.max(yearsAsked || 5, 1), 15),
    field,
    sector,
    wantsDutch: wantsDutch || !wantsFrench,
    wantsFrench: wantsFrench || !wantsDutch
  };
}

/**
 * The options of each factor, best first, each with its mark (0 to 4) and how it reads on a profile.
 * A must-have's factor keeps only options marked 2 or more, so no practice person contradicts a must-have.
 */
function optionsOf(/** @type {ReturnType<typeof readNeed>} */ need, /** @type {number} */ nowYear) {
  const y = need.years;
  const other =
    need.field === "Law"
      ? "Business Administration"
      : need.field === "Business Administration"
        ? "Law"
        : "Business Administration";
  const fr = { name: "French", level: "Native" },
    nl = { name: "Dutch", level: "Professional" },
    en = { name: "English", level: "Full professional" };
  const nlN = { name: "Dutch", level: "Native" },
    frP = { name: "French", level: "Professional" };
  return {
    experience: [
      { mark: 4, years: y * 2 + 2 },
      { mark: 3, years: y + 3 },
      { mark: 3, years: y + 1 },
      { mark: 2, years: Math.max(y - 1, 1) },
      { mark: 1, years: Math.max(Math.round(y / 2), 1) }
    ],
    studies: [
      { mark: 4, degree: `Master in ${need.field}` },
      { mark: 3, degree: `Master in ${other}` },
      { mark: 2, degree: `Bachelor in ${need.field}` },
      { mark: null }
    ],
    languages:
      need.wantsDutch && need.wantsFrench
        ? [
            { mark: 4, langs: [nlN, frP, en] },
            { mark: 3, langs: [fr, nl] },
            { mark: 2, langs: [nlN, en] },
            { mark: 1, langs: [fr, en] }
          ]
        : need.wantsDutch
          ? [
              { mark: 4, langs: [nlN, en] },
              { mark: 3, langs: [nl, en] },
              { mark: 1, langs: [fr, en] }
            ]
          : [
              { mark: 4, langs: [fr, en] },
              { mark: 3, langs: [frP, en] },
              { mark: 1, langs: [nlN, en] }
            ],
    location: [
      { mark: 4, city: "Brussels", country: "Belgium" },
      { mark: 4, city: "Mechelen", country: "Belgium" },
      { mark: 3, city: "Antwerp", country: "Belgium" },
      { mark: 3, city: "Ghent", country: "Belgium" },
      { mark: 3, city: "Namur", country: "Belgium" },
      { mark: 2, city: "Liège", country: "Belgium" },
      { mark: 1, city: "Lille", country: "France" }
    ],
    certifications: [
      {
        mark: 4,
        line:
          need.sector === "Infrastructure" || need.sector === "Construction"
            ? "FIDIC contracts, certified"
            : "PMP, certified"
      },
      { mark: 3, line: "PRINCE2 Practitioner" },
      { mark: 2, line: "One internal training on the profile" },
      { mark: 0, line: "No certificate on the profile" },
      { mark: null }
    ],
    sector: [
      { mark: 4, line: `${need.sector} projects, most of the career` },
      { mark: 3, line: `${need.sector} projects, a few years` },
      {
        mark: 2,
        line: need.sector === "Energy" ? "Industrial plants, close to energy" : "Construction, close to the sector"
      },
      { mark: 1, line: "Retail and logistics" }
    ],
    seniority: [
      { mark: 4, since: nowYear - 8 },
      { mark: 3, since: nowYear - 5 },
      { mark: 2, since: nowYear - 3 },
      { mark: 1, since: nowYear - 1 }
    ],
    availability: [
      { mark: 4, line: "Open to work on the profile" },
      { mark: 3, line: "Notice of one month on the profile" },
      { mark: 1, line: "Notice of three months on the profile" },
      { mark: null }
    ]
  };
}

/**
 * @typedef {typeof FACTORS[number]} Factor
 * @typedef {ReturnType<typeof optionsOf>} Options
 * @typedef {{ [F in Factor]: Options[F][number] }} Choice  one option per factor: one practice profile
 * @typedef {{ [F in Factor]: Choice[F][] }} Choices
 */

/** The factors worth asking about first: those the need's criteria name, then the others. */
function factorOrder(/** @type {{ factor: Factor | null }[]} */ criteria) {
  const named = [...new Set(criteria.map(c => c.factor).filter(f => f !== null))];
  return [...named, ...FACTORS.filter(f => !named.includes(f))];
}

/**
 * Write the practice round of one need.
 * Out: `{ people: PersonRow[], queue: { pairs: [{ personAId, personBId }], baseCount } }`, the people in the
 * shape readNeedData gives (person, marks per criterion, the 8 factor marks with their basis lines).
 * @param {{ needId: string, needText: string | null, criteria: import('./read-need-data.mjs').CriterionRow[], now: Date }} input
 * @returns {{ people: import('./read-need-data.mjs').PersonRow[], queue: { pairs: { personAId: string, personBId: string }[], baseCount: number } }}
 */
export function practiceRound({ needId, needText, criteria, now }) {
  const r = rng(`practice:${needId}`);
  const nowYear = now.getUTCFullYear();
  const need = readNeed(needText, criteria);
  const all = optionsOf(need, nowYear);
  const mustFactors = new Set(criteria.filter(c => c.priority === "must-have" && c.factor).map(c => c.factor));
  /** @template {{ mark: number | null }} O @param {Factor} f @param {O[]} os */
  const allowed = (f, os) => (mustFactors.has(f) ? os.filter(o => o.mark !== null && o.mark >= 2) : os);
  /** @type {Choices} */
  const opts = {
    experience: allowed("experience", all.experience),
    studies: allowed("studies", all.studies),
    languages: allowed("languages", all.languages),
    location: allowed("location", all.location),
    certifications: allowed("certifications", all.certifications),
    sector: allowed("sector", all.sector),
    seniority: allowed("seniority", all.seniority),
    availability: allowed("availability", all.availability)
  };
  const order = factorOrder(criteria);
  const usedNames = new Set();
  const name = () => {
    for (;;) {
      const n = [r.pick(FIRST), r.pick(LAST)];
      const k = n.join(" ");
      if (!usedNames.has(k)) {
        usedNames.add(k);
        return n;
      }
    }
  };

  /**
   * The middle option of a factor (or a stated-nothing one, sometimes, as on real profiles, where `mayHide`).
   * @template {{ mark: number | null }} O
   * @param {O[]} os
   * @param {boolean} [mayHide]
   * @returns {O}
   */
  const base = (os, mayHide = false) => {
    const unstated = mayHide && os.find(o => o.mark === null);
    if (unstated && r.chance(0.45)) return unstated;
    const stated = os.filter(o => o.mark !== null);
    return stated[Math.min(1, stated.length - 1) + (r.chance(0.5) && stated.length > 2 ? 1 : 0)];
  };
  /**
   * A better and a worse option of a factor than the base, for the pair to differ on.
   * @template {{ mark: number | null }} O
   * @param {O[]} os
   * @returns {[O, O]}
   */
  const spread = os => {
    const stated = os.filter(o => o.mark !== null);
    const hi = stated[0];
    const lo =
      [...stated].reverse().find(o => o.mark !== null && hi.mark !== null && o.mark < hi.mark) ??
      stated[stated.length - 1];
    return [hi, lo];
  };
  /**
   * Make a pair differ on one factor: `better` takes the better option, `worse` the worse one.
   * @template {Factor} F
   * @param {F} f
   * @param {Choice} better
   * @param {Choice} worse
   */
  const differ = (f, better, worse) => {
    const [hi, lo] = spread(opts[f]);
    better[f] = hi;
    worse[f] = lo;
  };

  /** One practice person from a choice of option per factor. */
  const person = (/** @type {number} */ n, /** @type {Choice} */ pick) => {
    const [firstName, lastName] = name();
    const company = r.pick(COMPANIES);
    const exp = pick.experience,
      sen = pick.seniority;
    const sinceJob = Math.max(sen.since, nowYear - exp.years);
    const firstStart = nowYear - exp.years;
    const title = exp.mark >= 4 ? `Senior ${need.role}` : need.role;
    /** @type {{ title: string, company: string, location: string | null, startDate: string, endDate: string | null, description: null }[]} */
    const experiences = [
      {
        title,
        company,
        location: pick.location.city,
        startDate: `${sinceJob}-0${1 + (n % 9)}-01`,
        endDate: null,
        description: null
      }
    ];
    if (firstStart < sinceJob) {
      experiences.push({
        title: r.pick(PREVIOUS),
        company: r.pick(COMPANIES.filter(c => c !== company)),
        location: null,
        startDate: `${firstStart}-09-01`,
        endDate: `${sinceJob}-0${1 + (n % 9)}-01`,
        description: null
      });
    }
    const langNames = pick.languages.langs.map(l => l.name);
    /** @type {Record<Factor, { mark: number, basisLine: string } | { mark: null, basisLine: null }>} */
    const fm = {
      experience: { mark: exp.mark, basisLine: `${title}, ${company}` },
      studies:
        pick.studies.mark === null
          ? { mark: null, basisLine: null }
          : { mark: pick.studies.mark, basisLine: pick.studies.degree },
      languages: { mark: pick.languages.mark, basisLine: langNames.join(" · ") },
      location: { mark: pick.location.mark, basisLine: `${pick.location.city}, ${pick.location.country}` },
      certifications:
        pick.certifications.mark === null
          ? { mark: null, basisLine: null }
          : { mark: pick.certifications.mark, basisLine: pick.certifications.line },
      sector: { mark: pick.sector.mark, basisLine: pick.sector.line },
      seniority: { mark: sen.mark, basisLine: `${title}, since ${sinceJob}` },
      availability:
        pick.availability.mark === null
          ? { mark: null, basisLine: null }
          : { mark: pick.availability.mark, basisLine: pick.availability.line }
    };
    const factorMarks = FACTORS.map(f => ({ factor: f, ...fm[f] }));
    const marks = criteria.map(
      /** @returns {import("./read-need-data.mjs").PersonRow["marks"][number]} */ c => {
        const m = c.factor ? fm[c.factor] : { mark: 3, basisLine: `${title}, ${company}` };
        if (m.mark === null) return { criterionId: c.id, status: "not stated", profileLine: null };
        const status = m.mark >= 3 ? "met" : m.mark === 2 ? "likely" : "not met";
        return { criterionId: c.id, status, profileLine: m.basisLine };
      }
    );
    return {
      person: {
        id: `${PRACTICE_ID_PREFIX}${needId}-${String(n).padStart(2, "0")}`,
        firstName,
        lastName,
        headline: `${title} at ${company}`,
        location: { city: pick.location.city, country: pick.location.country },
        languages: pick.languages.langs,
        experiences,
        education: pick.studies.mark === null ? [] : [pick.studies.degree]
      },
      marks,
      factorMarks
    };
  };

  const people = [];
  const pairs = [];
  const total = PRACTICE_BASE_PAIRS + PRACTICE_EXTRA_PAIRS;
  for (let i = 0; i < total; i++) {
    // Pairs 1-4 differ on one factor; the others trade one factor against another, which says how much each counts.
    const f = order[i % order.length];
    const g = order[(i + 1 + Math.floor(i / order.length)) % order.length];
    /** @type {Choice} */
    const shared = {
      experience: base(opts.experience),
      studies: base(opts.studies),
      languages: base(opts.languages),
      location: base(opts.location),
      certifications: base(opts.certifications, true),
      sector: base(opts.sector),
      seniority: base(opts.seniority),
      availability: base(opts.availability, true)
    };
    const a = { ...shared },
      b = { ...shared };
    differ(f, a, b);
    if (i >= 4 && g !== f) differ(g, b, a);
    if (r.chance(0.5)) {
      const t = { ...a };
      Object.assign(a, b);
      Object.assign(b, t);
    }
    const pa = person(people.length + 1, a);
    people.push(pa);
    const pb = person(people.length + 1, b);
    people.push(pb);
    pairs.push({ personAId: pa.person.id, personBId: pb.person.id });
  }
  return { people, queue: { pairs, baseCount: PRACTICE_BASE_PAIRS } };
}

/**
 * The need's data for calibration: unchanged when it has enough people; else its people become the practice
 * round's, and `realPeople` keeps the real ones (for scores and who moves).
 * @param {import('./read-need-data.mjs').NeedData & { needText?: string | null }} data
 * @param {Date} now
 */
export function withPractice(data, now) {
  if (data.people.length >= MIN_PEOPLE_TO_CALIBRATE) return { ...data, realPeople: data.people, practice: null };
  const round = practiceRound({ needId: data.needId, needText: data.needText ?? null, criteria: data.criteria, now });
  return { ...data, realPeople: data.people, people: round.people, practice: round };
}
