/* Pure parts of POST /api/v3/ai/read-search (ai-read-search.mjs). Not a route: the router skips a file that starts
   with "_".
   1.
   2. checkAnswer: the contract check of tools/check-answer.py, ported value by value. A value, a range or a criterion that
      breaks a rule is DROPPED and named in `dropped`; nothing is repaired or guessed. Only an answer whose top level is
      not the declared form is refused as a whole.
   No text of the sentence is written to a log here; `dropped` goes to the screen only. */

import { readFileSync } from "node:fs";
import vm from "node:vm";

/** @typedef {"said" | "added"} Origin */
/** @typedef {{ value: string, words: string, origin: Origin, sure: boolean, intended_field: string | null, share?: number }} Value */
/** @typedef {{ min: number | null, max: number | null, words: string, origin: Origin }} Range */
/** @typedef {{ concept: string, industries: string[], subroles: string[], label: string, why: string }} Employer */
/** @typedef {{ field: string, when?: string, employer?: Employer, include: Value[], exclude: Value[], range: Range | null }} Criterion */
/** @typedef {{ words: string, kind: string, label: string }} SetAside */
/** @typedef {{ label: string, words: string, why: string }} EvaluateItem */
/** @typedef {{ use: string, why: string, words: string }} Reason */
/** @typedef {{ term: string, question: string }} Research */
/** @typedef {{ field: string | null, value: string | null, why: string }} Dropped */
/** @typedef {(field: string | null, value: string | null, why: string) => unknown} Drop */
/** @typedef {{ id: string, label: string, kind: string, values: string[] | null, min: number | null, max: number | null }} Field */
/** @typedef {{ sentence: string, lists: Map<string, Set<string>>, protectedWords: Set<string> }} CheckCtx */
/** The answer as the task is told to write it. checkAnswer tests every part of it at run time.
    @typedef {{ criteria: Criterion[], set_aside: SetAside[], evaluate?: EvaluateItem[], reasons?: Reason[], research?: Research[] }} Answer */

/** id, label, kind, list key of lists.js (or null), min, max. Order and labels as S1.json. */
export const FIELD_DEFS = Object.freeze([
  ["titles", "Job titles", "free", null, null, null],
  ["loc", "Locations", "values", "loc", null, null],
  ["skills", "Skills and assessments", "free", null, null, null],
  ["comp", "Companies", "free", null, null, null],
  ["years", "Years of experience", "range", null, 0, 30],
  ["ind", "Industries", "values", "ind", null, null],
  ["key", "Keywords", "keywords", null, null, null],
  ["level", "Seniority", "values", "level", null, null],
  ["func", "Function", "values", "func", null, null],
  ["yrsco", "Years in current company", "range", null, 0, 20],
  ["yrspos", "Years in current position", "range", null, 0, 20],
  ["lang", "Spoken languages", "values", "lang", null, null],
  ["emp", "Employment type", "values", "emp", null, null],
  ["work", "Workplace types", "values", "work", null, null],
  ["zip", "Postal code", "free", null, null, null],
  ["pastco", "Past companies", "free", null, null, null],
  ["csize", "Company sizes", "values", "csize", null, null],
  ["ctype", "Company types", "values", "ctype", null, null],
  ["school", "Schools", "free", null, null, null],
  ["degree", "Degrees", "free", null, null, null],
  ["field", "Fields of study", "free", null, null, null],
  ["grad", "Year of graduation", "range", null, 1985, 2025]
]);
export const IDS = Object.freeze(FIELD_DEFS.map(f => f[0]));
export const RANGE_IDS = Object.freeze(FIELD_DEFS.filter(f => f[2] === "range").map(f => f[0]));
/** The fixed-list fields whose values must be list members. Places (loc) are the one exception (input-schema.json). */
export const FIXED_IDS = Object.freeze(["level", "func", "ind", "lang", "emp", "work", "csize", "ctype"]);
export const PROTECTED_KIND = "protected_trait";
const SET_ASIDE_KINDS = new Set(["soft_trait", PROTECTED_KIND, "no_field"]);
const ORIGINS = new Set(["said", "added"]);
/** At most 10 added job titles per answer, the first in the task's order. Before: check-answer.py's 5 added
    per said title (5 when no title is said). */
export const ADDED_TITLES_MAX = 10;
const KEY_MAX_WORDS = 3;

