/* What the connector sends the service's search (POST /searches): its query, requirements and preferences.

   bodyOf({ sections, keywords }) -> { query, requirements?, preferences? } or throws ConnectorError invalid: the body of search(), from the
   seven sections of "Select manually" (public/app/ui/lists.js) and the keywords.
     query         one plain-English sentence holding the keywords and every value of every section
     requirements  locations  <- loc (where a person lives: the service's "cities, regions or countries"), each as placeOf words it
     preferences   industries <- ind; seniority <- level and company_size <- csize, where a value has one of the service's own
                   (seniorityOf, sizeOf below); any other value is in the sentence only
   func, ctype and lang have no field of the service: they are in the sentence only.

   criteriaBody(criteria) -> { body: { query, requirements?, preferences? }, notSearched } or throws ConnectorError invalid: the body of
   searchCriteria(), from a need's criteria (the contract's CRITERIA: the screen's lists and its fields). Each field goes to the service's
   field of the same meaning, as the recruiter set it:
     requirements  every person returned is checked against each; a profile that does not show one leaves the person out (the
                   service's default; include_not_shown is never sent)
       locations                 <- loc (and the list locations, less the postal codes), each as placeOf words it
       titles, title_timing      <- titles: current (Moonshine's default) and any as they are; past as any, with the same titles in
                                    exclude_titles: held before and not now (the service has no past for a title)
       exclude_titles            <- the left-out titles (Moonshine leaves out a current title, as the service does)
       companies, company_timing <- comp, its timing always sent (the service's default is any, Moonshine's current); with no comp,
                                    the past companies, as past
       exclude_companies         <- the left-out companies (Moonshine leaves out a current company, as the service does)
       languages                 <- lang, each one required (the service asks for every language it is given); never a min_level:
                                    the criteria carry no level
       min/max_experience_years  <- years (its range, else yearsMin)
       universities <- school; degrees <- degree
     preferences   rank people higher, never leave anyone out
       skills <- skills (as a requirement the service asks for every skill; Moonshine asks for any one of them)
       industries <- ind; seniority <- level; company_size <- csize
     query         one sentence of every value sent, and the keywords (the service has no field for them: it reads them here)
   notSearched names, with why, what none of these carries: a left-out value of any other field, a field the service has no filter for,
   the values past the service's most of one field, a seniority or a company size the service has not, an employer kind, and the past
   companies beside companies. */

import { ConnectorError } from "../../../../server/connectors/errors.mjs";
import { SECTIONS } from "../../../../server/connectors/contracts/people-search.mjs";

/** The service's longest query and its most values of one field (its most languages: LANGS_MAX). */
export const QUERY_MAX = 4000;
export const FIELD_MAX = 25;
export const LANGS_MAX = 10;

/** lists.js seniority -> the service's seniority; a value that is the service's own word (Entry, VP, CXO, Lead) is read too. */
export const SENIORITY = Object.freeze({ "Entry-level": "entry", Training: "entry", Senior: "senior", Manager: "manager", Director: "director", "Vice President (VP)": "vp", "Chief X Officer (CxO)": "cxo" });
const SENIORITIES = ["entry", "senior", "lead", "manager", "director", "vp", "cxo"];
export const seniorityOf = (v) => SENIORITY[v] || (SENIORITIES.includes(String(v).toLowerCase()) ? String(v).toLowerCase() : null);
/** A company size of the screen ("51-200 employees", "51 to 200", "10,001+ employees", "Self-employed") -> the service's bucket that holds
    its smallest size; the screen's 201-500 and 501-1000 are both the service's 201-1000, its 5001-10,000 and 10,001+ both 5001+. */
const SIZES = [[10, "1-10"], [50, "11-50"], [200, "51-200"], [1000, "201-1000"], [5000, "1001-5000"], [Infinity, "5001+"]];
export function sizeOf(v) {
  if (/^self-employed$/i.test(String(v).trim())) return "1-10";
  const n = Number(((/\d[\d,.]*/.exec(String(v)) || [""])[0]).replace(/[,.]/g, ""));
  return n >= 1 ? SIZES.find(([most]) => n <= most)[1] : null;
}
/** The words a profile's place holds of a place: the service finds them, whole, in where a person lives. A place of LinkedIn's list loses
    "Greater", "Area" and what follows its first comma ("Antwerp Area, Belgium" -> "Antwerp"; "Birmingham, United Kingdom" -> "Birmingham":
    a profile writes "Birmingham, England, United Kingdom"). */
