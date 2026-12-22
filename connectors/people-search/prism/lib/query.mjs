/* What the connector sends the service's search (POST /searches): its query, requirements and preferences. The rule throughout: the
   service gets neither more nor less than what the recruiter sees, and anything only near it is named in notSearched (approximate: true).

   bodyOf({ sections, keywords }) -> { query, requirements?, preferences? } or throws ConnectorError invalid: the body of search(), from the
   seven sections of "Select manually" (public/app/ui/lists.js) and the keywords.
     query         one plain-English sentence holding the keywords and every value of every section
     requirements  locations  <- loc, as placesOf sends them
     preferences   industries <- ind; seniority <- level and company_size <- csize, where a value has the service's own exactly
                   (seniorityOf, sizesOf below); any other value is in the sentence only
   func, ctype and lang have no field of the service: they are in the sentence only.

   criteriaBody(criteria) -> { body: { query, requirements?, preferences? }, notSearched } or throws ConnectorError invalid: the
   body of searchCriteria(), from a need's criteria (the contract's CRITERIA: the screen's lists and its fields). Each field goes to the
   service's field of the same meaning, as the recruiter set it:
     requirements  every person returned is checked against each; a profile that does not show one leaves the person out (the
                   service's default; include_not_shown is never sent)
       locations                 <- loc (and the list locations, less the postal codes), as placesOf sends them
       titles, title_timing      <- titles: current (Moonshine's default) and any as they are; past as any, each title also in
                                    exclude_titles: held before and not now (the service has no past for a title)
       exclude_titles            <- the left-out titles (Moonshine leaves out a current title, as the service does)
       companies, company_timing <- comp, its timing always sent (the service's default is any, Moonshine's current); past also puts
                                    each company in exclude_companies (Moonshine leaves out who works there now); with no comp, the
                                    past companies, as past
       exclude_companies         <- the left-out companies (Moonshine leaves out a current company, as the service does)
       languages                 <- lang when it holds ONE language; never a min_level: the criteria carry no level. Several are
                                    any one of them on the screen, and the service asks for every language it is given: they are
                                    in the sentence only, named approximate
       min/max_experience_years  <- years (its range, else yearsMin)
       universities <- school; degrees <- degree
     preferences   rank people higher, never leave anyone out
       skills <- skills (as a requirement the service asks for every skill; Moonshine asks for any one of them)
       industries <- ind; seniority <- level; company_size <- csize, a size of the service only when the screen's sizes make it exactly
     query         one sentence of every value sent, the keywords, and the function and company type (the service has no field for
                   them: it reads them here; the function and company type are named approximate)
   A list of the service holds at most FIELD_MAX values (LANGS_MAX languages): the rest is named and is not in the sentence either; a
   past title or company is sent only with its exclusion. notSearched names, with why, what none of these carries: a left-out value of
   any other field, a field the service has no filter for, a seniority or a company size the service has not, an employer kind, and
   the past companies beside companies. */

import { records } from "../../../_lib/outside.mjs";
import { ConnectorError } from "../../../../server/connectors/errors.mjs";
import { SECTIONS } from "../../../../server/connectors/contracts/people-search.mjs";

/** @typedef {import("../../../../server/connectors/contracts/people-search.mjs").Criteria} Criteria */
/** @typedef {import("../../../../server/connectors/contracts/people-search.mjs").CriteriaPage} CriteriaPage */
/** The filters of one part of a search body, by the service's field.
    @typedef {{ locations?: string[], titles?: string[], title_timing?: string, exclude_titles?: string[], companies?: string[],
      company_timing?: string, exclude_companies?: string[], languages?: { language: string }[], min_experience_years?: number,
      max_experience_years?: number, universities?: string[], degrees?: string[], skills?: string[], industries?: string[],
      seniority?: string[], company_size?: string[] }} Filters */

/** The service's longest query and its most values of one field (its most languages: LANGS_MAX). */
export const QUERY_MAX = 4000;
export const FIELD_MAX = 25;
export const LANGS_MAX = 10;

/** lists.js seniority -> the service's seniority, where the two are the same; a value that is the service's own word (Entry, VP, CXO,
    Lead) is read too. Unpaid, Training, Partner and Owner have none.
    @type {Readonly<Record<string, string>>} */