/** The 22 fields with their value lists, read from the app's lists file (public/app/ui/lists.js). Throws when the
    file cannot be read or run. */
export function loadFields(/** @type {string} */ listsFile) {
  /** @type {{ window: { O01LISTS?: { [key: string]: { values?: (string | { v: string })[] } } } }} */
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(listsFile, "utf8"), ctx, { timeout: 5000 });
  const L = ctx.window.O01LISTS;
  if (!L || typeof L !== "object") throw new Error("the lists file defines no window.O01LISTS");
  const list = (/** @type {number | string} */ k) =>
    (L[k] && Array.isArray(L[k].values) ? L[k].values : []).map(x => (typeof x === "string" ? x : x.v));
  return FIELD_DEFS.map(([id, label, kind, lk, min, max]) => ({
    id,
    label,
    kind,
    values: lk ? list(lk) : null,
    min,
    max
  }));
}

export const OPTIONAL_KEYS = Object.freeze(["evaluate", "reasons", "research"]);
/** `when` on titles and comp: current, past or any; absent or any other value gives current; removed elsewhere. */
export const WHEN_FIELDS = Object.freeze(["titles", "comp"]);
export const WHEN_VALUES = Object.freeze(["current", "past", "any"]);
export const EVALUATE_MAX = 8;
export const EVALUATE_LABEL_MAX = 60;
export const EVALUATE_WHY_MAX = 120;
export const REASONS_MAX = 8;
export const REASON_USES = Object.freeze(["searched", "widened", "suggested", "evaluate"]);
export const RESEARCH_MAX = 3;
/** Coverage guard: share of profiles, of 100, that carry the field (people database, Belgium; design.md section 2).
    A sure included value of a field under COVERAGE_FLOOR is demoted when the answer has a strong handle. */
/** @type {{ [field: string]: number }} */
export const COVERAGE = Object.freeze({ field: 24, degree: 23, lang: 19, level: 14, years: 51 });
export const COVERAGE_FLOOR = 30;
/** A strong handle: at least one sure included value in one of these fields. */
export const HANDLE_FIELDS = Object.freeze(["titles", "comp", "pastco", "ind"]);
export const COVERAGE_WHY = "coverage";
export const COVERAGE_EVALUATE_WHY = "few profiles state this";
/** Dropped items of these keys are named in `dropped` but are never a lost criterion (R-again). */
/** @type {Set<string | null>} */
const SIDE_KEYS = new Set(OPTIONAL_KEYS);

/** @param {unknown} v @returns {v is { [key: string]: unknown }} */
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const sameKeys = (/** @type {{ [key: string]: unknown }} */ o, /** @type {string[]} */ keys) =>
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
/** @param {unknown} s @returns {s is string} */
const filled = s => typeof s === "string" && s.length > 0;
/** @param {unknown} n @returns {n is number | null} */
const isNum = n => n === null || (typeof n === "number" && Number.isFinite(n));

/** Fault of the top level, or null. The answer is { criteria: [], set_aside: [{ words, kind, label }] }, with the optional
    keys of the new shape (design.md section 5): evaluate, reasons, research. Any other key is a fault. */
const TOP_KEYS = new Set(["criteria", "set_aside", ...OPTIONAL_KEYS]);
function formFault(/** @type {Answer} */ a) {
  if (!isObj(a)) return "the answer is not an object";
  if (!Object.hasOwn(a, "criteria") || !Object.hasOwn(a, "set_aside") || Object.keys(a).some(k => !TOP_KEYS.has(k))) {
    return "top-level keys are not exactly criteria, set_aside (and optionally evaluate, reasons, research)";
  }
  if (!Array.isArray(a.criteria)) return "criteria is not a list";
  if (!Array.isArray(a.set_aside)) return "set_aside is not a list";
  for (const [i, s] of a.set_aside.entries()) {
    if (
      !isObj(s) ||
      !sameKeys(s, ["words", "kind", "label"]) ||
      !filled(s.words) ||
      !filled(s.label) ||
      !SET_ASIDE_KINDS.has(s.kind)
    ) {
      return `set_aside[${i}] is not { words, kind, label } with a kind of soft_trait, protected_trait or no_field`;
    }
  }
  return null;
}

