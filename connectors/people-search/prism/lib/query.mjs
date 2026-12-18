/* What the connector sends the service's search (POST /searches): its query, requirements and preferences. The rule throughout: the
   service gets neither more nor less than what the recruiter sees, and anything only near it is named in notSearched (approximate: true).

   bodyOf({ sections, keywords }) -> { query, requirements?, preferences? } or throws ConnectorError invalid: the body of search(), from the
   seven sections of "Select manually" (public/app/ui/lists.js) and the keywords.
     query         one plain-English sentence holding the keywords and every value of every section
     requirements  locations  <- loc, as placesOf sends them (search() keeps the people of keepPlaces)
     preferences   industries <- ind; seniority <- level and company_size <- csize, where a value has the service's own exactly
                   (seniorityOf, sizesOf below); any other value is in the sentence only
   func, ctype and lang have no field of the service: they are in the sentence only.

   criteriaBody(criteria) -> { body: { query, requirements?, preferences? }, notSearched, places } or throws ConnectorError invalid: the
   body of searchCriteria(), from a need's criteria (the contract's CRITERIA: the screen's lists and its fields). Each field goes to the
   service's field of the same meaning, as the recruiter set it:
     requirements  every person returned is checked against each; a profile that does not show one leaves the person out (the
                   service's default; include_not_shown is never sent)
       locations                 <- loc (and the list locations, less the postal codes), as placesOf sends them; searchCriteria()
                                    keeps the people of keepPlaces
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

import { ConnectorError } from "../../../../server/connectors/errors.mjs";
import { SECTIONS } from "../../../../server/connectors/contracts/people-search.mjs";

/** The service's longest query and its most values of one field (its most languages: LANGS_MAX). */
export const QUERY_MAX = 4000;
export const FIELD_MAX = 25;
export const LANGS_MAX = 10;

/** lists.js seniority -> the service's seniority, where the two are the same; a value that is the service's own word (Entry, VP, CXO,
    Lead) is read too. Unpaid, Training, Partner and Owner have none. */
export const SENIORITY = Object.freeze({ "Entry-level": "entry", Senior: "senior", Manager: "manager", Director: "director", "Vice President (VP)": "vp", "Chief X Officer (CxO)": "cxo" });
const SENIORITIES = ["entry", "senior", "lead", "manager", "director", "vp", "cxo"];
export const seniorityOf = (v) => SENIORITY[v] || (SENIORITIES.includes(String(v).toLowerCase()) ? String(v).toLowerCase() : null);

/* Company sizes: the screen's buckets by their smallest size (Self-employed 0, within 1-10), and the service's bucket each is part of. */
const SCREEN_SIZES = [1, 11, 51, 201, 501, 1001, 5001, 10001];
const SERVICE_SIZE = { 0: "1-10", 1: "1-10", 11: "11-50", 51: "51-200", 201: "201-1000", 501: "201-1000", 1001: "1001-5000", 5001: "5001+", 10001: "5001+" };
const sizeLow = (v) => {
  if (/^self-employed$/i.test(String(v).trim())) return 0;
  const n = Number(((/\d[\d,.]*/.exec(String(v)) || [""])[0]).replace(/[,.]/g, ""));
  return SCREEN_SIZES.includes(n) ? n : null;
};
/** The company sizes of the screen ("51-200 employees", "51 to 200", "10,001+ employees", "Self-employed") -> { exact, near, none }:
    exact the service's sizes the screen's make exactly (201-500 and 501-1000 together make 201-1000; Self-employed is within 1-10), each
    with the screen's values; near the screen's values only part of a size of the service, by that size; none the values of no size. */
export function sizesOf(vals) {
  const low = new Map(vals.map((v) => [v, sizeLow(v)])), chosen = new Set(low.values()), exact = new Map(), near = new Map(), none = [];
  for (const [v, n] of low) {
    if (n == null) { none.push(v); continue; }
    const b = SERVICE_SIZE[n], whole = SCREEN_SIZES.filter((m) => SERVICE_SIZE[m] === b).every((m) => chosen.has(m));
    const to = whole ? exact : near;
    to.set(b, [...(to.get(b) || []), v]);
  }
  return { exact, near, none };
}

