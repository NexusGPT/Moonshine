/* Pure part of the search that POST /api/v3/ai/read-need returns beside { title, criteria, fields } (ai.mjs).
   Not a route: the router skips a file that starts with "_". No I/O, no clock, no log. */

import { protectedTraitOf } from "./ai-reasons.mjs";
/** @typedef {{ value: string, from: string }} Found */
/** @typedef {{ value: string, level: string | null, from: string }} FoundLanguage */
/** @typedef {{ concept: string, from?: string, fr: string[], nl: string[], en: string[], offered?: boolean }} KeywordGroup */
/** @typedef {{ min: number | null, max: number | null, from: string }} Years */
/** The answer of the step write-keywords in its declared form (shapeFault tests the top level at run time).
    The plan is not tested: _ai-core-check.mjs specialtyOf reads it only when it is an object.
    @typedef {{ noSearch: boolean, location: Found[], pastCompanies: Found[], currentCompanies: Found[], schools: Found[],
      fieldsOfStudy: Found[], languages: FoundLanguage[], keywords: KeywordGroup[], years: Years | null, notes: string[],
      plan?: unknown }} NeedSearchAnswer */
/** @typedef {{ location: Found[], languages: FoundLanguage[], keywords: KeywordGroup[], pastCompanies: Found[], currentCompanies: Found[],
      schools: Found[], fieldsOfStudy: Found[], years: { min: number | null, max: number | null, from: string } | null, notes: string[] }} NeedSearch */

import { applySectorWords } from "../../keywords/sector-words.mjs";

/** The longest keyword term, in words counted by spaces (docs/CONSTANTS.md line 11; the app's search drops a longer one). */
export const KEYWORD_MAX_WORDS = 3;
export const VALUE_LISTS = Object.freeze(["location", "pastCompanies", "currentCompanies", "schools", "fieldsOfStudy"]);
const LIST_KEYS = Object.freeze([...VALUE_LISTS, "languages", "keywords", "notes"]);
/** @type {readonly ("fr" | "nl" | "en")[]} */
const LANGS = Object.freeze(["fr", "nl", "en"]);