/** The fault of one include or exclude value, or null. */
function valueFault(/** @type {Value} */ v, /** @type {string} */ fid, /** @type {CheckCtx} */ ctx) {
  if (
    !isObj(v) ||
    !sameKeys(v, ["value", "words", "origin", "sure", "intended_field"]) ||
    !filled(v.value) ||
    !filled(v.words)
  ) {
    return "value does not have the declared form";
  }
  if (ctx.protectedWords.has(v.words)) return "protected trait";
  if (!ctx.sentence.includes(v.words)) return "words are not a piece of the sentence";
  if (!ORIGINS.has(v.origin)) return "origin is not said or added";
  if (typeof v.sure !== "boolean") return "sure is not true or false";
  if (fid === "key") {
    if (v.intended_field !== null && !FIXED_IDS.includes(v.intended_field))
      return "intended_field is not a fixed-list field";
    if (v.value.trim().split(/\s+/).length > KEY_MAX_WORDS) return `keyword of more than ${KEY_MAX_WORDS} words`;
  } else if (v.intended_field !== null) return "intended_field outside the Keywords field";
  if (FIXED_IDS.includes(fid) && !ctx.lists.get(fid)?.has(v.value)) return "not a member of the field's list";
  return null;
}

/** The fault of a range on a range field, or null. */
function rangeFault(/** @type {Range} */ r, /** @type {CheckCtx} */ ctx) {
  if (
    !isObj(r) ||
    !sameKeys(r, ["min", "max", "words", "origin"]) ||
    !isNum(r.min) ||
    !isNum(r.max) ||
    !filled(r.words)
  ) {
    return "range does not have the declared form";
  }
  if (ctx.protectedWords.has(r.words)) return "protected trait";
  if (!ctx.sentence.includes(r.words)) return "range words are not a piece of the sentence";
  if (!ORIGINS.has(r.origin)) return "range origin is not said or added";
  if (r.min === null && r.max === null) return "range has no side";
  if (r.min !== null && r.max !== null && r.min > r.max) return "range min above max";
  return null;
}

/* ---- R-level: an ADDED job title of another level is not sure ----
   The task sometimes adds a title of another level and marks it sure ("Finance Director" for "Head of Finance"); the app
   searches a sure title and only suggests an unsure one. LEVEL_CONCEPTS groups the level words in concepts. Each entry is
   matched after folding (accents removed, lower case) against WHOLE words, except:
   - starts: also a word START (the Dutch compound "Hoofdboekhouder", "Hoofdverpleegkundige"),
   - ends: also a word END (the Dutch/German compound "Accountmanager", "Projektmanager"),
   - phrases: consecutive words ("vice president").
   CXO_SPAN: "chief" followed later by "officer" ("Chief Compliance Officer") is the C-level concept cxo, not head; "chief"
   alone ("Chief Accountant") stays head.
   Corrected on 5 Dec from the second review's 48 level demotions: 41 were same-level names in another language (a word
   missing: Dutch compounds "…leider", "…directeur", and "…leader" as in "Teamleader"; a word read as one level only: chef, responsable, leiter; a word that is
   no level at all: "gestionnaire", as in "gestionnaire paie"); 7 were another level and stay demoted. */
/** @type {{ [concept: string]: { words: string[], starts?: string[], ends?: string[], phrases?: string[][] } }} */
export const LEVEL_CONCEPTS = Object.freeze({
  senior: { words: ["senior", "sr", "confirmé", "ervaren", "sénior"] },
  junior: { words: ["junior", "jr", "débutant", "júnior"] },
  lead: { words: ["lead", "leader"], ends: ["leader"] },
  head: { words: ["head", "chief", "hoofd", "chefe"], starts: ["hoofd"] },
  director: {
    words: [
      "director",
      "directeur",
      "directrice",
      "direktor",
      "direktorin",
      "directora",
      "direttore",
      "direttrice",
      "diretor",
      "diretora"
    ],
    ends: ["directeur", "director", "direktor"]
  },
  manager: { words: ["manager", "gerente", "encargado", "encargada"], ends: ["manager"] },
  cxo: { words: ["ceo", "cfo", "coo", "cto", "cio", "cmo", "cco", "chro", "cxo"] },
  supervisor: {
    words: ["supervisor", "superviseur", "toezichter", "opzichter", "supervisora", "supervisore", "capataz"]
  },
  principal: { words: ["principal"] },
  key: { words: ["key"] },
  vp: { words: ["vp"], phrases: [["vice", "president"]] },
  assistant: { words: ["assistant", "assistent", "adjoint", "adjointe"] },
  associate: { words: ["associate"] },
  trainee: { words: ["trainee", "stagiaire", "intern"] }
});
/* ROLE_CONCEPTS: a broad role named as an experience is also searched
   through its kind of employer. A SAID job title holding one of `forms` as a whole word (after folding) makes the titles criterion carry
   `employer` { concept, industries, subroles, label }: the people search ORs (a title phrase, as before) with (a job at an employer of one of
   `industries` AND of one of the title classes `subroles`). The titles the task ADDED that hold none of the forms (an invented title such as
   "Business Analyst") are dropped, why EMPLOYER_WHY; an added title holding a form (a translation such as "Conseiller") stays. One reason line
   is added. ONE row:
   none other was asked. A role outside the table: unchanged. */