/* The service's way of reading words (its phrases.ts fold and hasPhrase): lower case, accents and punctuation folded, whole words. */
const fold = (t) => ` ${String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}+#.]+/gu, " ").replace(/\.+(?=\s|$)/g, " ").trim()} `;
export const hasPhrase = (text, phrase) => { const n = fold(phrase).trim(); return !!text && !!n && fold(text).includes(` ${n} `); };
/* the countries' English names, from the runtime's own region names (no list kept here) */
let COUNTRIES = null;
const isCountry = (v) => {
  if (!COUNTRIES) {
    const names = new Intl.DisplayNames(["en"], { type: "region" }), L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    COUNTRIES = new Set([...L].flatMap((a) => [...L].map((b) => { try { const n = names.of(a + b); return n && n !== a + b ? fold(n) : null; } catch { return null; } })).filter(Boolean));
  }
  return COUNTRIES.has(fold(v));
};
const AREA_REASON = {
  near: "asked as the town's own name: a town of the area under another name is not found",
  anywhere: "asked as the town's own name: a town of the area under another name is not found, and a place of the same name elsewhere is",
};
/** The places of a search as the service checks them: it looks for a place's words, whole and together, in where a person lives (its
    locations.ts and requirements.ts), and a profile writes "Town, Region, Country".
      - "Greater" and "Area" go from a part ("Antwerp Area" -> Antwerp), and a part that is only "Metropolitan": the place is then named
        approximate (approx), as a town of the area under another name is not found;
      - a place whose second part is a country ("Birmingham, United Kingdom", "Antwerp Area, Belgium") is sent as its first part, and a
        person returned is kept only when where they live names that country (keepPlaces): a profile puts its region between the two;
      - any other place is sent whole ("Portland, Maine", "Guangzhou, Guangdong, China"): the profile holds its words together.
    -> [{ value, send, country?, approx? }], one a place (send: what the service gets). */
export function placesOf(values) {
  return values.map((value) => {
    const parts = String(value).split(",").map((x) => x.trim()).filter((x) => x && !/^metropolitan$/i.test(x));
    const bare = parts.map((x) => x.replace(/^greater\s+/i, "").replace(/\s+(metropolitan\s+)?area$/i, "").trim() || x);
    const approx = bare.some((x, i) => x !== parts[i]) ? (bare.length > 1 ? AREA_REASON.near : AREA_REASON.anywhere) : null;
    const town = bare.length > 1 && isCountry(bare[1]);
    return { value, send: town ? bare[0] : bare.join(", "), ...(town ? { country: bare[1] } : {}), ...(approx ? { approx } : {}) };
  });
}
/** The people a page keeps of the places of placesOf: one returned for a place sent as its town is kept when where they live names its
    country (or a place sent whole); one whose place names no country is not shown, one that names another is not met.
    -> { people, line: { label, notMet, notShown } | null } (null when no place was sent as its town). */
