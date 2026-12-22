/* Pure part: the keyword writer's search (the `search` of _ai-need-search.mjs mapNeedSearch) as the page's criteria map.
   Not a route: the router skips a file that starts with "_". No I/O, no clock, no log. } }, only the fields that have a value:
       location -> loc.inc · languages -> lang.inc · pastCompanies -> pastco.inc · currentCompanies -> comp.inc · schools -> school.inc ·
       fieldsOfStudy -> field.inc · years -> years.range { min, max } (inc empty) ·
       keywords -> key.groups (one group per concept: its French, Dutch and English words, in that order, doubles removed),
                   key.labels (the concept names, same order), key.inc (every word, in group order, doubles removed).
   A null search gives {}. Doubles are compared in lower case with runs of spaces made single; the first form is kept. key.groups, key.labels and key.inc hold the required groups only; key.more holds the other
   groups in the writer's order, each { label, words }, at most KEY_MORE_MAX of them, each with the limits of a searched group
   (people-search.mjs KEY_GROUP_WORDS_MAX words, KEY_WORD_CHARS_MAX characters a word; a group left empty is dropped); no key.more when
   there is none. The search routes never search key.more (people-search.mjs cleanFields keeps only inc, exc, range and groups). */

/** @import { NeedSearch } from "./_ai-need-search.mjs" */
/** One field of the page's criteria map. @typedef {{ inc?: string[], range?: { min: number | null, max: number | null },
      groups?: string[][], labels?: string[], more?: { label: string, words: string[] }[] }} SearchFieldValues */
import { KEY_GROUP_WORDS_MAX, KEY_WORD_CHARS_MAX } from "./people-search.mjs";

export const WIDER_LABEL = "Wider terms (left out of the core)";
/** The most offered groups in key.more (docs/CONSTANTS.md row 19). */
export const KEY_MORE_MAX = 12;

/** @type {readonly ("fr" | "nl" | "en")[]} */
const LANGS = Object.freeze(["fr", "nl", "en"]);
/** @param {unknown} v */
const text = v => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
/** The texts of a list, once each (lower case compared), empty ones left out. */
function once(/** @type {unknown[]} */ xs) {
  /** @type {string[]} */
  const out = [];
  /** @type {Set<string>} */
  const seen = new Set();
  for (const x of xs) {
    const t = text(x);
    const l = t.toLowerCase();
    if (t && !seen.has(l)) {
      seen.add(l);
      out.push(t);
    }
  }
  return out;
}
const values = (/** @type {{ value?: string }[] | undefined} */ list) =>
  once((Array.isArray(list) ? list : []).map(x => x?.value));
const num = (/** @type {unknown} */ n) => (typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null);

/** An offered group's words with the limits of a searched group. */
const offered = (/** @type {string[]} */ words) =>
  words.filter(w => w.length <= KEY_WORD_CHARS_MAX).slice(0, KEY_GROUP_WORDS_MAX);

/** The writer's search -> the page's criteria map; `required`: how many of its first groups are required (absent: all). */
export function searchToFields(
  /** @type {Partial<NeedSearch> | null} */ search,
  /** @type {{ required?: number }} */ { required } = {}
) {
  const s = search && typeof search === "object" && !Array.isArray(search) ? search : null;
  /** @type {{ [id: string]: SearchFieldValues }} */
  const out = {};
  if (!s) return out;
  const put = (/** @type {string} */ id, /** @type {{ value?: string }[] | undefined} */ list) => {
    const inc = values(list);
    if (inc.length) out[id] = { inc };
  };
  put("loc", s.location);
  put("lang", s.languages);
  /** @type {string[][]} */
  const groups = [];
  /** @type {string[]} */
  const labels = [];
  /** @type {{ label: string, words: string[] }[]} */
  const wider = [];
  for (const g of Array.isArray(s.keywords) ? s.keywords : []) {
    if (!g || typeof g !== "object") continue;
    const words = once(LANGS.flatMap(l => (Array.isArray(g[l]) ? g[l] : [])));
    if (!words.length) continue;
    if (g.offered === true) {
      wider.push({ label: WIDER_LABEL, words: offered(words) });
      continue;
    }
    groups.push(words);
    labels.push(text(g.concept));
  }
  const n = typeof required === "number" && Number.isInteger(required) && required >= 1 ? required : groups.length;
  if (groups.length) {
    const req = groups.slice(0, n);
    out.key = { inc: once(req.flat()), groups: req, labels: labels.slice(0, n) };
    const more = [...wider, ...groups.slice(n).map((words, i) => ({ label: labels[n + i], words: offered(words) }))]
      .filter(g => g.words.length)
      .slice(0, KEY_MORE_MAX);
    if (more.length) out.key.more = more;
  }
  put("pastco", s.pastCompanies);
  put("comp", s.currentCompanies);
  put("school", s.schools);
  put("field", s.fieldsOfStudy);
  const y = s.years && typeof s.years === "object" ? { min: num(s.years.min), max: num(s.years.max) } : null;
  if (y && (y.min != null || y.max != null)) out.years = { inc: [], range: y };
  return out;
}
