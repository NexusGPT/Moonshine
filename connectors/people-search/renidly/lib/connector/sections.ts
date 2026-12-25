/* The seven sections of "Select manually" (public/app/ui/lists.ts) and the keywords -> the provider's search filters.
   Exact filters, the ones the seed's plan sends (lib/plan.ts):
     loc    geo_country_code and geo_city (lib/places.ts); a state, a region or a continent has no filter and is refused
     lang   speaks_language (the English name, as lists.ts writes it)
     csize  company_size_min / company_size_max of the bucket ("11-50 employees", "10,001+ employees", "Self-employed")
   No exact filter (the seed's plan names them "no filter this value can fill with certainty"); the value is sent as a word:
     func, level   a word of the headline
     ind, ctype    a word of the summary
   keywords        a word of the summary (with a headline word) or of the headline (alone)
   Several values of one section: one query per value; queriesOf answers every combination, at most QUERIES_MAX. */

import { ConnectorError } from "../../../../../server/connectors/errors.ts";
import { SECTIONS } from "../../../../../server/connectors/contracts/people-search.ts";
import { readPlace } from "../places.ts";

export const QUERIES_MAX = 6;
/** The provider refuses a summary or headline under 3 characters (lib/plan.ts RENIDLY_WORD_MIN). */
export const WORD_MIN = 3;

/** The provider's filters of one query. */
export type Params = Record<string, string | number | boolean>;
export function placeParams(v: string): Params {
  const { params } = readPlace(v);
  if (!params)
    throw new ConnectorError("invalid", `the people search cannot ask "${short(v)}": choose a town or a country`);
  return params;
}

export function sizeParams(v: string): Params {
  const t = String(v).replace(/,/g, "");
  if (/self-employed/i.test(t)) return { company_size_min: 1, company_size_max: 1 };
  let m = /(\d+)\s*-\s*(\d+)/.exec(t);
  if (m) return { company_size_min: Number(m[1]), company_size_max: Number(m[2]) };
  m = /(\d+)\s*\+/.exec(t);
  if (m) return { company_size_min: Number(m[1]) };
  throw new ConnectorError("invalid", `the company headcount "${short(v)}" is not a range the people search knows`);
}

const short = (v: string) => String(v).slice(0, 60);
const word = (v: string, what: string) => {
  const w = String(v).trim();
  if (w.length < WORD_MIN)
    throw new ConnectorError(
      "invalid",
      `the ${what} "${short(w)}" is too short for this search: ${WORD_MIN} letters at least`
    );
  return w;
};
const ONE: Record<string, (v: string) => Params> = {
  loc: placeParams,
  lang: v => ({ speaks_language: String(v).trim() }),
  csize: sizeParams,
  func: v => ({ headline: word(v, "job function") }),
  level: v => ({ headline: word(v, "seniority") }),
  ind: v => ({ summary: word(v, "industry") }),
  ctype: v => ({ summary: word(v, "company type") })
};

/** [{ params }] of one search, or throws ConnectorError invalid (an unknown section, too many combinations, no filter at all). */
export function queriesOf({
  sections = {},
  keywords
}: {
  sections?: Record<string, string[] | undefined>;
  keywords?: string;
} = {}) {
  for (const s of Object.keys(sections))
    if (!SECTIONS.includes(s)) throw new ConnectorError("invalid", `no section ${short(s)}`);
  let combos: Params[] = [{}];
  for (const s of SECTIONS) {
    const vals = [...new Set((sections[s] || []).map(v => String(v).trim()).filter(Boolean))];
    if (!vals.length) continue;
    const next: Params[] = [];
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