export function keepPlaces(people, places) {
  const towns = places.filter((x) => x.country), whole = places.filter((x) => !x.country).map((x) => x.send);
  if (!towns.length) return { people, line: null };
  const line = { label: `Locations, their country: ${towns.map((x) => x.value).join("; ")}`, notMet: 0, notShown: 0 }, kept = [];
  for (const p of people) {
    const at = (p && p.location) || "", near = towns.filter((x) => hasPhrase(at, x.send));
    if (!near.length || near.some((x) => hasPhrase(at, x.country)) || whole.some((w) => hasPhrase(at, w))) { kept.push(p); continue; }
    if (at.includes(",")) line.notMet += 1; else line.notShown += 1;
  }
  return { people: kept, line };
}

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
  if (vals.loc.length) requirements.locations = field(uniq(placesOf(vals.loc).map((x) => x.send)), "locations");
  if (vals.ind.length) preferences.industries = field(vals.ind, "industries");
  const seniority = [...new Set(vals.level.map(seniorityOf).filter(Boolean))];
  if (seniority.length) preferences.seniority = seniority;
  const size = [...sizesOf(vals.csize).exact.keys()];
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
  anyLang: "any of these is asked in the text, not as a strict filter: the people search would ask for every one",
  script: "asked as the language, not its script",
  text: "asked in the text, not filtered: the people search has no filter for it",
  size: (b) => `approximate: the people search's nearest company size is ${b} employees, so it is not asked`,
};
/** The fields criteriaBody sends (func and ctype in the sentence only); every other field with a value is named in notSearched. */
const SENT = new Set(["titles", "loc", "comp", "pastco", "lang", "years", "school", "degree", "skills", "ind", "level", "csize", "key", "func", "ctype"]);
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
  const notSearched = [], ns = (id, values, reason, approximate = false) => notSearched.push({ id, label: LABELS[id] || id, ...(values.length ? { values } : {}), reason, ...(approximate ? { approximate: true } : {}) });
  const requirements = {}, preferences = {}, clauses = [];
  /* a list of the service holds at most `most` values: the rest is named, never sent */
  const put = (to, key, id, values, most = FIELD_MAX) => { if (!values.length) return []; to[key] = values.slice(0, most); if (values.length > most) ns(id, values.slice(most), REASON.cut(most)); return to[key]; };

  /* titles: current or any as the service's timing; past as any, and each title sent is left out of the current job: the pairs come
     first in exclude_titles, so the limit never sends a title without its exclusion */
  const when = (id) => (F[id]?.when === "past" || F[id]?.when === "any" ? F[id].when : "current");
  const titles = put(requirements, "titles", "titles", texts([...texts(c.titles), ...inc("titles")]));
  if (titles.length) {
    requirements.title_timing = when("titles") === "current" ? "current" : "any";
    clauses.push(["titles", `${{ current: "who work as", past: "who worked as", any: "who work or worked as" }[when("titles")]} ${or(titles)}`]);
  }
  put(requirements, "exclude_titles", "titles", texts([...(when("titles") === "past" ? titles : []), ...exc("titles")]));
  if (F.titles?.employer?.concept) ns("titles", [F.titles.employer.concept], REASON.employer);
  /* keywords: one group of words each (any word of a group), the words in no group one more group */
  const groups = (Array.isArray(F.key?.groups) ? F.key.groups : []).map(texts).filter((g) => g.length), grouped = new Set(groups.flat().map((w) => w.toLowerCase()));
  const loose = texts([...texts(c.keywords), ...inc("key")]).filter((w) => !grouped.has(w.toLowerCase()));
  for (const g of loose.length ? [...groups, loose] : groups) clauses.push(["key", `with ${or(quoted(g))}`]);
  /* companies: Moonshine's timing (current unless set), sent always; past also leaves out who works there now (paired first, as the
     titles); past companies alone as past */
  const comp = texts([...texts(c.companies), ...inc("comp")]), pastco = inc("pastco"), ct = comp.length ? when("comp") : "past";
  const companies = put(requirements, "companies", comp.length ? "comp" : "pastco", comp.length ? comp : pastco);
  if (companies.length) {
    requirements.company_timing = ct;
    clauses.push(["comp", `${{ current: "who work at", past: "who worked at", any: "who work or worked at" }[ct]} ${or(companies)}`]);
  }
  if (comp.length && pastco.length) ns("pastco", pastco, REASON.pastco);
  put(requirements, "exclude_companies", "comp", texts([...(comp.length && ct === "past" ? companies : []), ...exc("comp")]));
  /* where they live: the list locations hold the postal codes too (the screen's pdlBody), and the service has no postal code. One place
     of the service per word sent; a place past the limit is named, and is not in the sentence either */
  const zips = new Set(inc("zip").map((z) => z.toLowerCase()));
  const byWord = new Map();
  for (const x of placesOf(texts([...inc("loc"), ...texts(c.locations).filter((v) => !zips.has(v.toLowerCase()))]))) byWord.set(x.send.toLowerCase(), [...(byWord.get(x.send.toLowerCase()) || []), x]);
  const placeLists = [...byWord.values()], places = placeLists.slice(0, FIELD_MAX).flat(), cutPlaces = placeLists.slice(FIELD_MAX).flat();
  if (places.length) { requirements.locations = placeLists.slice(0, FIELD_MAX).map((g) => g[0].send); clauses.push(["loc", `located in ${or(places.map((x) => x.value))}`]); }
  if (cutPlaces.length) ns("loc", cutPlaces.map((x) => x.value), REASON.cut(FIELD_MAX));
  for (const why of new Set(places.map((x) => x.approx).filter(Boolean))) ns("loc", places.filter((x) => x.approx === why).map((x) => x.value), why, true);
  /* languages: the screen's are any one of them; the service asks for every language it is given, so one only is a requirement */
  const langVals = texts([...texts(c.languages), ...inc("lang")]), langs = texts(langVals.map(langOf)), scripts = langVals.filter((v) => langOf(v) !== v);
  if (langs.length === 1) requirements.languages = [{ language: langs[0] }];
  if (langs.length) clauses.push(["lang", `who speak ${or(langs)}`]);
  if (langs.length > 1) ns("lang", langs, REASON.anyLang, true);
  if (scripts.length) ns("lang", scripts, REASON.script, true);
  /* years: the field's range [from, to or null], else yearsMin; the service's 0 to 60 */
  const r = Array.isArray(F.years?.range) ? F.years.range : [c.yearsMin ?? null, null];
  const lo = Number.isFinite(r[0]) && r[0] > 0 ? Math.min(60, Math.floor(r[0])) : null, hi = Number.isFinite(r[1]) ? Math.min(60, Math.max(lo ?? 0, Math.floor(r[1]))) : null;
  if (lo != null) requirements.min_experience_years = lo;
  if (hi != null) requirements.max_experience_years = hi;
  if (lo != null || hi != null) clauses.push(["years", yearsWords([lo ?? 0, hi])]);
  const schools = put(requirements, "universities", "school", inc("school")), degrees = put(requirements, "degrees", "degree", inc("degree"));
  if (schools.length) clauses.push(["school", `who studied at ${or(schools)}`]);
  if (degrees.length) clauses.push(["degree", `with a degree ${or(degrees)}`]);
  /* the function and the company type: in the sentence, as search() always sent them */
  for (const id of ["func", "ctype"]) { const v = inc(id); if (v.length) { clauses.push([id, CLAUSE[id](or(v))]); ns(id, v, REASON.text, true); } }
  /* the preferences */
  const skills = put(preferences, "skills", "skills", texts([...texts(c.skills), ...inc("skills")]));
  if (skills.length) clauses.push(["skills", `skilled in ${or(skills)}`]);
  const inds = put(preferences, "industries", "ind", texts([...texts(c.industries), ...inc("ind")]));
  if (inds.length) clauses.push(["ind", `in the industry ${or(inds)}`]);
  const levels = inc("level"), seniority = [...new Set(levels.map(seniorityOf).filter(Boolean))];
  if (seniority.length) { preferences.seniority = seniority; clauses.push(["level", CLAUSE.level(or(levels.filter(seniorityOf)))]); }
  if (levels.some((v) => !seniorityOf(v))) ns("level", levels.filter((v) => !seniorityOf(v)), REASON.value);
  const sizes = sizesOf(inc("csize"));
  if (sizes.exact.size) { preferences.company_size = [...sizes.exact.keys()]; clauses.push(["csize", CLAUSE.csize(or([...sizes.exact.values()].flat()))]); }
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
    if (next.length + 1 > QUERY_MAX) { if (!notSearched.some((x) => x.id === id && x.reason === REASON.long)) ns(id, [], REASON.long); continue; }
    query = next;
  }
  return {
    body: { query: `${query}.`, ...(Object.keys(requirements).length ? { requirements } : {}), ...(Object.keys(preferences).length ? { preferences } : {}) },
    notSearched,
    places,
  };
}

