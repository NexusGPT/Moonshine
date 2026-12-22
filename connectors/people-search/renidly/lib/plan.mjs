/* Pure: no network, no database, no log, no clock.

   renidlyPlan(c) takes the criteria as criteriaOf of people-search.mjs cleans them ({ titles, skills, locations, companies, languages,
   industries, keywords, yearsMin, fields }) and gives
     { queries: [ { params } ],                 the vendor's filters of each query (PeopleSearchParams of renidly SDK 0.5.0), read in order
       after: { groups, languages, exclude },   checked on each row after reading (run.mjs afterCheck)
       notSearched: [ { id, label, values?, reason } ],
       keywordsCut: { groups, words, long } | null, wordsCut: [word], titlesCut: <titles left out by the cap> }
   S14: one query per title (`title` = that one title, current_only true for current titles), for each place, title, word, field and form.
   The calibrated rules (RESULT.md section 6, corrected by its section 10: a comma list of titles is NOT an OR); `current_only=true` keeps the current job; `summary` and
   `headline` need 3 characters and match the exact word; `geo_country_code` two letters; `speaks_language` an English language name;
   `experience_min_years` lost reference people (never sent); `skills` returned nobody (never sent). */

import { keyGroupsOf, whenOf, LIST_MAP } from "../../../../server/app/routes/v3/people-search.mjs";

/** @typedef {import("../../../../server/connectors/contracts/people-search.mjs").Criteria} Criteria */
/** The provider's filters of one query. @typedef {Record<string, string | number | boolean>} Params */
/** What is checked on each row after reading. @typedef {{ groups: string[][], languages: string[], exclude: string[] }} After */
/** What the checks read of a mapped person (map.mjs).
    @typedef {{ id?: string | null, handle?: string | null, linkedin?: string | null, headline?: string | null, summary?: string | null,
      title?: string | null, lite?: boolean, languages?: (string | null)[], skills?: string[],
      experience?: { title?: string | null, summary?: string | null }[] }} Checked */

/** The most queries of one run (docs/CONSTANTS.md row 21). */
export const RENIDLY_QUERIES_MAX = 12;
/** The vendor fields a keyword of the first group is searched in: without titles the words name the role (headline, then summary). */
export const RENIDLY_KEY_FIELDS = ["headline", "summary"];
/** With titles in the query the word is a context word: the summary only (RESULT.md section 4: 16 to 21 of 38 found there, 0 in descriptions). */
export const RENIDLY_KEY_FIELDS_WITH_TITLE = ["summary"];
/** The vendor refuses a summary or headline under 3 characters (shapes.json "summary under 3 characters"). */
export const RENIDLY_WORD_MIN = 3;