/** @type {{ [concept: string]: { forms: readonly string[], industries: readonly string[], subroles: readonly string[], label: string, why: string } }} */
export const ROLE_CONCEPTS = Object.freeze({
  consultant: Object.freeze({
    forms: Object.freeze(["consultant", "consultants", "conseiller", "adviseur", "berater", "consulting"]),
    industries: Object.freeze(["management consulting"]),
    subroles: Object.freeze(["consulting", "business_analyst", "strategy", "advisor", "project_management"]),
    label: "Any consulting job at a consulting firm",
    why: "consultant is a broad role: also searched through consulting firms, whatever the title"
  })
});
export const EMPLOYER_WHY = "searched through the employer kind";
/** The role concept a title names (a whole word of one of its forms, after folding), or null. */
export function roleConcept(/** @type {string} */ title) {
  const w = new Set(words(title));
  return Object.keys(ROLE_CONCEPTS).find(k => ROLE_CONCEPTS[k].forms.some(f => w.has(fold(f)))) ?? null;
}
/* Spanish "jefe", "jefa" and Italian "capo" are in BOTH_WAYS only, never in a concept's words: listed in head as well,
   they would always carry head and never read as manager alone. */
export const BOTH_WAYS = Object.freeze([
  Object.freeze({ ends: ["leiter", "leiterin", "leider"], words: [], concepts: ["lead", "manager", "head"] }),
  Object.freeze({ ends: [], words: ["chef", "cheffe"], concepts: ["head", "manager", "lead"] }),
  Object.freeze({
    ends: [],
    words: ["responsable", "verantwoordelijke", "responsabile", "responsável"],
    concepts: ["head", "manager"]
  }),
  Object.freeze({ ends: [], words: ["jefe", "jefa", "capo"], concepts: ["head", "manager"] })
]);
export const CXO_SPAN = Object.freeze(["chief", "officer"]);
/** A said title that is an acronym (2 to 6 capitals, or capitals and digits): its expansion keeps the task's mark. */
const ACRONYM = /^(?=.*[A-Z])[A-Z0-9]{2,6}$/;

const fold = (/** @type {string} */ t) => String(t).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const words = (/** @type {string} */ t) =>
  fold(t)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
const TABLE = Object.entries(LEVEL_CONCEPTS).map(([concept, e]) => ({
  concept,
  words: new Set((e.words ?? []).map(fold)),
  starts: (e.starts ?? []).map(fold),
  ends: (e.ends ?? []).map(fold),
  phrases: (e.phrases ?? []).map(ph => ph.map(fold))
}));

const BOTH_TABLE = BOTH_WAYS.map(g => ({
  ends: g.ends.map(fold),
  words: new Set(g.words.map(fold)),
  concepts: g.concepts
}));

/** Every set of level concepts a title can stand for (more than one only when it holds a both-ways word). */
export function levelReadings(/** @type {string} */ title) {
  const w = words(title);
  /** @type {Set<string>} */
  const base = new Set();
  /** @type {string[][]} */
  const both = [];
  /* "chief … officer": the C-level; that "chief" is then not read as head. */
  const chiefAt = w.indexOf(CXO_SPAN[0]);
  const cxoSpan = chiefAt >= 0 && w.indexOf(CXO_SPAN[1], chiefAt + 1) > chiefAt;
  if (cxoSpan) base.add("cxo");
  for (const [i, token] of w.entries()) {
    if (cxoSpan && (token === CXO_SPAN[0] || token === CXO_SPAN[1])) continue;
    for (const g of BOTH_TABLE) if (g.ends.some(e => token.endsWith(e)) || g.words.has(token)) both.push(g.concepts);
    for (const t of TABLE) {
      if (
        t.words.has(token) ||
        t.starts.some(x => token.startsWith(x)) ||
        t.ends.some(x => token.endsWith(x)) ||
        t.phrases.some(ph => ph.every((p, k) => w[i + k] === p))
      )
        base.add(t.concept);
    }
  }
  let readings = [base];
  for (const concepts of both) readings = readings.flatMap(r => concepts.map(c => new Set([...r, c])));
  return readings;
}
const sameSet = (/** @type {Set<string>} */ a, /** @type {Set<string>} */ b) =>
  a.size === b.size && [...a].every(x => b.has(x));
