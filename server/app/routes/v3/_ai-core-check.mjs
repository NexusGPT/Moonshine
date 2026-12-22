/* Not a route: the router skips a file that starts with "_". No I/O, no clock, no log. The call is ai.mjs needSearch.

   Input of the task   { text, specialty: { fr, nl, en } (the writer's raw plan.mainFunction; a missing language is ""), terms }
                       terms: [{ term, langs }] (delta of 7 Dec: was a list of texts): the distinct terms of the first group over fr, nl,
                       en, in the order met, at most CORE_TERMS_MAX; langs: the lists of the first group that hold the term, in the order
                       fr, nl, en. A plan.mainFunction that is absent, null or empty in all three languages: the check is not called
                       (outcome no-specialty).
   Answer of the task  { verdicts: [{ term, keep, reason }], add: [{ term, lang, from }] }
   Reading, strictly (readCheck): a verdict about a term that was not sent is ignored and counted; a sent term with no verdict, two
   verdicts that differ, or a keep that is not true or false, is kept. keep is true exactly when the reason is ok (the task's eight
   reasons: ok, protected, not_written, other_specialty, ambiguous, unnamed_tool, sector_wide, generic); a verdict whose keep and reason
   disagree is applied as its keep says and counted in ignored. An added term is taken only when its lang is fr, nl or en, it has
   at most ADD_WORDS_MAX words and KEY_WORD_CHARS_MAX characters, it is not in the first group (letter case aside), its `from` stands in
   the text (letter case aside, runs of spaces read as one) and it holds no protected trait; at most ADD_MAX are taken, the rest ignored
   and counted.
   Applying (applyCheck), in the first group only: a dropped term leaves every language list that holds it; an added term goes at the end
   of its language's list. Dropped terms whose reason is neither not_written nor protected go to one more group, last:
   { concept: WIDER_CONCEPT, fr, nl, en (each dropped term in the lists that held it), from: "", offered: true } (never required:
   _ai-search-fields.mjs). A check that would drop every sent term changes nothing (outcome dropped-all). */

/** @import { KeywordGroup, NeedSearch, NeedSearchAnswer } from "./_ai-need-search.mjs" */
/** @typedef {"fr" | "nl" | "en"} Lang */
/** The answer of the step check-keywords in its declared form (readCheck tests it at run time).
    @typedef {{ verdicts: { term: string, keep: boolean, reason: string }[], add?: { term: string, lang: Lang, from: string }[] }} CheckAnswer */
/** @typedef {{ drop: Map<string, string>, add: { term: string, lang: Lang }[], ignored: number }} Reading */
import { loose } from "./_ai-need-search.mjs";
import { protectedTraitOf } from "./ai-reasons.mjs";
import { KEY_GROUP_WORDS_MAX, KEY_WORD_CHARS_MAX } from "./people-search.mjs";

/** The AI step of the check (ai-steps/check-keywords/). */
export const CORE_CHECK_STEP = "check-keywords";
/** The check's own time limit, the margin it leaves to the caller's limit, and the least time left for it to be called (docs/CONSTANTS.md
    row 20). Tests shorten them. */
export const CORE_CHECK_TIMING = { timeoutMs: 8000, marginMs: 500, minLeftMs: 1500 };
/** The most added terms taken; the most words of one added term; the most terms sent (the limit of a searched group, row 16). */
export const ADD_MAX = 8;
export const ADD_WORDS_MAX = 3;
export const CORE_TERMS_MAX = KEY_GROUP_WORDS_MAX;
/** The reasons of a dropped term that is never offered back (row 20). */
export const NOT_OFFERED = Object.freeze(["not_written", "protected"]);
export const WIDER_CONCEPT = "Wider terms";
/** @type {readonly Lang[]} */
const LANGS = Object.freeze(["fr", "nl", "en"]);
/** @param {unknown} v @returns {v is { [key: string]: unknown }} */
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
/** @param {unknown} v */
const clean = v => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const keyOf = (/** @type {unknown} */ t) => clean(t).toLowerCase();

/** The check's `check` value before or without a call: numbers only. */
export const checkOf = (
  /** @type {string} */ outcome,
  /** @type {{ dropped?: number, added?: number, offered?: number, ignored?: number, ms?: number }} */ n = {}
) => ({
  outcome,
  dropped: n.dropped || 0,
  added: n.added || 0,
  offered: n.offered || 0,
  ignored: n.ignored || 0,
  ms: n.ms || 0
});

/** The distinct terms of the search's first group, in the order met over fr, nl, en, at most CORE_TERMS_MAX; [] when there is none. */
export function coreTerms(/** @type {NeedSearch | null | undefined} */ search) {
  const g = search && Array.isArray(search.keywords) ? search.keywords[0] : null;
  if (!isObj(g)) return [];
  /** @type {string[]} */
  const out = [];
  /** @type {Set<string>} */
  const seen = new Set();
  for (const l of LANGS)
    for (const t of Array.isArray(g[l]) ? g[l] : []) {
      const c = clean(t),
        k = c.toLowerCase();
      if (c && !seen.has(k)) {
        seen.add(k);
        out.push(c);
      }
    }
  return out.slice(0, CORE_TERMS_MAX);
}