/* Countries: ISO 3166-1 alpha-2 codes (the standard's own list), each with its English, French and Dutch names. */
export const COUNTRIES = {
  BE: ["belgium", "belgique", "belgie", "belgië"],
  NL: ["netherlands", "the netherlands", "pays-bas", "nederland", "holland"],
  FR: ["france", "frankrijk"],
  LU: ["luxembourg", "luxemburg"],
  DE: ["germany", "allemagne", "duitsland"],
  GB: ["united kingdom", "uk", "royaume-uni", "verenigd koninkrijk", "great britain"],
  IE: ["ireland", "irlande", "ierland"],
  ES: ["spain", "espagne", "spanje"],
  PT: ["portugal"],
  IT: ["italy", "italie", "italië"],
  CH: ["switzerland", "suisse", "zwitserland"],
  AT: ["austria", "autriche", "oostenrijk"],
  PL: ["poland", "pologne", "polen"],
  DK: ["denmark", "danemark", "denemarken"],
  SE: ["sweden", "suède", "zweden"],
  NO: ["norway", "norvège", "noorwegen"],
  FI: ["finland", "finlande"],
  CZ: ["czech republic", "czechia", "république tchèque", "tchéquie", "tsjechië"],
  RO: ["romania", "roumanie", "roemenië"],
  GR: ["greece", "grèce", "griekenland"],
  US: ["united states", "usa", "états-unis", "verenigde staten"],
  CA: ["canada"],
  MA: ["morocco", "maroc", "marokko"],
  TN: ["tunisia", "tunisie", "tunesië"],
  IN: ["india", "inde"]
};
/* Languages: the English name the vendor's speaks_language takes, from the English, French or Dutch name. */
export const LANGUAGES = {
  Dutch: ["dutch", "néerlandais", "nederlands"],
  French: ["french", "français", "frans"],
  English: ["english", "anglais", "engels"],
  German: ["german", "allemand", "duits"],
  Spanish: ["spanish", "espagnol", "spaans"],
  Italian: ["italian", "italien", "italiaans"],
  Portuguese: ["portuguese", "portugais", "portugees"],
  Arabic: ["arabic", "arabe", "arabisch"],
  Polish: ["polish", "polonais", "pools"],
  Turkish: ["turkish", "turc", "turks"],
  Russian: ["russian", "russe", "russisch"],
  Chinese: ["chinese", "chinois", "chinees"],
  Japanese: ["japanese", "japonais", "japans"],
  Romanian: ["romanian", "roumain", "roemeens"]
};

/** Lower case, accents folded, single spaces. @param {unknown} s */
export const fold = s =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const COUNTRY_OF = new Map(Object.entries(COUNTRIES).flatMap(([cc, ns]) => ns.map(n => [fold(n), cc])));
const LANGUAGE_OF = new Map(Object.entries(LANGUAGES).flatMap(([en, ns]) => ns.map(n => [fold(n), en])));
/** The two-letter code of a country name (English, French or Dutch, any case or accents), or null. @param {unknown} v */
export const countryCode = v => COUNTRY_OF.get(fold(v)) ?? null;
/** The English name of a language (English, French or Dutch name), or the name as written when it is not in the table. @param {unknown} v */
export const languageName = v => LANGUAGE_OF.get(fold(v)) ?? String(v).trim();
/* Keyed by the folded name. */
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { moduleAsScript } from "../../../../scripts/lib/module-as-script.mjs";
export const LI_PLACES_FILE = new URL("../../../../public/app/ui/li-places.js", import.meta.url);
/** @returns {{ cc: string, names: Map<string, string> }} */
function readPlaces() {
  try {
    /** @type {{ window: { O01PLACES?: { country?: { code?: string }, places?: unknown[] } } }} */
    const box = { window: {} };
    runInNewContext(moduleAsScript(readFileSync(LI_PLACES_FILE, "utf8")), box, { timeout: 1000 });
    const L = box.window.O01PLACES;
    return {
      cc: (L && L.country && L.country.code) || "BE",
      names: new Map(
        (L && Array.isArray(L.places) ? L.places : []).flatMap(x =>
          Array.isArray(x) && typeof x[0] === "string" ? [[fold(x[0]), x[0]]] : []
        )
      )
    };
  } catch {
    return { cc: "BE", names: new Map() };
  }
}
/** @type {ReturnType<typeof readPlaces> | null} */
let LI = null;
/** LinkedIn's exact name of a place of the list (any case or accents, with or without a final ", Belgium"), or null. @param {unknown} v */
export function liPlace(v) {
  LI = LI || readPlaces();
  const k = fold(
    String(v ?? "")
      .trim()
      .replace(/,\s*(belgium|belgique|belgie|belgië)\s*$/i, "")
  );
  return LI.names.get(k) ?? null;
}
/** A place of the criteria: { geo_country_code } for a country, { geo_city, geo_country_code? } for a town ("Ghent" or "Ghent, Belgium"); a name
    of LinkedIn's list is sent whole as that place, with the list's country (place-pick L3).
    @param {string} v @returns {Params} */
