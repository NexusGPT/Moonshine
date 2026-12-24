/* The people search of a new need: places, languages, groups of keywords, companies, schools, years. How it is read from an answer, the
   fields and the Boolean it is sent as, and what a change of it would do. */
import type {
  NewNeedFieldValue,
  NewNeedKeywordGroup,
  NewNeedSearch,
  NewNeedValue,
  RawSearch,
  ReadNeedAnswer
} from "../../../../src/screen-types-answers.ts";

export type Fields = { [field: string]: NewNeedFieldValue };
export type ListKey = "location" | "languages" | "pastCompanies" | "currentCompanies" | "schools" | "fieldsOfStudy";
type Row = { id: ListKey; label: string; icon: string; add: string };
export const PLACE: Row = { id: "location", label: "Location", icon: "map-pin", add: "Add a place" };
export const LANGUAGE: Row = { id: "languages", label: "Languages", icon: "languages", add: "Add a language" };
/** the ones under "More filters" */
export const MORE: Row[] = [
  { id: "pastCompanies", label: "Past companies", icon: "history", add: "Add a company" },
  { id: "currentCompanies", label: "Current companies", icon: "building-2", add: "Add a company" },
  { id: "schools", label: "Schools", icon: "graduation-cap", add: "Add a school" },
  { id: "fieldsOfStudy", label: "Fields of study", icon: "book-open", add: "Add a field of study" }
];
const LISTS = [PLACE, LANGUAGE, ...MORE];

export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* ---- the groups of keywords: a person needs one word of each required group; the offered ones narrow the search when one is picked ---- */

type Lang = "fr" | "nl" | "en";
const LANGS: { id: Lang; label: string }[] = [
  { id: "fr", label: "French" },
  { id: "nl", label: "Dutch" },
  { id: "en", label: "English" }
];
export const MOST_GROUPS = 20;
/** each word of a group once, however many languages hold it, and where it is searched */
export function wordsOf(g: NewNeedKeywordGroup) {
  const out: { word: string; langs: string[] }[] = [];
  for (const { id, label } of LANGS)
    for (const said of g[id]) {
      const word = said.trim(),
        had = out.find(x => same(x.word, word));
      if (had) had.langs.push(label);
      else if (word) out.push({ word, langs: [label] });
    }
  return out;
}
export const searchedIn = (langs: string[]) =>
  `Searched in ${langs.length === LANGS.length ? "French, Dutch and English" : langs.join(" and ")} profiles`;