/** Two titles agree when some reading of one equals some reading of the other (no level word on both sides: equal). */
export const levelsAgree = (/** @type {string} */ a, /** @type {string} */ b) =>
  levelReadings(a).some(ra => levelReadings(b).some(rb => sameSet(ra, rb)));
export const LEVEL_WHY = "level words differ from every said title";

/** The titles criterion with each sure ADDED value whose level disagrees with EVERY said title turned unsure.
    Nothing happens without a said title, or when a said title is an acronym. Returns { include, demoted }. */
function demoteLevels(/** @type {Value[]} */ include) {
  const said = include.filter(v => v.origin === "said").map(v => v.value);
  if (!said.length || said.some(t => ACRONYM.test(t.trim()))) return { include, demoted: [] };
  /** @type {Dropped[]} */
  const demoted = [];
  const out = include.map(v => {
    if (v.origin !== "added" || v.sure !== true || said.some(t => levelsAgree(t, v.value))) return v;
    demoted.push({ field: "titles", value: v.value, why: LEVEL_WHY });
    return { ...v, sure: false };
  });
  return { include: out, demoted };
}

/* ---- Title guard: a title the people search already finds through another title adds nothing ----
   The people search matches a title as a phrase inside longer titles, so "Software Developer" is found through
   "Developer". Titles are compared after folding (accents removed, lower case) with runs of spaces and hyphens read as
   one space, word by word: "Developers" does not hold "Developer", "Engineering Manager" does not hold "Engineer".
   - a title equal to an EARLIER title of the answer is removed (said or added);
   - an ADDED title whose words hold all the words of another title as one unbroken phrase is removed. The other title
     named is the shortest such title (containment carries over: "Senior Software Developer" is found through
     "Developer"). A said title is never removed for holding another one.
   Each removal is named in `dropped` ("found through <the other title>"); it is no lost criterion (R-again) and is
   removed before the limit of 10 added titles. */
export const TITLE_FOUND_WHY = "found through";
const titleWords = (/** @type {string} */ t) =>
  fold(t)
    .replace(/[\s-]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
const holdsPhrase = (/** @type {string[]} */ big, /** @type {string[]} */ small) => {
  for (let i = 0; i + small.length <= big.length; i++) if (small.every((w, k) => big[i + k] === w)) return true;
  return false;
};
export function titleGuard(/** @type {Value[]} */ include, /** @type {(v: Value, why: string) => unknown} */ onRemove) {
  /** @type {{ v: Value, w: string[], twin?: { v: Value, w: string[] } | null }[]} */
  const items = include.map(v => ({ v, w: titleWords(v.value) }));
  /* Pass 1: the first of each run of equal titles stays; pass 2 names the removals in the answer's order. */
  /** @type {typeof items} */
  const firsts = [];
  for (const it of items) {
    it.twin = firsts.find(k => k.w.join(" ") === it.w.join(" ")) ?? null;
    if (!it.twin) firsts.push(it);
  }
  return items
    .filter(it => {
      if (it.twin) {
        onRemove(it.v, `${TITLE_FOUND_WHY} ${it.twin.v.value}`);
        return false;
      }
      if (it.v.origin !== "added") return true;
      const inner = firsts
        .filter(o => o !== it && o.w.length > 0 && o.w.length < it.w.length && holdsPhrase(it.w, o.w))
        .sort((a, b) => a.w.length - b.w.length)[0];
      if (!inner) return true;
      onRemove(it.v, `${TITLE_FOUND_WHY} ${inner.v.value}`);
      return false;
    })
    .map(it => it.v);
}

/** How many WHOLE criteria and ranges a checked answer lost: a dropped item with no value (a whole criterion) or a range
    fault (every range reason starts with "range "). A dropped value alone does not count. The route asks the task once
    more when the first answer lost one (R-again). */
export function lostParts(/** @type {Dropped[]} */ dropped) {
  return dropped.filter(d => !SIDE_KEYS.has(d.field) && (d.value === null || d.why.startsWith("range "))).length;
}

/** True when two pieces of the sentence overlap: their first places in the sentence share a character, or one holds the
    other. */
function overlaps(/** @type {string} */ a, /** @type {string} */ b, /** @type {string} */ sentence) {
  if (!filled(a) || !filled(b)) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const i = sentence.indexOf(a),
    j = sentence.indexOf(b);
  return i >= 0 && j >= 0 && i < j + b.length && j < i + a.length;
}

/** A side list (reasons, research): items that pass `ok`, the first `max`, unchanged; [] when absent. Every other item is
    named in `dropped` under the key's name.
    @template T */
function readList(
  /** @type {T[] | undefined} */ list,
  /** @type {string} */ key,
  /** @type {number} */ max,
  /** @type {(x: T) => boolean} */ ok,
  /** @type {Drop} */ drop
) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) {
    drop(key, null, `${key} is not a list`);
    return [];
  }
  const kept = [];
  for (const x of list) {
    const said = isObj(x) ? (x.words ?? x.term) : null;
    const value = typeof said === "string" ? said : null;
    if (!ok(x)) drop(key, value, `${key} item does not have the declared form`);
    else if (kept.length >= max) drop(key, value, `more than ${max} ${key} items`);
    else kept.push(x);
  }
  return kept;
}

