/* The seven sections of "Select manually" (public/app/ui/lists.js) and the keywords -> the provider's search filters.
   Exact filters, the ones the seed's plan sends (lib/plan.mjs):
     loc    a country: geo_country_code (its two letters); any other place: geo_city (the part before the first comma) and,
            when the last part is a country, its geo_country_code (lib/plan.mjs placeOf)
     lang   speaks_language (the English name, as lists.js writes it)
     csize  company_size_min / company_size_max of the bucket ("11-50 employees", "10,001+ employees", "Self-employed")
   No exact filter (the seed's plan names them "no filter this value can fill with certainty"); the value is sent as a word:
     func, level   a word of the headline
     ind, ctype    a word of the summary
   keywords        a word of the summary (with a headline word) or of the headline (alone)
   Several values of one section: one query per value; queriesOf answers every combination, at most QUERIES_MAX. */

import { ConnectorError } from "../../../../../server/connectors/errors.mjs";
import { SECTIONS } from "../../../../../server/connectors/contracts/people-search.mjs";

export const QUERIES_MAX = 6;
/** The provider refuses a summary or headline under 3 characters (lib/plan.mjs RENIDLY_WORD_MIN). */
export const WORD_MIN = 3;

const NAMES = new Intl.DisplayNames(["en"], { type: "region" });
/** @type {Map<string, string>} */
const COUNTRY = new Map();
for (let a = 65; a <= 90; a++)
  for (let b = 65; b <= 90; b++) {
    const cc = String.fromCharCode(a, b);
    /** @type {string | null | undefined} */
    let n;
    try {
      n = NAMES.of(cc);
    } catch {
      n = null;
    }
    if (n && n !== cc) COUNTRY.set(n.toLowerCase(), cc);
  }
/** The two letters of a country's English name, or null. @param {unknown} v */
export const countryCode = v =>
  COUNTRY.get(
    String(v ?? "")
      .trim()
      .toLowerCase()
  ) ?? null;

/** The provider's filters of one query. @typedef {Record<string, string | number | boolean>} Params */
/** @param {string} v @returns {Params} */
export function placeParams(v) {
  const t = String(v).trim(),
    cc = countryCode(t);
  if (cc) return { geo_country_code: cc };
  const parts = t
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);
  const last = parts.length > 1 ? countryCode(parts[parts.length - 1]) : null;
  return { geo_city: (parts[0] || t).replace(/\s+(Area|City)$/i, ""), ...(last ? { geo_country_code: last } : {}) };
}

/** @param {string} v @returns {Params} */
export function sizeParams(v) {
  const t = String(v).replace(/,/g, "");
  if (/self-employed/i.test(t)) return { company_size_min: 1, company_size_max: 1 };
  let m = /(\d+)\s*-\s*(\d+)/.exec(t);
  if (m) return { company_size_min: Number(m[1]), company_size_max: Number(m[2]) };
  m = /(\d+)\s*\+/.exec(t);
  if (m) return { company_size_min: Number(m[1]) };
  throw new ConnectorError("invalid", `the company headcount "${short(v)}" is not a range the people search knows`);
}

/** @param {string} v */
const short = v => String(v).slice(0, 60);
/** @param {string} v @param {string} what */
const word = (v, what) => {
  const w = String(v).trim();
  if (w.length < WORD_MIN)
    throw new ConnectorError(
      "invalid",
      `the ${what} "${short(w)}" is too short for this search: ${WORD_MIN} letters at least`
    );
  return w;
};
/** @type {Record<string, (v: string) => Params>} */
const ONE = {
  loc: placeParams,
  lang: v => ({ speaks_language: String(v).trim() }),
  csize: sizeParams,
  func: v => ({ headline: word(v, "job function") }),
  level: v => ({ headline: word(v, "seniority") }),
  ind: v => ({ summary: word(v, "industry") }),
  ctype: v => ({ summary: word(v, "company type") })
};

/** [{ params }] of one search, or throws ConnectorError invalid (an unknown section, too many combinations, no filter at all).
    @param {{ sections?: Record<string, string[] | undefined>, keywords?: string }} [asked] */
export function queriesOf({ sections = {}, keywords } = {}) {
  for (const s of Object.keys(sections))
    if (!SECTIONS.includes(s)) throw new ConnectorError("invalid", `no section ${short(s)}`);
  /** @type {Params[]} */
  let combos = [{}];
  for (const s of SECTIONS) {
    const vals = [...new Set((sections[s] || []).map(v => String(v).trim()).filter(Boolean))];
    if (!vals.length) continue;
    /** @type {Params[]} */
    const next = [];
    for (const c of combos)
      for (const v of vals) {
        const p = ONE[s](v);
        /* two word filters on one field: the second goes to the other field when it is free; both taken: refused, never dropped */
        const field = p.headline ? "headline" : p.summary ? "summary" : null,
          other = field === "headline" ? "summary" : "headline";
        if (field && c[field]) {
          if (c[other])
            throw new ConnectorError(
              "invalid",
              "this search holds more words than the people search can take: two at most (one of the headline, one of the summary)"
            );
          next.push({ ...c, [other]: p[field] });
        } else next.push({ ...c, ...p });
      }
    combos = next;
    if (combos.length > QUERIES_MAX)
      throw new ConnectorError(
        "invalid",
        `too many values for one search: at most ${QUERIES_MAX} combinations of the sections`
      );
  }
  const k = typeof keywords === "string" ? keywords.trim() : "";
  if (k)
    combos = combos.map(c => {
      if (!c.summary) return { ...c, summary: word(k, "keyword") };
      if (!c.headline) return { ...c, headline: word(k, "keyword") };
      throw new ConnectorError(
        "invalid",
        "this search holds more words than the people search can take: two at most (one of the headline, one of the summary)"
      );
    });
  if (combos.some(c => !Object.keys(c).length))
    throw new ConnectorError("invalid", "add a keyword or a value of a section");
  return combos.map(params => ({ params }));
}