export const placeOf = (v) => String(v).split(",")[0].replace(/^greater\s+/i, "").replace(/\s+(metropolitan\s+)?area$/i, "").trim() || String(v).trim();

const CLAUSE = {
  level: (v) => `at the seniority ${v}`,
  func: (v) => `in the job function ${v}`,
  ind: (v) => `in the industry ${v}`,
  csize: (v) => `at a company of ${v}`,
  ctype: (v) => `at a company that is a ${v}`,
  loc: (v) => `located in ${v}`,
  lang: (v) => `who speak ${v}`,
};
const ORDER = ["level", "func", "ind", "csize", "ctype", "loc", "lang"];
const or = (vals) => (vals.length === 1 ? vals[0] : `${vals.slice(0, -1).join(", ")} or ${vals.at(-1)}`);
const and = (vals) => (vals.length === 1 ? vals[0] : `${vals.slice(0, -1).join(", ")} and ${vals.at(-1)}`);
const short = (v) => String(v).slice(0, 60);
const uniq = (xs) => { const seen = new Set(); return xs.filter((x) => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); };

export function bodyOf({ sections = {}, keywords } = {}) {
  for (const s of Object.keys(sections)) if (!SECTIONS.includes(s)) throw new ConnectorError("invalid", `no section ${short(s)}`);
  const vals = Object.fromEntries(SECTIONS.map((s) => [s, [...new Set((sections[s] || []).map((v) => String(v).trim()).filter(Boolean))]]));
  const k = typeof keywords === "string" ? keywords.trim().replace(/\s+/g, " ") : "";
  const clauses = ORDER.filter((s) => vals[s].length).map((s) => CLAUSE[s](or(vals[s])));
  if (!k && !clauses.length) throw new ConnectorError("invalid", "add a keyword or a value of a section");
  const query = `Find people${k ? ` matching "${k}"` : ""}${k && clauses.length ? ", " : clauses.length ? " " : ""}${clauses.join(", ")}.`;
  if (query.length > QUERY_MAX) throw new ConnectorError("invalid", `this search is too long for the people search: ${QUERY_MAX} characters at most`);
  const field = (list, what) => {
    if (list.length > FIELD_MAX) throw new ConnectorError("invalid", `too many ${what} for the people search: ${FIELD_MAX} at most`);
    return list;
  };
  const requirements = {}, preferences = {};
  if (vals.loc.length) requirements.locations = field(uniq(vals.loc.map(placeOf)), "locations");
  if (vals.ind.length) preferences.industries = field(vals.ind, "industries");
  const seniority = [...new Set(vals.level.map(seniorityOf).filter(Boolean))];
  if (seniority.length) preferences.seniority = seniority;
  const size = [...new Set(vals.csize.map(sizeOf).filter(Boolean))];
  if (size.length) preferences.company_size = size;
  return {
    query,
    ...(Object.keys(requirements).length ? { requirements } : {}),
    ...(Object.keys(preferences).length ? { preferences } : {}),
  };
}

/* ---- criteriaBody ---- */

/** The words of the screen's fields (data.js groups), for notSearched. */
const LABELS = { titles: "Job titles", loc: "Locations", zip: "Postal code", comp: "Companies", pastco: "Past companies", school: "Schools", degree: "Degrees",
  field: "Fields of study", ind: "Industries", level: "Seniority", func: "Function", lang: "Spoken languages", skills: "Skills and assessments", key: "Keywords",
  years: "Years of experience", yrsco: "Years in current company", yrspos: "Years in current position", csize: "Company sizes", ctype: "Company types",
  grad: "Year of graduation", plang: "Profile languages", emp: "Employment type", work: "Workplace types", spot: "Spotlights", net: "Network relationships",
  ract: "Recruiting activity", seen: "Hide previously viewed" };