/** @param {unknown} v @returns {v is { [key: string]: unknown }} */
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
/** @param {unknown} v */
const str = v => (typeof v === "string" ? v.trim() : "");
/** Case and runs of spaces do not count when a `from` is looked for in the text. */
export const loose = (/** @type {unknown} */ s) =>
  String(s ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const words = (/** @type {string} */ s) => s.split(/\s+/).filter(Boolean).length;

/** null when the answer has its declared form, else the fault (names a key, never a value). */
export function shapeFault(/** @type {unknown} */ out) {
  if (!isObj(out)) return "the answer is not an object";
  if (typeof out.noSearch !== "boolean") return "noSearch is not true or false";
  for (const k of LIST_KEYS) if (!Array.isArray(out[k])) return `${k} is not a list`;
  if (out.years !== null && !isObj(out.years)) return "years is neither an object nor null";
  return null;
}

/**
 * The task's answer -> { search, fault, dropped }.
 * @param {NeedSearchAnswer} out the task's parsed output
 * @param {string} text the job description exactly as sent to the task
 * @param {{ languages: string[], levels: string[] } | null | undefined} lists  { languages: [string], levels: [string] }: the app's own lists (public/app/ui/lists.js)
 * search is null when the answer is not its declared form (fault names why) or noSearch is true (fault null).
 * dropped counts what was left out, by rule: { from, words, language, level, trait, shape }.
 */
export function mapNeedSearch(out, text, lists) {
  const dropped = { from: 0, words: 0, language: 0, level: 0, trait: 0, shape: 0 };
  const fault = shapeFault(out);
  if (fault) return { search: null, fault, dropped };
  if (out.noSearch === true) return { search: null, fault: null, dropped };

  const hay = loose(text);
  const languageSet = new Set(lists?.languages ?? []);
  const levelSet = new Set(lists?.levels ?? []);
  const fromOk = (/** @type {string} */ from) => {
    const f = loose(from);
    if (!f || !hay.includes(f)) {
      dropped.from += 1;
      return false;
    }
    return true;
  };
  const fair = (/** @type {(string | undefined)[]} */ ...texts) => {
    if (texts.some(t => t && protectedTraitOf(t))) {
      dropped.trait += 1;
      return false;
    }
    return true;
  };
  const valueList = (/** @type {Found[]} */ raw) => {
    /** @type {Found[]} */
    const kept = [];
    for (const x of raw) {
      const value = str(x?.value);
      const from = str(x?.from);
      if (!value || !from) {
        dropped.shape += 1;
        continue;
      }
      if (!fromOk(from) || !fair(value, from)) continue;
      kept.push({ value, from });
    }
    return kept;
  };

  /** @type {FoundLanguage[]} */
  const languages = [];
  for (const x of out.languages) {
    const value = str(x?.value);
    const from = str(x?.from);
    if (!value || !from) {
      dropped.shape += 1;
      continue;
    }
    if (!languageSet.has(value)) {
      dropped.language += 1;
      continue;
    }
    if (!fromOk(from) || !fair(value, from)) continue;
    let level = x?.level ?? null;
    if (level !== null && !levelSet.has(level)) {
      dropped.level += 1;
      level = null;
    }
    languages.push({ value, level, from });
  }

  /** @type {KeywordGroup[]} */
  const keywords = [];
  for (const g of out.keywords) {
    const concept = str(g?.concept);
    const from = str(g?.from);
    if (!concept || !from || !isObj(g)) {
      dropped.shape += 1;
      continue;
    }
    if (!fromOk(from) || !fair(concept, from)) continue;
    /** @type {Pick<KeywordGroup, "fr" | "nl" | "en">} */
    const group = { fr: [], nl: [], en: [] };
    for (const lang of LANGS) {
      /** @type {string[]} */
      const terms = [];
      for (const t of Array.isArray(g[lang]) ? g[lang] : []) {
        const term = str(t).replace(/\s+/g, " ");
        if (!term) {
          dropped.shape += 1;
          continue;
        }
        if (words(term) > KEYWORD_MAX_WORDS) {
          dropped.words += 1;
          continue;
        }
        if (!fair(term)) continue;
        if (!terms.includes(term)) terms.push(term);
      }
      group[lang] = terms;
    }
    if (LANGS.every(l => group[l].length === 0)) {
      dropped.words += 1;
      continue;
    }
    keywords.push({ concept, ...group, from });
  }

  /** @type {NeedSearch["years"]} */
  let years = null;
  if (isObj(out.years)) {
    const { min, max } = out.years;
    const from = str(out.years.from);
    /** @param {unknown} n @returns {n is number | null | undefined} */
    const bound = n => n === null || n === undefined || (typeof n === "number" && Number.isInteger(n) && n >= 0);
    if (
      !from ||
      !bound(min) ||
      !bound(max) ||
      (min == null && max == null) ||
      (min != null && max != null && min > max)
    )
      dropped.shape += 1;
    else if (fromOk(from) && fair(from)) years = { min: min ?? null, max: max ?? null, from };
  }

  /** @type {string[]} */
  const notes = [];
  for (const n of out.notes) {
    const note = str(n);
    if (!note) {
      dropped.shape += 1;
      continue;
    }
    if (fair(note)) notes.push(note);
  }

  return {
    search: {
      location: valueList(out.location),
      languages,
      keywords: applySectorWords(keywords, () => {
        dropped.shape += 1;
      }) /* sector-words: a "Sector: <name>" group takes the table's words; no such group: the same list; a sector group with no name, a name over 5 words or a third sector is dropped and counted in shape */,
      pastCompanies: valueList(out.pastCompanies),
      currentCompanies: valueList(out.currentCompanies),
      schools: valueList(out.schools),
      fieldsOfStudy: valueList(out.fieldsOfStudy),
      years,
      notes
    },
    fault: null,
    dropped
  };
}