/** evaluate: the task's items { label, words, why } that pass, at most EVALUATE_MAX; when the task gave no evaluate key
    (today's shape), one item per soft_trait of set_aside (label, or words when it has none; why ""). An item whose words
    overlap a protected trait's words is removed. */
function readEvaluate(/** @type {Answer} */ answer, /** @type {CheckCtx} */ ctx, /** @type {Drop} */ drop) {
  const protectedWords = [...ctx.protectedWords];
  const isProtected = (/** @type {string} */ words) => protectedWords.some(p => overlaps(words, p, ctx.sentence));
  if (!Object.hasOwn(answer, "evaluate")) {
    return answer.set_aside
      .filter(s => s.kind === "soft_trait" && !isProtected(s.words))
      .map(s => ({ label: s.label || s.words, words: s.words, why: "" }));
  }
  if (!Array.isArray(answer.evaluate)) {
    drop("evaluate", null, "evaluate is not a list");
    return [];
  }
  /** @type {EvaluateItem[]} */
  const kept = [];
  for (const e of answer.evaluate) {
    const label = isObj(e) && typeof e.label === "string" ? e.label : null;
    const why =
      !isObj(e) || typeof e.label !== "string" || typeof e.words !== "string" || typeof e.why !== "string"
        ? "evaluate item does not have the declared form"
        : e.label.length < 1 || e.label.length > EVALUATE_LABEL_MAX
          ? `evaluate label is not 1 to ${EVALUATE_LABEL_MAX} characters`
          : e.why.length > EVALUATE_WHY_MAX
            ? `evaluate why is over ${EVALUATE_WHY_MAX} characters`
            : !filled(e.words) || !ctx.sentence.includes(e.words)
              ? "evaluate words are not a piece of the sentence"
              : isProtected(e.words)
                ? "protected trait"
                : kept.length >= EVALUATE_MAX
                  ? `more than ${EVALUATE_MAX} evaluate items`
                  : null;
    if (why) drop("evaluate", label, why);
    else kept.push({ label: e.label, words: e.words, why: e.why });
  }
  return kept;
}

/** Rule 1 (second review, 5 Dec): an industry or a company type the recruiter did not say is never searched. In
    NOT_SAID_FIELDS, an included value with origin "added" and sure true becomes sure false (a suggestion the recruiter can
    keep) and is named in `demoted` with why "not said". Said values and excluded values are untouched. It runs before the
    coverage guard, so an unsaid industry is no strong handle. */
export const NOT_SAID_FIELDS = Object.freeze(["ind", "ctype"]);
export const NOT_SAID_WHY = "not said";
function notSaidGuard(/** @type {Criterion[]} */ criteria, /** @type {Dropped[]} */ demoted) {
  return criteria.map(c => {
    if (!NOT_SAID_FIELDS.includes(c.field)) return c;
    const include = c.include.map(v => {
      if (v.origin !== "added" || v.sure !== true) return v;
      demoted.push({ field: c.field, value: v.value, why: NOT_SAID_WHY });
      return { ...v, sure: false };
    });
    return { ...c, include };
  });
}