export const groupName = (g: NewNeedKeywordGroup) => g.concept.trim() || wordsOf(g)[0]?.word || "Unnamed group";
export const required = (s: NewNeedSearch) => s.keywords.filter(g => !g.offered);
export function addWords(g: NewNeedKeywordGroup, typed: string) {
  const list = typed
    .split(/[,\n;]/)
    .map(w => w.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  for (const { id } of LANGS) for (const w of list) if (!g[id].some(x => same(x, w))) g[id].push(w);
  return list.length > 0;
}
/** another word in its place, in the languages that hold it; "" takes it out */
export function changeWord(g: NewNeedKeywordGroup, was: string, now: string) {
  for (const { id } of LANGS) {
    const at = g[id].findIndex(x => same(x, was));
    if (at < 0) continue;
    const rest = g[id].filter((x, i) => i === at || !(same(x, was) || (now && same(x, now))));
    g[id] = now ? rest.map(x => (same(x, was) ? now : x)) : rest.filter(x => !same(x, was));
  }
}

/* ---- read from an answer ---- */

type Said = string | { value?: string; from?: string; level?: string | null };
const list = <T>(v: T[] | null | undefined) => (Array.isArray(v) ? v.filter(x => x != null && x !== "") : []);
const values = (v: Said[] | null | undefined) =>
  list(v)
    .map(x => (typeof x === "string" ? { value: x } : x))
    .map(x => ({ value: String(x.value ?? ""), from: String(x.from ?? ""), level: x.level || null }))
    .filter(x => x.value);
const lines = (v: Said[] | null | undefined): NewNeedValue[] => values(v).map(({ value, from }) => ({ value, from }));
/** a search with every part, whatever the answer left out */
export function readSearchForm(o: RawSearch = {}): NewNeedSearch {
  const y = o.years;
  return {
    location: lines(o.location),
    languages: values(o.languages),
    keywords: list(o.keywords)
      .map(g => ({
        concept: String(g.concept ?? ""),
        fr: list(g.fr).map(String),
        nl: list(g.nl).map(String),
        en: list(g.en).map(String),
        from: String(g.from ?? ""),
        ...(g.offered === true ? { offered: true } : {})
      }))
      .filter(g => g.concept || g.fr.length + g.nl.length + g.en.length),
    pastCompanies: lines(o.pastCompanies),
    currentCompanies: lines(o.currentCompanies),
    schools: lines(o.schools),
    fieldsOfStudy: lines(o.fieldsOfStudy),
    years:
      y && Number.isFinite(Number(y.min))
        ? {
            min: Math.max(0, Number(y.min)),
            max: Number.isFinite(Number(y.max)) ? Number(y.max) : MOST_YEARS,
            from: String(y.from ?? "")
          }
        : null,
    notes: list(o.notes).map(String)
  };
}
/** the search of an answer: as many groups are required as its fields say, one when it does not say */
export function searchOf(r: ReadNeedAnswer | null): NewNeedSearch | null {
  if (!r?.search) return null;
  const s = readSearchForm(r.search),
    most = r.searchFields?.key?.groups?.length ?? 1;
  required(s)
    .slice(most)
    .forEach(g => {
      g.offered = true;
    });
  return s;
}
export const isEmpty = (s: NewNeedSearch) => !s.years && !s.keywords.length && !LISTS.some(l => s[l.id].length);

/* ---- the years: the top of the scale means no maximum ---- */

export const MOST_YEARS = 30;
export function yearsSaid(y: NewNeedSearch["years"]) {
  if (!y) return "any number of";
  const { min, max } = y,
    top = max > 0 && max >= min && max < MOST_YEARS;
  if (min > 0) return top ? (min === max ? `${min}` : `${min} to ${max}`) : `${min} or more`;
  return top ? `up to ${max}` : "any number of";
}

/* ---- sent as fields or as a Boolean ---- */

export function fieldsOf(s: NewNeedSearch): Fields {
  const f: Fields = {},
    put = (id: string, from: NewNeedValue[]) => {
      if (from.length) f[id] = { inc: [...new Set(from.map(x => x.value))] };
    },
    group = (g: NewNeedKeywordGroup) => ({ label: groupName(g), words: wordsOf(g).map(x => x.word) }),
    must = required(s)
      .map(group)
      .filter(g => g.words.length),
    more = s.keywords
      .filter(g => g.offered)
      .map(group)
      .filter(g => g.words.length);
  put("loc", s.location);
  put("lang", s.languages);
  if (must.length + more.length)
    f.key = {
      inc: [...new Set(must.flatMap(g => g.words))],
      groups: must.map(g => g.words),
      labels: must.map(g => g.label),
      ...(more.length ? { more } : {})
    };
  put("pastco", s.pastCompanies);
  put("comp", s.currentCompanies);
  put("school", s.schools);
  put("field", s.fieldsOfStudy);
  if (s.years) {
    const { min, max } = s.years;
    f.years = { inc: [], range: { min: min || null, max: max > 0 && max < MOST_YEARS ? max : null } };
  }
  return f;
}
export const booleanOf = (s: NewNeedSearch) =>
  required(s)
    .map(wordsOf)
    .filter(words => words.length)
    .map(words => `(${words.map(x => `"${x.word}"`).join(" OR ")})`)
    .join(" AND ");
/** the values of a search in a line of words */
export const valuesSaid = (s: NewNeedSearch) => [
  ...s.location.map(x => x.value),
  ...s.languages.map(x => x.value),
  ...s.keywords.map(groupName)
];

/* ---- one search against another ---- */

export type Change = [mark: "+" | "−" | "~", field: string, value: string];
/** what `b` adds to `a`, takes out of it or changes */
export function changes(a: NewNeedSearch, b: NewNeedSearch): Change[] {
  const words = (s: NewNeedSearch) => [...new Set(s.keywords.flatMap(g => wordsOf(g).map(x => x.word)))],
    of = (label: string, was: string[], now: string[]): Change[] => [
      ...now.filter(v => !was.includes(v)).map((v): Change => ["+", label, v]),
      ...was.filter(v => !now.includes(v)).map((v): Change => ["−", label, v])
    ],
    y = [a, b].map(s => (s.years ? `${yearsSaid(s.years)} years` : "no range"));
  return [
    ...LISTS.flatMap(l =>
      of(
        l.label,
        a[l.id].map(x => x.value),
        b[l.id].map(x => x.value)
      )
    ),
    ...of("Keywords", words(a), words(b)),
    ...(y[0] === y[1] ? [] : [["~", "Years of experience", y.join(" → ")] satisfies Change])
  ];
}
/** `a` with the values of `b` it does not have; the years of `b` take the place of its own */
export function withMore(a: NewNeedSearch, b: NewNeedSearch): NewNeedSearch {
  const n: NewNeedSearch = structuredClone(a);
  for (const { id } of LISTS) {
    const into: NewNeedValue[] = n[id];
    into.push(...b[id].filter(x => !into.some(h => same(h.value, x.value))));
  }
  n.keywords.push(...b.keywords.filter(g => !n.keywords.some(h => same(groupName(h), groupName(g)))));
  if (b.years) n.years = b.years;
  return n;
}