export function placeOf(v) {
  const t = String(v).trim(),
    cc = countryCode(t);
  if (cc) return { geo_country_code: cc };
  const li = liPlace(t);
  if (li) {
    LI = LI || readPlaces();
    return { geo_city: li, geo_country_code: LI.cc };
  }
  const parts = t
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);
  const last = parts.length > 1 ? countryCode(parts[parts.length - 1]) : null;
  return { geo_city: parts[0] || t, ...(last ? { geo_country_code: last } : {}) };
}

/** S4: the forms of a keyword: the word as written, then its plural or singular (a final "s" added or taken off; not after "ss"); a phrase
    changes its last word only. Nothing else: no stemming library, no AI. @param {unknown} w */
export function wordForms(w) {
  const t = String(w ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (!t) return [];
  const [, head = "", last = t] = /^(.*?)(\S+)$/.exec(t) ?? [];
  const other = /[^s]s$/i.test(last)
    ? last.slice(0, -1)
    : /ss$/i.test(last)
      ? null
      : last + (last === last.toUpperCase() && /[A-Z]/.test(last) ? "S" : "s");
  const out = [t];
  if (other && (head + other).toLowerCase() !== t.toLowerCase()) out.push(head + other);
  return out;
}

/** @param {string[]} xs */
const uniqi = xs => {
  const seen = new Set();
  return xs.filter(x => {
    const k = fold(x);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
/** The company size buckets of the screen (LIST_MAP.csize of people-search.mjs) as employee ranges [min, max|null].
    @param {string} v @returns {[number, number | null] | null} */
function sizeRange(v) {
  /** @type {Record<string, string | null>} */
  const buckets = LIST_MAP.csize;
  const t = String(v).trim(),
    mapped = Object.hasOwn(buckets, t) ? buckets[t] : t;
  if (mapped == null) return null;
  const n = (/** @type {string} */ x) => Number(String(x).replace(/[,.\s]/g, ""));
  let m = /^(\d[\d,.]*)\s*(?:-|to)\s*(\d[\d,.]*)/i.exec(mapped);
  if (m) return [n(m[1]), n(m[2])];
  m = /^(\d[\d,.]*)\s*(?:\+|or more)/i.exec(mapped);
  return m ? [n(m[1]), null] : null;
}
/** The size filter of the included buckets when they make ONE unbroken range, else null (a gap would let in sizes nobody asked for).
    @param {string[]} vals @returns {Params | null} */
export function sizeFilter(vals) {
  const rs = vals.map(sizeRange).filter(r => r !== null);
  if (!rs.length || rs.length !== vals.length) return null;
  rs.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < rs.length; i++) {
    const end = rs[i - 1][1];
    if (end == null || rs[i][0] !== end + 1) return null;
  }
  const last = rs[rs.length - 1][1];
  return { company_size_min: rs[0][0], ...(last != null ? { company_size_max: last } : {}) };
}

/** @type {Record<string, string>} */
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
  csize: "Company sizes"
};
const REASON = {
  past: "renidly's search reads the current job or every job; a past job only cannot be asked",
  short: `renidly refuses a word under ${RENIDLY_WORD_MIN} characters`,
  years: "not sent: the calibration lost reference people with it; kept for the score",
  skills: "renidly's skills filter returned nobody in the calibration; a search row holds no skills",
  noFilter: "renidly's search has no filter this value can fill with certainty",
  exclude: "renidly's search cannot leave this out",
  employer: "renidly's search has no filter for the employer kind of a role",
  size: "the company sizes do not make one unbroken range",
  cap: `more than ${RENIDLY_QUERIES_MAX} queries`
};

/** S3: the plan of a search. @param {Partial<Criteria>} c */
export function renidlyPlan(c) {
  /** @type {NonNullable<Criteria["fields"]>} */
  const F = c && c.fields && typeof c.fields === "object" ? c.fields : {};
  const inc = (/** @type {string} */ id) => (F[id] ? F[id].inc : []),
    exc = (/** @type {string} */ id) => (F[id] ? F[id].exc : []);
  const arr = (/** @type {string[] | undefined} */ v) => (Array.isArray(v) ? v : []);
  /** @type {{ id: string, label: string, values?: string[], reason: string }[]} */
  const notSearched = [];
  const ns = (/** @type {string} */ id, /** @type {string[] | null} */ values, /** @type {string} */ reason) =>
    notSearched.push({ id, label: LABELS[id] || id, ...(values && values.length ? { values } : {}), reason });

  /* a. titles */
  const titles = uniqi([...arr(c.titles), ...inc("titles")])
    .map(t => t.replace(/,/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const when = whenOf(F.titles && F.titles.when);
  /** @type {Params} */
  const base = {};
  const sent = titles.length && when !== "past" ? titles : [];
  /** @type {Params} */
  const tOpt = when === "current" ? { current_only: true } : {};
  if (titles.length && when === "past") ns("titles", titles, REASON.past);
  if (exc("titles").length)
    base.exclude_titles = uniqi(exc("titles"))
      .map(t => t.replace(/,/g, " ").trim())
      .join(",");
  if (F.titles && F.titles.employer) ns("titles", [F.titles.employer.concept], REASON.employer);
  const titled = sent.length > 0;

  /* b. places: each is one set of queries */
  const places = uniqi([...arr(c.locations), ...inc("loc")]).map(placeOf);
  if (exc("loc").length) ns("loc", exc("loc"), REASON.exclude);
  if (inc("zip").length || exc("zip").length) ns("zip", [...inc("zip"), ...exc("zip")], REASON.noFilter);

  /* c. languages: the first is a filter, the others are checked after reading */
  const langs = uniqi([...arr(c.languages), ...inc("lang")]).map(languageName);
  if (langs.length) base.speaks_language = langs[0];
  if (exc("lang").length) ns("lang", exc("lang"), REASON.exclude);

  /* e. years: never sent */
  if ((F.years && F.years.range) || c.yearsMin != null) ns("years", null, REASON.years);
  /* f. companies, size, industries, schools and the rest */
  const sz = inc("csize").length ? sizeFilter(inc("csize")) : null;
  if (sz) Object.assign(base, sz);
  else if (inc("csize").length) ns("csize", inc("csize"), REASON.size);
  if (exc("csize").length) ns("csize", exc("csize"), REASON.exclude);
  const comps = [...arr(c.companies), ...inc("comp"), ...exc("comp")];
  if (comps.length) ns("comp", uniqi(comps), REASON.noFilter);
  const inds = [...arr(c.industries), ...inc("ind"), ...exc("ind")];
  if (inds.length) ns("ind", uniqi(inds), REASON.noFilter);
  const skills = [...arr(c.skills), ...inc("skills"), ...exc("skills")];
  if (skills.length) ns("skills", uniqi(skills), REASON.skills);
  for (const id of ["pastco", "school", "degree", "field", "level", "func"])
    if (inc(id).length || exc(id).length) ns(id, [...inc(id), ...exc(id)], REASON.noFilter);
  if (F.yrsco && F.yrsco.range) ns("yrsco", null, REASON.noFilter);
  for (const id of Object.keys(F)) if (!LABELS[id]) ns(id, [...F[id].inc, ...F[id].exc], REASON.noFilter);

  /* d. keywords: the first group drives the queries; the other groups are checked after reading */
  const loose = uniqi([...arr(c.keywords), ...inc("key")]);
  const kg = keyGroupsOf(F.key && F.key.groups, loose);
  /** @type {string[][]} */
  const groups = kg.groups || (loose.length ? [loose] : []);
  const fields = titled ? RENIDLY_KEY_FIELDS_WITH_TITLE : RENIDLY_KEY_FIELDS;
  const first = groups[0] || [],
    short = first.filter(w => w.trim().length < RENIDLY_WORD_MIN),
    words = first.filter(w => w.trim().length >= RENIDLY_WORD_MIN);
  if (short.length) ns("key", short, REASON.short);
  const setOf = places.length ? places : [{}];
  /* S14: titles first, in order, while ALL the queries of a title fit (its places x the first word's queries); the words then as before in
     what is left (a word is taken when its queries for every title and place fit) */
  const firstCost = words.length ? fields.length * wordForms(words[0]).length : 1;
  /** @type {(string | null)[]} */
  const useT = [];
  /** @type {string[]} */
  const titlesLeft = [];
  for (const t of sent.length ? sent : [null]) {
    if ((useT.length + 1) * setOf.length * firstCost <= RENIDLY_QUERIES_MAX || !useT.length) useT.push(t);
    else if (t !== null) titlesLeft.push(t);
  }
  if (titlesLeft.length)
    ns(
      "titles",
      titlesLeft,
      `${titlesLeft.length} title${titlesLeft.length > 1 ? "s" : ""} not searched: ${REASON.cap} (one query per title, word, field and word form)`
    );
  /* When all its words do not fit, shrink
     in order and stop at the first that fits: (1) the word as written only, (2) the summary field only, (3) fewer words, in order (named). A
     group in no query becomes an after-check; a search with no title and no keyword, or one whose group cannot ride in any query, is refused. */
  const unit = useT.length * setOf.length,
    formsOf = (/** @type {string} */ w, /** @type {boolean} */ one) => (one ? wordForms(w).slice(0, 1) : wordForms(w));
  /** @param {string[]} fs @param {boolean} one @param {string[]} ws */
  const cost = (fs, one, ws) => ws.reduce((n, w) => n + unit * fs.length * formsOf(w, one).length, 0);
  let fUse = fields,
    one = false,
    chosen = words.slice();
  /** @type {string[]} */
  const wordsCut = [];
  if (words.length && cost(fUse, one, chosen) > RENIDLY_QUERIES_MAX) {
    one = true;
    if (cost(fUse, one, chosen) > RENIDLY_QUERIES_MAX) {
      fUse = ["summary"];
      if (cost(fUse, one, chosen) > RENIDLY_QUERIES_MAX) {
        chosen = [];
        for (const w of words) {
          if (cost(fUse, one, [...chosen, w]) <= RENIDLY_QUERIES_MAX) chosen.push(w);
          else wordsCut.push(w);
        }
      }
    }
  }
  if (wordsCut.length)
    ns("key", wordsCut, `${wordsCut.length} word${wordsCut.length > 1 ? "s" : ""} not searched: ${REASON.cap}`);
  const inQuery = chosen.length > 0;
  const shortWords = short.map(w => w.trim()).filter(Boolean);
  const error =
    !sent.length && !words.length && shortWords.length
      ? `the keyword${shortWords.length > 1 ? "s" : ""} ${shortWords.join(", ")} ${shortWords.length > 1 ? "are" : "is"} too short for this search: ${RENIDLY_WORD_MIN} letters at least; add a longer keyword or a job title`
      : !sent.length && !words.length
        ? "add a job title or a keyword"
        : !sent.length && !inQuery
          ? `too many places for one search: keep at most ${RENIDLY_QUERIES_MAX}`
          : null;
  /** @type {{ params: Params }[]} */
  const queries = [];
  if (!error)
    for (const place of setOf)
      for (const t of useT) {
        const head = t ? { title: t, ...tOpt } : {};
        if (!chosen.length) {
          queries.push({ params: { ...head, ...base, ...place } });
          continue;
        }
        for (const w of chosen)
          for (const f of fUse)
            for (const form of formsOf(w, one)) queries.push({ params: { ...head, ...base, ...place, [f]: form } });
      }
  /* a place set over the cap (no keyword): the places left out are named */
  if (queries.length > RENIDLY_QUERIES_MAX) {
    const left = queries.splice(RENIDLY_QUERIES_MAX);
    ns(
      "loc",
      left.map(q => String(q.params.geo_city || q.params.geo_country_code)),
      REASON.cap
    );
  }
  const cut = { groups: kg.cut.groups, words: kg.cut.words + wordsCut.length, long: kg.cut.long };
  /** @type {After} */
  const after = {
    groups: [
      ...(words.length && !inQuery ? [words] : []),
      ...groups.slice(1).map(g => g.filter(w => w.trim().length > 0))
    ],
    languages: langs.slice(1),
    exclude: uniqi(exc("key"))
  };
  /* a query with no filter is refused by the vendor ("at least one filter parameter is required"): none is kept */
  const kept = queries.filter(q => Object.keys(q.params).some(k => k !== "current_only" && k !== "exclude_titles"));
  return {
    queries: kept,
    after,
    notSearched,
    keywordsCut: cut.groups || cut.words || cut.long ? cut : null,
    wordsCut,
    titlesCut: titlesLeft.length,
    ...(error ? { error } : {})
  };
}

/** @param {string} s */
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whether a text holds a word or phrase (any of its forms), word-bounded, accents folded, any case. @param {unknown} text @param {string} word */
export function holdsWord(text, word) {
  const t = fold(text);
  if (!t) return false;
  return wordForms(word).some(f =>
    new RegExp(`(^|[^a-z0-9])${fold(f).split(" ").map(esc).join("\\s+")}($|[^a-z0-9])`).test(t)
  );
}
/** S5 after-checks of one mapped person: "keep", "filtered" (an other group or language missing, or a left-out word present).
    @param {Checked} p @param {After} after */
export function afterCheck(p, after) {
  return afterWhy(p, after) ? "filtered" : "keep";
}
/** @param {Checked} p @param {After} after @returns {"keywords" | "languages" | "words" | null} */
export function afterWhy(p, after) {
  const text = [p && p.headline, p && p.summary].filter(Boolean).join(" \n ");
  for (const g of (after && after.groups) || []) if (g.length && !g.some(w => holdsWord(text, w))) return "keywords";
  const langs = new Set(((p && p.languages) || []).map(l => fold(languageName(l))).filter(Boolean));
  if (langs.size) for (const l of (after && after.languages) || []) if (!langs.has(fold(l))) return "languages";
  for (const w of (after && after.exclude) || []) if (holdsWord(text, w)) return "words";
  return null;
}
/** K7: what a FULL record (lite false) misses of the required groups and languages, read in every field it holds (headline, summary, each
    job's title and description, skills): [{ rule: "keywords", words } | { rule: "languages", language }], [] when it matches. A person who
    misses is never deleted: the run answers the reasons (people-run.mjs `mismatch`) and the page ranks the person last.
    @param {Checked | null | undefined} p @param {After} after */
export function fullMisses(p, after) {
  if (!p || p.lite === true) return [];
  const xs = Array.isArray(p.experience) ? p.experience : [];
  const text = [
    p.headline,
    p.summary,
    p.title,
    ...xs.flatMap(e => [e && e.title, e && e.summary]),
    ...(Array.isArray(p.skills) ? p.skills : [])
  ]
    .filter(Boolean)
    .join(" \n ");
  /** @type {({ rule: "keywords", words: string[] } | { rule: "languages", language: string })[]} */
  const out = [];
  for (const g of (after && after.groups) || [])
    if (g.length && !g.some(w => holdsWord(text, w))) out.push({ rule: "keywords", words: g.slice(0, 8) });
  const langs = new Set(
    (Array.isArray(p.languages) ? p.languages : []).map(l => fold(languageName(l))).filter(Boolean)
  );
  if (langs.size)
    for (const l of (after && after.languages) || [])
      if (!langs.has(fold(l))) out.push({ rule: "languages", language: l });
  return out;
}