export const SENIORITY = Object.freeze({
  "Entry-level": "entry",
  Senior: "senior",
  Manager: "manager",
  Director: "director",
  "Vice President (VP)": "vp",
  "Chief X Officer (CxO)": "cxo"
});
const SENIORITIES = ["entry", "senior", "lead", "manager", "director", "vp", "cxo"];
/** @param {string} v */
export const seniorityOf = v =>
  SENIORITY[v] || (SENIORITIES.includes(String(v).toLowerCase()) ? String(v).toLowerCase() : null);

/* Company sizes: the service's buckets as ranges of employees, the last with no end. */
/** @type {[string, number, number][]} */
const SERVICE_SIZES = [
  ["1-10", 1, 10],
  ["11-50", 11, 50],
  ["51-200", 51, 200],
  ["201-1000", 201, 1000],
  ["1001-5000", 1001, 5000],
  ["5001+", 5001, Infinity]
];
/** A company size of the screen -> its whole range [from, to] ("51-200 employees" and "51 to 200" are 51 to 200, "10,001+ employees" and
    "10,001 or more" 10001 to no end, Self-employed 1 to 1), or null.
    @param {string} v @returns {[number, number] | null} */
const sizeRange = v => {
  const t = String(v).trim(),
    n = (/** @type {string} */ x) => Number(x.replace(/[,.\s]/g, ""));
  if (/^self-employed$/i.test(t)) return [1, 1];
  let m = /^(\d[\d,.]*)\s*(?:-|to)\s*(\d[\d,.]*)\b/i.exec(t);
  if (m) return n(m[1]) <= n(m[2]) ? [n(m[1]), n(m[2])] : null;
  m = /^(\d[\d,.]*)\s*(?:\+|or more)/i.exec(t);
  return m ? [n(m[1]), Infinity] : null;
};
/** The company sizes of the screen -> { exact, near, none }: exact the service's sizes the screen's cover exactly, both ends (201-500 and
    501-1000 together cover 201-1000; Self-employed is within 1-10), each with the screen's values; near the screen's values inside a size
    of the service they do not cover ("51-100 employees" is not 51-200), by that size; none the values of no size or across two.
    @param {string[]} vals */
export function sizesOf(vals) {
  /** @type {Map<string, string[]>} */
  const exact = new Map();
  /** @type {Map<string, string[]>} */
  const near = new Map();
  /** @type {string[]} */
  const none = [];
  const ranges = vals.map(v => ({ v, r: sizeRange(v) }));
  for (const [b, lo, hi] of SERVICE_SIZES) {
    const inside = ranges
      .flatMap(({ v, r }) => (r && r[0] >= lo && r[1] <= hi ? [{ v, r }] : []))
      .sort((x, y) => x.r[0] - y.r[0]);
    if (!inside.length) continue;
    let to = lo - 1;
    for (const { r } of inside) if (r[0] <= to + 1) to = Math.max(to, r[1]);
    (to >= hi ? exact : near).set(
      b,
      inside.map(({ v }) => v)
    );
  }
  for (const { v, r } of ranges) if (!r || !SERVICE_SIZES.some(([, lo, hi]) => r[0] >= lo && r[1] <= hi)) none.push(v);
  return { exact, near, none };
}

const PLACE_REASON = { area: "asked as the town's own name: a town of the area under another name is not found" };
/** The places of a search as the service checks them: it looks for each part of a place, as whole words and in the order
    written, in where a person lives, with other words allowed between them (its locations.ts), and a profile writes
    "Town, Region, Country". So every place goes whole: "Town, Country" ("Birmingham, United Kingdom") finds "Birmingham,
    England, United Kingdom" and not "Birmingham, Alabama, United States".
      - "Greater" and "Area" go from a part ("Antwerp Area" -> Antwerp), and a part that is only "Metropolitan", named approximate.
    -> [{ value, send, approx: [reasons] }], one a place (send: what the service gets). @param {string[]} values */
export function placesOf(values) {
  return values.map(value => {
    const parts = String(value)
      .split(",")
      .map(x => x.trim())
      .filter(x => x && !/^metropolitan$/i.test(x));
    const bare = parts.map(
      x =>
        x
          .replace(/^greater\s+/i, "")
          .replace(/\s+(metropolitan\s+)?area$/i, "")
          .trim() || x
    );
    return { value, send: bare.join(", "), approx: bare.some((x, i) => x !== parts[i]) ? [PLACE_REASON.area] : [] };
  });
}