/* ---- what the service's checks left out ---- */

/** The service's requirement field -> the screen's words (its `removed` names each requirement `<field>: <values>`). */
const CHECKS = { locations: "Locations", titles: "Job titles", exclude_titles: "Current job title other than", companies: "Companies",
  exclude_companies: "Current company other than", languages: "Spoken languages", min_experience_years: "Years of experience, at least",
  max_experience_years: "Years of experience, at most", universities: "Schools", degrees: "Degrees", skills: "Skills" };
const count = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
/** A finished search's `removed` (each requirement with the people it left out: not_met, the profile says otherwise; not_shown, the profile
    does not say) and the line of the connector's own check (keepPlaces), if any -> { filtered, leftOutBy } of the contract: leftOutBy one
    line a check that left somebody out, in the screen's words; filtered the most of one line of the service (a person who missed two
    requirements counts on both, so it is the fewest people that can have been left out), plus the people of the connector's own line
    (never returned by the service, so never counted there). {} when neither says anything (a search before the service gave `removed`). */
export function leftOutOf(r, own = null) {
  const mine = own && own.notMet + own.notShown > 0 ? [own] : [];
  if ((!r || !Array.isArray(r.removed)) && !mine.length) return {};
  const theirs = (r && Array.isArray(r.removed) ? r.removed : []).filter((x) => x && typeof x.requirement === "string" && count(x.not_met) + count(x.not_shown) > 0).map((x) => {
    const at = x.requirement.indexOf(": "), field = at > 0 ? x.requirement.slice(0, at) : "";
    return { label: CHECKS[field] ? `${CHECKS[field]}: ${x.requirement.slice(at + 2)}` : x.requirement, notMet: count(x.not_met), notShown: count(x.not_shown) };
  });
  const leftOutBy = [...theirs, ...mine];
  return { filtered: Math.max(0, ...theirs.map((x) => x.notMet + x.notShown)) + mine.reduce((n, x) => n + x.notMet + x.notShown, 0), ...(leftOutBy.length ? { leftOutBy } : {}) };
}