/** The coverage guard. With a strong handle (a sure included value in titles, comp, pastco or ind), every sure included
    value of a field whose COVERAGE share is under COVERAGE_FLOOR becomes unsure, carries `share`, is named in `demoted`
    (why "coverage") and gets an evaluate item unless one with overlapping words is there. Excluded values and ranges are
    never touched. `shares`: the share of every field of COVERAGE the criteria use, with or without a handle. */
function coverageGuard(
  /** @type {Criterion[]} */ criteria,
  /** @type {EvaluateItem[]} */ evaluate,
  /** @type {Dropped[]} */ demoted,
  /** @type {string} */ sentence
) {
  /** @type {{ [field: string]: number }} */
  const shares = {};
  for (const c of criteria) if (Object.hasOwn(COVERAGE, c.field)) shares[c.field] = COVERAGE[c.field];
  const handle = criteria.some(c => HANDLE_FIELDS.includes(c.field) && c.include.some(v => v.sure === true));
  if (!handle) return { criteria, evaluate, shares };
  const ev = [...evaluate];
  const out = criteria.map(c => {
    const share = COVERAGE[c.field];
    if (share === undefined || share >= COVERAGE_FLOOR) return c;
    const include = c.include.map(v => {
      if (v.sure !== true) return v;
      demoted.push({ field: c.field, value: v.value, why: COVERAGE_WHY });
      if (!ev.some(e => overlaps(e.words, v.words, sentence)))
        ev.push({ label: v.value, words: v.words, why: COVERAGE_EVALUATE_WHY });
      return { ...v, sure: false, share };
    });
    return { ...c, include };
  });
  return { criteria: out, evaluate: ev, shares };
}

/** At most REASONS_MAX. */
function withRoleReasons(
  /** @type {Reason[]} */ reasons,
  /** @type {Reason[]} */ roleReasons,
  /** @type {string} */ sentence
) {
  let out = [...reasons];
  for (const rr of roleReasons) {
    const i = out.findIndex(x => x.use === "widened" && overlaps(x.words, rr.words, sentence));
    if (i >= 0) out[i] = rr;
    else out = [rr, ...out];
  }
  return out.slice(0, REASONS_MAX);
}
/** { ok: false, fault } when the top level is not the declared form; else { ok: true, criteria, set_aside, dropped }.
    `fields` is the list sent to the task (loadFields); `sentence` the sentence sent, as typed. */
/** @typedef {{ ok: false, fault: string }
    | { ok: true, criteria: Criterion[], set_aside: SetAside[], dropped: Dropped[], demoted: Dropped[], evaluate: EvaluateItem[],
        reasons: Reason[], research: Research[], shares: { [field: string]: number } }} Checked */