/** @type {Record<string, (v: string) => string>} */
const CLAUSE = {
  level: v => `at the seniority ${v}`,
  func: v => `in the job function ${v}`,
  ind: v => `in the industry ${v}`,
  csize: v => `at a company of ${v}`,
  ctype: v => `at a company that is a ${v}`,
  loc: v => `located in ${v}`,
  lang: v => `who speak ${v}`
};
const ORDER = ["level", "func", "ind", "csize", "ctype", "loc", "lang"];
/** @param {string[]} vals */
const or = vals => (vals.length === 1 ? vals[0] : `${vals.slice(0, -1).join(", ")} or ${vals.at(-1)}`);
/** @param {string} v */
const short = v => String(v).slice(0, 60);
/** @param {string[]} xs */
const uniq = xs => {
  const seen = new Set();
  return xs.filter(x => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** @param {{ sections?: Record<string, string[] | undefined>, keywords?: string }} [asked] */
export function bodyOf({ sections = {}, keywords } = {}) {
  for (const s of Object.keys(sections))
    if (!SECTIONS.includes(s)) throw new ConnectorError("invalid", `no section ${short(s)}`);
  const vals = Object.fromEntries(
    SECTIONS.map(s => [s, [...new Set((sections[s] || []).map(v => String(v).trim()).filter(Boolean))]])
  );
  const k = typeof keywords === "string" ? keywords.trim().replace(/\s+/g, " ") : "";
  const clauses = ORDER.filter(s => vals[s].length).map(s => CLAUSE[s](or(vals[s])));
  if (!k && !clauses.length) throw new ConnectorError("invalid", "add a keyword or a value of a section");
  const query = `Find people${k ? ` matching "${k}"` : ""}${k && clauses.length ? ", " : clauses.length ? " " : ""}${clauses.join(", ")}.`;
  if (query.length > QUERY_MAX)
    throw new ConnectorError(
      "invalid",
      `this search is too long for the people search: ${QUERY_MAX} characters at most`
    );
  /** @param {string[]} list @param {string} what */
  const field = (list, what) => {
    if (list.length > FIELD_MAX)
      throw new ConnectorError("invalid", `too many ${what} for the people search: ${FIELD_MAX} at most`);
    return list;
  };
  /** @type {Filters} */
  const requirements = {};
  /** @type {Filters} */
  const preferences = {};
  if (vals.loc.length) requirements.locations = field(uniq(placesOf(vals.loc).map(x => x.send)), "locations");
  if (vals.ind.length) preferences.industries = field(vals.ind, "industries");
  const seniority = [...new Set(vals.level.map(seniorityOf).filter(x => x !== null))];
  if (seniority.length) preferences.seniority = seniority;
  const size = [...sizesOf(vals.csize).exact.keys()];
  if (size.length) preferences.company_size = size;
  return {
    query,
    ...(Object.keys(requirements).length ? { requirements } : {}),
    ...(Object.keys(preferences).length ? { preferences } : {})
  };
}

/* ---- criteriaBody ---- */

/** The words of the screen's fields (data.js groups), for notSearched. @type {Record<string, string>} */
const LABELS = {
  titles: "Job titles",
  loc: "Locations",
  zip: "Postal code",
  comp: "Companies",
  pastco: "Past companies",
  school: "Schools",
  degree: "Degrees",
  field: "Fields of study",
  ind: "Industries",
  level: "Seniority",
  func: "Function",
  lang: "Spoken languages",
  skills: "Skills and assessments",
  key: "Keywords",
  years: "Years of experience",
  yrsco: "Years in current company",
  yrspos: "Years in current position",
  csize: "Company sizes",
  ctype: "Company types",
  grad: "Year of graduation",
  plang: "Profile languages",
  emp: "Employment type",
  work: "Workplace types",
  spot: "Spotlights",
  net: "Network relationships",
  ract: "Recruiting activity",
  seen: "Hide previously viewed"
};
const REASON = {
  noField: "the people search has no filter for it",
  exclude: "the people search can leave out only a current job title or a current company",
  value: "the people search has no such value",
  cut: (/** @type {number} */ n) => `the people search takes at most ${n} values of one field`,
  employer: "the people search has no filter for the kind of employer",
  pastco: "the people search takes one list of companies: the Companies field was sent",
  long: `the people search takes a sentence of at most ${QUERY_MAX} characters`,
  anyLang: "any of these is asked in the text, not as a strict filter: the people search would ask for every one",
  script: "asked as the language, not its script",
  text: "asked in the text, not filtered: the people search has no filter for it",
  size: (/** @type {string} */ b) =>
    `approximate: the people search's nearest company size is ${b} employees, so it is not asked`
};
/** The fields criteriaBody sends (func and ctype in the sentence only); every other field with a value is named in notSearched. */
const SENT = new Set([
  "titles",
  "loc",
  "comp",
  "pastco",
  "lang",
  "years",
  "school",
  "degree",
  "skills",
  "ind",
  "level",
  "csize",
  "key",
  "func",
  "ctype"
]);
/** The fields whose left-out values are sent (as exclude_titles and exclude_companies). */
const EXCLUDED = new Set(["titles", "comp"]);
/** A value of the screen at most 200 characters (the service's longest value); "Chinese - Simplified" (LinkedIn's list) is the language Chinese
   @param {unknown} v */
const texts = v =>
  uniq((Array.isArray(v) ? v : []).filter(x => typeof x === "string" && x.trim()).map(x => x.trim().slice(0, 200)));
/** @param {string} v */
export const langOf = v => v.replace(/\s+-\s+.*$/, "");
/** @param {[number, number | null]} range */
const yearsWords = ([lo, hi]) =>
  hi == null
    ? `with at least ${lo} years of experience`
    : lo
      ? `with ${lo} to ${hi} years of experience`
      : `with at most ${hi} years of experience`;
/** @param {string[]} ws */
const quoted = ws => ws.map(w => `"${w}"`);

/** @param {Criteria} criteria */
export function criteriaBody(criteria) {
  /** @type {Partial<Criteria>} */
  const c = criteria && typeof criteria === "object" ? criteria : {};
  /** @type {NonNullable<Criteria["fields"]>} */
  const F = c.fields && typeof c.fields === "object" ? c.fields : {};
  const inc = (/** @type {string} */ id) => texts(F[id]?.inc),
    exc = (/** @type {string} */ id) => texts(F[id]?.exc);
  /** @type {NonNullable<CriteriaPage["notSearched"]>} */
  const notSearched = [];
  /** @param {string} id @param {string[]} values @param {string} reason @param {boolean} [approximate] */
  const ns = (id, values, reason, approximate = false) =>
    notSearched.push({
      id,
      label: LABELS[id] || id,
      ...(values.length ? { values } : {}),
      reason,
      ...(approximate ? { approximate: true } : {})
    });
  /** @type {Filters} */
  const requirements = {};
  /** @type {Filters} */
  const preferences = {};
  /** @type {[id: string, words: string][]} */
  const clauses = [];
  /** A list of the service holds at most `most` values: the rest is named, never sent.
      @param {Filters} to @param {"titles" | "exclude_titles" | "companies" | "exclude_companies" | "universities" | "degrees" | "skills" | "industries"} key @param {string} id @param {string[]} values @param {number} [most] */
  const put = (to, key, id, values, most = FIELD_MAX) => {
    if (!values.length) return [];
    const sent = values.slice(0, most);
    to[key] = sent;
    if (values.length > most) ns(id, values.slice(most), REASON.cut(most));
    return sent;
  };

  /* titles: current or any as the service's timing; past as any, and each title sent is left out of the current job: the pairs come
     first in exclude_titles, so the limit never sends a title without its exclusion */
  const when = (/** @type {string} */ id) => {
    const w = F[id]?.when;
    return w === "past" || w === "any" ? w : "current";
  };
  const titles = put(requirements, "titles", "titles", texts([...texts(c.titles), ...inc("titles")]));
  if (titles.length) {
    requirements.title_timing = when("titles") === "current" ? "current" : "any";
    clauses.push([
      "titles",
      `${{ current: "who work as", past: "who worked as", any: "who work or worked as" }[when("titles")]} ${or(titles)}`
    ]);
  }
  put(
    requirements,
    "exclude_titles",
    "titles",
    texts([...(when("titles") === "past" ? titles : []), ...exc("titles")])
  );
  if (F.titles?.employer?.concept) ns("titles", [F.titles.employer.concept], REASON.employer);
  /* keywords: one group of words each (any word of a group), the words in no group one more group */
  const groups = (Array.isArray(F.key?.groups) ? F.key.groups : []).map(texts).filter(g => g.length),
    grouped = new Set(groups.flat().map(w => w.toLowerCase()));
  const loose = texts([...texts(c.keywords), ...inc("key")]).filter(w => !grouped.has(w.toLowerCase()));
  for (const g of loose.length ? [...groups, loose] : groups) clauses.push(["key", `with ${or(quoted(g))}`]);
  /* companies: Moonshine's timing (current unless set), sent always; past also leaves out who works there now (paired first, as the
     titles); past companies alone as past */
  const comp = texts([...texts(c.companies), ...inc("comp")]),
    pastco = inc("pastco"),
    ct = comp.length ? when("comp") : "past";
  const companies = put(requirements, "companies", comp.length ? "comp" : "pastco", comp.length ? comp : pastco);
  if (companies.length) {
    requirements.company_timing = ct;
    clauses.push([
      "comp",
      `${{ current: "who work at", past: "who worked at", any: "who work or worked at" }[ct]} ${or(companies)}`
    ]);
  }
  if (comp.length && pastco.length) ns("pastco", pastco, REASON.pastco);
  put(
    requirements,
    "exclude_companies",
    "comp",
    texts([...(comp.length && ct === "past" ? companies : []), ...exc("comp")])
  );
  /* where they live: the list locations hold the postal codes too (the screen's pdlBody), and the service has no postal code. One place
     of the service per word sent; a place past the limit is named, and is not in the sentence either */
  const zips = new Set(inc("zip").map(z => z.toLowerCase()));
  /** @type {Map<string, ReturnType<typeof placesOf>>} */
  const byWord = new Map();
  for (const x of placesOf(texts([...inc("loc"), ...texts(c.locations).filter(v => !zips.has(v.toLowerCase()))])))
    byWord.set(x.send.toLowerCase(), [...(byWord.get(x.send.toLowerCase()) || []), x]);
  const placeLists = [...byWord.values()],
    places = placeLists.slice(0, FIELD_MAX).flat(),
    cutPlaces = placeLists.slice(FIELD_MAX).flat();
  if (places.length) {
    requirements.locations = placeLists.slice(0, FIELD_MAX).map(g => g[0].send);
    clauses.push(["loc", `located in ${or(places.map(x => x.value))}`]);
  }
  if (cutPlaces.length)
    ns(
      "loc",
      cutPlaces.map(x => x.value),
      REASON.cut(FIELD_MAX)
    );
  for (const why of new Set(places.flatMap(x => x.approx)))
    ns(
      "loc",
      places.filter(x => x.approx.includes(why)).map(x => x.value),
      why,
      true
    );
  /* languages: the screen's are any one of them; the service asks for every language it is given, so one only is a requirement */
  const langVals = texts([...texts(c.languages), ...inc("lang")]),
    langs = texts(langVals.map(langOf)),
    scripts = langVals.filter(v => langOf(v) !== v);
  if (langs.length === 1) requirements.languages = [{ language: langs[0] }];
  if (langs.length) clauses.push(["lang", `who speak ${or(langs)}`]);
  if (langs.length > 1) ns("lang", langs, REASON.anyLang, true);
  if (scripts.length) ns("lang", scripts, REASON.script, true);
  /* years: the field's range [from, to or null], else yearsMin, as whole years of the service's 0 to 60, from no more than to; anything
     else is refused, never changed to fit (0 as from is no minimum) */
  const r = Array.isArray(F.years?.range) ? F.years.range : [c.yearsMin ?? null, null],
    ok = (/** @type {number | null} */ v) => v == null || (Number.isInteger(v) && v >= 0 && v <= 60);
  if (!ok(r[0]) || !ok(r[1]) || (r[0] != null && r[1] != null && r[0] > r[1]))
    throw new ConnectorError(
      "invalid",
      "the years of experience are whole years of 0 to 60, the first no more than the second"
    );
  const lo = r[0] != null && r[0] > 0 ? r[0] : null,
    hi = r[1] ?? null;
  if (lo != null) requirements.min_experience_years = lo;
  if (hi != null) requirements.max_experience_years = hi;
  if (lo != null || hi != null) clauses.push(["years", yearsWords([lo ?? 0, hi])]);
  const schools = put(requirements, "universities", "school", inc("school")),
    degrees = put(requirements, "degrees", "degree", inc("degree"));
  if (schools.length) clauses.push(["school", `who studied at ${or(schools)}`]);
  if (degrees.length) clauses.push(["degree", `with a degree ${or(degrees)}`]);
  /* the function and the company type: in the sentence, as search() always sent them */
  for (const id of ["func", "ctype"]) {
    const v = inc(id);
    if (v.length) {
      clauses.push([id, CLAUSE[id](or(v))]);
      ns(id, v, REASON.text, true);
    }
  }
  /* the preferences */
  const skills = put(preferences, "skills", "skills", texts([...texts(c.skills), ...inc("skills")]));
  if (skills.length) clauses.push(["skills", `skilled in ${or(skills)}`]);
  const inds = put(preferences, "industries", "ind", texts([...texts(c.industries), ...inc("ind")]));
  if (inds.length) clauses.push(["ind", `in the industry ${or(inds)}`]);
  const levels = inc("level"),
    seniority = [...new Set(levels.map(seniorityOf).filter(x => x !== null))];
  if (seniority.length) {
    preferences.seniority = seniority;
    clauses.push(["level", CLAUSE.level(or(levels.filter(v => seniorityOf(v))))]);
  }
  if (levels.some(v => !seniorityOf(v)))
    ns(
      "level",
      levels.filter(v => !seniorityOf(v)),
      REASON.value
    );
  const sizes = sizesOf(inc("csize"));
  if (sizes.exact.size) {
    preferences.company_size = [...sizes.exact.keys()];
    clauses.push(["csize", CLAUSE.csize(or([...sizes.exact.values()].flat()))]);
  }
  for (const [size, vals] of sizes.near) ns("csize", vals, REASON.size(size));
  if (sizes.none.length) ns("csize", sizes.none, REASON.value);
  /* every left-out value the service cannot leave out, and every other field with a value */
  for (const id of Object.keys(F)) {
    if (!EXCLUDED.has(id) && exc(id).length) ns(id, exc(id), REASON.exclude);
    if (!SENT.has(id) && (inc(id).length || F[id]?.range)) ns(id, inc(id), REASON.noField);
  }
  if (!clauses.length) throw new ConnectorError("invalid", "give at least one criterion the people search can use");
  /* the sentence: whole clauses while they fit; one left out is named */
  let query = "Find people";
  for (const [id, words] of clauses) {
    const next = `${query}${query === "Find people" ? " " : ", "}${words}`;
    if (next.length + 1 > QUERY_MAX) {
      if (!notSearched.some(x => x.id === id && x.reason === REASON.long)) ns(id, [], REASON.long);
      continue;
    }
    query = next;
  }
  if (query === "Find people")
    throw new ConnectorError(
      "invalid",
      `this search does not fit the people search's sentence of ${QUERY_MAX} characters`
    );
  return {
    body: {
      query: `${query}.`,
      ...(Object.keys(requirements).length ? { requirements } : {}),
      ...(Object.keys(preferences).length ? { preferences } : {})
    },
    notSearched
  };
}

/* ---- what the service's checks left out ---- */

/** The service's requirement field -> the screen's words (its `removed` names each requirement `<field>: <values>`).
    @type {Record<string, string>} */
const CHECKS = {
  locations: "Locations",
  titles: "Job titles",
  exclude_titles: "Current job title other than",
  companies: "Companies",
  exclude_companies: "Current company other than",
  languages: "Spoken languages",
  min_experience_years: "Years of experience, at least",
  max_experience_years: "Years of experience, at most",
  universities: "Schools",
  degrees: "Degrees",
  skills: "Skills"
};
/** @param {unknown} v */
const count = v => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : 0);
/** A finished search's `removed` (each requirement with the people it left out: not_met, the profile says otherwise; not_shown, the profile
    does not say) -> { filtered, leftOutBy } of the contract: leftOutBy one line a requirement that left somebody out, in the screen's
    words; filtered the most of one line (a person who missed two requirements counts on both, so it is the fewest people that can have
    been left out). {} when the answer has no `removed` (a search before the service gave it).
    @param {{ removed?: unknown } | null | undefined} r
    @returns {{ filtered?: number, leftOutBy?: { label: string, notMet: number, notShown: number }[] }} */
export function leftOutOf(r) {
  if (!r || !Array.isArray(r.removed)) return {};
  const leftOutBy = records(r.removed)
    .flatMap(({ requirement, not_met, not_shown }) =>
      typeof requirement === "string" && count(not_met) + count(not_shown) > 0
        ? [{ requirement, not_met, not_shown }]
        : []
    )
    .map(x => {
      const at = x.requirement.indexOf(": "),
        field = at > 0 ? x.requirement.slice(0, at) : "";
      return {
        label: CHECKS[field] ? `${CHECKS[field]}: ${x.requirement.slice(at + 2)}` : x.requirement,
        notMet: count(x.not_met),
        notShown: count(x.not_shown)
      };
    });
  return {
    filtered: Math.max(0, ...leftOutBy.map(x => x.notMet + x.notShown)),
    ...(leftOutBy.length ? { leftOutBy } : {})
  };
}