/** The distinct core terms with the lists of the first group that hold each: [{ term, langs }] (the task's input). */
export function coreTermsWithLangs(/** @type {NeedSearch} */ search) {
  const g = search.keywords[0],
    terms = coreTerms(search);
  return terms.map(term => ({
    term,
    langs: LANGS.filter(l => (Array.isArray(g[l]) ? g[l] : []).some(x => keyOf(x) === keyOf(term)))
  }));
}
/** True when the specialty has a text in at least one language (else the check is not called: no-specialty). */
export const hasSpecialty = (/** @type {{ fr?: string, nl?: string, en?: string } | null | undefined} */ sp) =>
  !!(sp && (sp.fr || sp.nl || sp.en));

/** The writer's raw plan.mainFunction as { fr, nl, en }: a missing or non-text language is "". */
export function specialtyOf(/** @type {NeedSearchAnswer} */ rawOut) {
  /** @type {{ fr?: string, nl?: string, en?: string }} */
  const m = isObj(rawOut) && isObj(rawOut.plan) && isObj(rawOut.plan.mainFunction) ? rawOut.plan.mainFunction : {};
  return { fr: clean(m.fr), nl: clean(m.nl), en: clean(m.en) };
}

/**
 * The task's answer read strictly: { fault } when it is not its form, else { drop: Map(key -> reason), add: [{ term, lang }], ignored }.
 * @param answer the task's parsed output
 * @param terms  the terms sent (coreTerms)
 * @param text   the text the writer received
 */
/** @returns {{ fault: string } | ({ fault?: undefined } & Reading)} */
export function readCheck(
  /** @type {CheckAnswer} */ answer,
  /** @type {string[]} */ terms,
  /** @type {string} */ text
) {
  if (!isObj(answer)) return { fault: "the answer is not an object" };
  if (!Array.isArray(answer.verdicts)) return { fault: "verdicts is not a list" };
  if (answer.add !== undefined && !Array.isArray(answer.add)) return { fault: "add is not a list" };
  let ignored = 0;
  const sent = new Set(terms.map(keyOf));
  /** @type {Map<string, { keep: boolean, reason: string }[]>} */
  const seen = new Map(); /* key -> [{ keep, reason }] */
  for (const v of answer.verdicts) {
    if (!isObj(v) || typeof v.term !== "string") {
      ignored += 1;
      continue;
    }
    const k = keyOf(v.term);
    if (!sent.has(k)) {
      ignored += 1;
      continue;
    }
    if (!seen.has(k)) seen.set(k, []);
    const reason = typeof v.reason === "string" ? v.reason.trim() : "";
    if (typeof v.keep === "boolean" && v.keep !== (reason === "ok"))
      ignored += 1; /* keep and reason disagree: keep is trusted, counted */
    seen.get(k)?.push({ keep: v.keep, reason });
  }
  /** @type {Map<string, string>} */
  const drop = new Map();
  for (const [k, vs] of seen) {
    if (vs.some(x => typeof x.keep !== "boolean")) continue; /* a keep that is not true or false keeps the term */
    if (vs.some(x => x.keep !== vs[0].keep)) continue; /* two verdicts that differ: kept */
    if (vs[0].keep === false)
      drop.set(
        k,
        vs.some(x => NOT_OFFERED.includes(x.reason))
          ? vs.find(x => NOT_OFFERED.includes(x.reason))?.reason
          : vs[0].reason
      );
  }
  const hay = loose(text),
    add = [],
    taken = new Set(sent);
  for (const a of answer.add || []) {
    const term = isObj(a) ? clean(a.term) : "",
      k = term.toLowerCase(),
      from = isObj(a) ? loose(a.from) : "";
    const ok =
      term &&
      LANGS.includes(a.lang) &&
      term.split(" ").length <= ADD_WORDS_MAX &&
      term.length <= KEY_WORD_CHARS_MAX &&
      !taken.has(k) &&
      from &&
      hay.includes(from) &&
      !protectedTraitOf(term) &&
      add.length < ADD_MAX;
    if (!ok) {
      ignored += 1;
      continue;
    }
    taken.add(k);
    add.push({ term, lang: a.lang });
  }
  return { drop, add, ignored };
}

/**
 * The reading applied to the first group: { search, check } where check counts dropped, added, offered, ignored (ms is the caller's).
 * The search is a new object; the input is not changed. Every sent term dropped: the search unchanged, outcome dropped-all.
 */
export function applyCheck(
  /** @type {NeedSearch} */ search,
  /** @type {string[]} */ terms,
  /** @type {Reading} */ reading
) {
  const { drop, add, ignored } = reading;
  if (terms.length && terms.every(t => drop.has(keyOf(t))))
    return { search, check: checkOf("dropped-all", { ignored }) };
  const core = search.keywords[0];
  const first = { ...core };
  /** @type {KeywordGroup} */
  const wider = { concept: WIDER_CONCEPT, fr: [], nl: [], en: [], from: "", offered: true };
  let offered = 0;
  /** @type {Set<string>} */
  const offeredKeys = new Set();
  for (const l of LANGS) {
    const list = Array.isArray(core[l]) ? core[l] : [];
    first[l] = list.filter(t => !drop.has(keyOf(t)));
    for (const t of list) {
      const r = drop.get(keyOf(t));
      if (r === undefined || NOT_OFFERED.includes(r)) continue;
      if (!wider[l].some(x => keyOf(x) === keyOf(t))) wider[l].push(t);
      offeredKeys.add(keyOf(t));
    }
  }
  offered = offeredKeys.size;
  for (const a of add) first[a.lang] = [...first[a.lang], a.term];
  const keywords = [first, ...search.keywords.slice(1), ...(offered ? [wider] : [])];
  return {
    search: { ...search, keywords },
    check: checkOf("ok", { dropped: drop.size, added: add.length, offered, ignored })
  };
}