const REASON = {
  noField: "the people search has no filter for it",
  exclude: "the people search can leave out only a current job title or a current company",
  value: "the people search has no such value",
  cut: (n) => `the people search takes at most ${n} values of one field`,
  employer: "the people search has no filter for the kind of employer",
  pastco: "the people search takes one list of companies: the Companies field was sent",
  long: `the people search takes a sentence of at most ${QUERY_MAX} characters`,
};
/** The fields criteriaBody sends; every other field with a value is named in notSearched. */
const SENT = new Set(["titles", "loc", "comp", "pastco", "lang", "years", "school", "degree", "skills", "ind", "level", "csize", "key"]);
/** The fields whose left-out values are sent (as exclude_titles and exclude_companies). */
const EXCLUDED = new Set(["titles", "comp"]);
/* a value of the screen at most 200 characters (the service's longest value); "Chinese - Simplified" (LinkedIn's list) is the language Chinese */
const texts = (v) => uniq((Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().slice(0, 200)));
const langOf = (v) => v.replace(/\s+-\s+.*$/, "");
const yearsWords = ([lo, hi]) => (hi == null ? `with at least ${lo} years of experience` : lo ? `with ${lo} to ${hi} years of experience` : `with at most ${hi} years of experience`);
const quoted = (ws) => ws.map((w) => `"${w}"`);

export function criteriaBody(criteria) {
  const c = criteria && typeof criteria === "object" ? criteria : {}, F = c.fields && typeof c.fields === "object" ? c.fields : {};
  const inc = (id) => texts(F[id]?.inc), exc = (id) => texts(F[id]?.exc);
  const notSearched = [], ns = (id, values, reason) => notSearched.push({ id, label: LABELS[id] || id, ...(values.length ? { values } : {}), reason });
  const requirements = {}, preferences = {}, clauses = [];
  /* a list of the service holds at most `most` values: the rest is named, never sent */
  const put = (to, key, id, values, most = FIELD_MAX) => { if (!values.length) return []; to[key] = values.slice(0, most); if (values.length > most) ns(id, values.slice(most), REASON.cut(most)); return to[key]; };

  /* titles: current or any as the service's timing; past as any, less the people who hold the title now */
  const when = (id) => (F[id]?.when === "past" || F[id]?.when === "any" ? F[id].when : "current");
  const titles = put(requirements, "titles", "titles", texts([...texts(c.titles), ...inc("titles")]));
  if (titles.length) {
    requirements.title_timing = when("titles") === "current" ? "current" : "any";
    clauses.push(["titles", `${{ current: "who work as", past: "who worked as", any: "who work or worked as" }[when("titles")]} ${or(titles)}`]);
  }
  put(requirements, "exclude_titles", "titles", texts([...exc("titles"), ...(when("titles") === "past" ? titles : [])]));
  if (F.titles?.employer?.concept) ns("titles", [F.titles.employer.concept], REASON.employer);
  /* keywords: one group of words each (any word of a group), the words in no group one more group */
  const groups = (Array.isArray(F.key?.groups) ? F.key.groups : []).map(texts).filter((g) => g.length), grouped = new Set(groups.flat().map((w) => w.toLowerCase()));
  const loose = texts([...texts(c.keywords), ...inc("key")]).filter((w) => !grouped.has(w.toLowerCase()));
  for (const g of loose.length ? [...groups, loose] : groups) clauses.push(["key", `with ${or(quoted(g))}`]);
  /* companies: Moonshine's timing (current unless set), sent always; past companies alone as past */
  const comp = texts([...texts(c.companies), ...inc("comp")]), pastco = inc("pastco");
  const companies = put(requirements, "companies", comp.length ? "comp" : "pastco", comp.length ? comp : pastco);
  if (companies.length) {
    const t = comp.length ? when("comp") : "past";
    requirements.company_timing = t;
    clauses.push(["comp", `${{ current: "who work at", past: "who worked at", any: "who work or worked at" }[t]} ${or(companies)}`]);
  }
  if (comp.length && pastco.length) ns("pastco", pastco, REASON.pastco);
  put(requirements, "exclude_companies", "comp", exc("comp"));
  /* where they live: the list locations hold the postal codes too (the screen's pdlBody), and the service has no postal code */
  const zips = new Set(inc("zip").map((z) => z.toLowerCase()));
  const places = texts([...inc("loc"), ...texts(c.locations).filter((v) => !zips.has(v.toLowerCase()))]);
  if (put(requirements, "locations", "loc", uniq(places.map(placeOf))).length) clauses.push(["loc", `located in ${or(places)}`]);
  const langs = put(requirements, "languages", "lang", texts([...texts(c.languages), ...inc("lang")].map(langOf)), LANGS_MAX);
  if (langs.length) { requirements.languages = langs.map((language) => ({ language })); clauses.push(["lang", `who speak ${and(langs)}`]); }
  /* years: the field's range [from, to or null], else yearsMin; the service's 0 to 60 */
  const r = Array.isArray(F.years?.range) ? F.years.range : [c.yearsMin ?? null, null];
  const lo = Number.isFinite(r[0]) && r[0] > 0 ? Math.min(60, Math.floor(r[0])) : null, hi = Number.isFinite(r[1]) ? Math.min(60, Math.max(lo ?? 0, Math.floor(r[1]))) : null;
  if (lo != null) requirements.min_experience_years = lo;
  if (hi != null) requirements.max_experience_years = hi;
  if (lo != null || hi != null) clauses.push(["years", yearsWords([lo ?? 0, hi])]);
  const schools = put(requirements, "universities", "school", inc("school")), degrees = put(requirements, "degrees", "degree", inc("degree"));
  if (schools.length) clauses.push(["school", `who studied at ${or(schools)}`]);
  if (degrees.length) clauses.push(["degree", `with a degree ${or(degrees)}`]);
  /* the preferences */
  const skills = put(preferences, "skills", "skills", texts([...texts(c.skills), ...inc("skills")]));
  if (skills.length) clauses.push(["skills", `skilled in ${or(skills)}`]);
  const inds = put(preferences, "industries", "ind", texts([...texts(c.industries), ...inc("ind")]));
  if (inds.length) clauses.push(["ind", `in the industry ${or(inds)}`]);
  for (const [id, key, of, most] of [["level", "seniority", seniorityOf, 7], ["csize", "company_size", sizeOf, 6]]) {
    const vals = inc(id), mapped = [...new Set(vals.map(of).filter(Boolean))].slice(0, most), none = vals.filter((v) => !of(v));
    if (mapped.length) { preferences[key] = mapped; clauses.push([id, CLAUSE[id](or(vals.filter(of)))]); }
    if (none.length) ns(id, none, REASON.value);
  }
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
    if (next.length + 1 > QUERY_MAX) { if (!notSearched.some((x) => x.id === id && x.reason === REASON.long)) ns(id, [], REASON.long); continue; }
    query = next;
  }
  return {
    body: { query: `${query}.`, ...(Object.keys(requirements).length ? { requirements } : {}), ...(Object.keys(preferences).length ? { preferences } : {}) },
    notSearched,
  };
}