/** @returns {Checked} */
export function checkAnswer(
  /** @type {string} */ sentence,
  /** @type {Answer} */ answer,
  /** @type {Field[]} */ fields
) {
  const fault = formFault(answer);
  if (fault) return { ok: false, fault };
  const ctx = {
    sentence,
    lists: new Map(fields.filter(f => Array.isArray(f.values)).map(f => [f.id, new Set(f.values)])),
    protectedWords: new Set(answer.set_aside.filter(s => s.kind === PROTECTED_KIND).map(s => s.words))
  };
  /** @type {Dropped[]} */
  const dropped = [];
  /** @type {Dropped[]} */
  const demoted = [];
  /** @type {Drop} */
  const drop = (field, value, why) => dropped.push({ field, value, why });
  /** @type {Criterion[]} */
  const criteria = [];
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {{ titles?: Employer }} */
  const employer = {};
  /** @type {Reason[]} */
  const roleReasons = [];

  for (const c of answer.criteria) {
    const fid = isObj(c) && typeof c.field === "string" ? c.field : null;
    const keys =
      isObj(c) && Object.hasOwn(c, "when")
        ? ["field", "when", "include", "exclude", "range"]
        : ["field", "include", "exclude", "range"];
    if (!isObj(c) || !sameKeys(c, keys) || !Array.isArray(c.include) || !Array.isArray(c.exclude)) {
      drop(fid, null, "criterion does not have the declared form");
      continue;
    }
    if (fid === null || !IDS.includes(fid)) {
      drop(fid, null, "field not one of the 22 ids");
      continue;
    }
    if (seen.has(fid)) {
      drop(fid, null, "field appears twice");
      continue;
    }
    seen.add(fid);
    if (!c.include.length && !c.exclude.length && c.range === null) {
      drop(fid, null, "criterion is empty");
      continue;
    }

    /** @type {{ include: Value[], exclude: Value[] }} */
    const keep = { include: [], exclude: [] };
    for (const side of /** @type {const} */ (["include", "exclude"])) {
      for (const v of c[side]) {
        const why = valueFault(v, fid, ctx);
        if (why) drop(fid, isObj(v) && typeof v.value === "string" ? v.value : null, why);
        else keep[side].push(v);
      }
    }
    /* A value both included and left out: both copies dropped (keeping either would be a guess). */
    const inc = new Set(keep.include.map(v => v.value));
    const both = new Set(keep.exclude.filter(v => inc.has(v.value)).map(v => v.value));
    if (both.size) {
      for (const side of /** @type {const} */ (["include", "exclude"])) {
        keep[side] = keep[side].filter(v => {
          if (!both.has(v.value)) return true;
          drop(fid, v.value, "both included and left out");
          return false;
        });
      }
    }
    if (fid === "titles") {
      /* Order: the level guard, then the title guard, then the limit of 10 added titles. A level demotion
         is named only when its value is still kept after the two removals. */
      const lv = demoteLevels(keep.include);
      keep.include = titleGuard(lv.include, (v, why) => drop(fid, v.value, why));
      let added = 0;
      keep.include = keep.include.filter(v => {
        if (v.origin !== "added" || ++added <= ADDED_TITLES_MAX) return true;
        drop(fid, v.value, `more than ${ADDED_TITLES_MAX} added job titles in the answer`);
        return false;
      });
      demoted.push(
        ...lv.demoted.filter(d =>
          keep.include.some(v => v.value === d.value && v.origin === "added" && v.sure === false)
        )
      );
      const said = keep.include.find(v => v.origin === "said" && roleConcept(v.value));
      if (said) {
        const concept = roleConcept(said.value) ?? "",
          row = ROLE_CONCEPTS[concept];
        keep.include = keep.include.filter(v => {
          if (v.origin !== "added" || roleConcept(v.value) === concept) return true;
          drop(fid, v.value, EMPLOYER_WHY);
          return false;
        });
        employer.titles = {
          concept,
          industries: [...row.industries],
          subroles: [...row.subroles],
          label: row.label,
          why: row.why
        };
        roleReasons.push({ use: "widened", why: row.why, words: said.words });
      }
    }
    let range = null;
    if (c.range !== null) {
      const words = isObj(c.range) && typeof c.range.words === "string" ? c.range.words : null;
      const why = RANGE_IDS.includes(fid) ? rangeFault(c.range, ctx) : "range on a field that is not a range field";
      if (why) drop(fid, words, why);
      else range = c.range;
    }
    if (keep.include.length || keep.exclude.length || range) {
      const when = WHEN_FIELDS.includes(fid) ? { when: WHEN_VALUES.includes(c.when ?? "") ? c.when : "current" } : {};
      criteria.push({
        field: fid,
        ...when,
        ...(fid === "titles" && employer.titles ? { employer: employer.titles } : {}),
        include: keep.include,
        exclude: keep.exclude,
        range
      });
    }
  }
  const evaluate = readEvaluate(answer, ctx, drop);
  const out = coverageGuard(notSaidGuard(criteria, demoted), evaluate, demoted, sentence);
  return {
    ok: true,
    criteria: out.criteria,
    set_aside: answer.set_aside,
    dropped,
    demoted,
    evaluate: out.evaluate,
    reasons: withRoleReasons(
      readList(
        answer.reasons,
        "reasons",
        REASONS_MAX,
        x => isObj(x) && typeof x.words === "string" && REASON_USES.includes(x.use) && typeof x.why === "string",
        drop
      ),
      roleReasons,
      sentence
    ),
    research: readList(
      answer.research,
      "research",
      RESEARCH_MAX,
      x => isObj(x) && typeof x.term === "string" && typeof x.question === "string",
      drop
    ),
    shares: out.shares
  };
}