/* ---- what the service's checks left out ---- */

/** The service's requirement field -> the screen's words (its `removed` names each requirement `<field>: <values>`). */
const CHECKS = { locations: "Locations", titles: "Job titles", exclude_titles: "Current job title other than", companies: "Companies",
  exclude_companies: "Current company other than", languages: "Spoken languages", min_experience_years: "Years of experience, at least",
  max_experience_years: "Years of experience, at most", universities: "Schools", degrees: "Degrees", skills: "Skills" };
const count = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
/** A finished search's `removed` (each requirement with the people it left out: not_met, the profile says otherwise; not_shown, the profile
    does not say) -> { filtered, leftOutBy } of the contract: leftOutBy one line a requirement that left somebody out, in the screen's
    words; filtered the most of one line (a person who missed two requirements counts on both, so it is the fewest people that can have
    been left out). {} when the answer has no `removed` (a search before the service gave it). */
export function leftOutOf(r) {
  if (!r || !Array.isArray(r.removed)) return {};
  const leftOutBy = r.removed.filter((x) => x && typeof x.requirement === "string" && count(x.not_met) + count(x.not_shown) > 0).map((x) => {
    const at = x.requirement.indexOf(": "), field = at > 0 ? x.requirement.slice(0, at) : "";
    return { label: CHECKS[field] ? `${CHECKS[field]}: ${x.requirement.slice(at + 2)}` : x.requirement, notMet: count(x.not_met), notShown: count(x.not_shown) };
  });
  return { filtered: Math.max(0, ...leftOutBy.map((x) => x.notMet + x.notShown)), ...(leftOutBy.length ? { leftOutBy } : {}) };
}
