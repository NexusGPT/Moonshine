/* The vendor's query for the contract's search input: the values of the seven sections of "Select manually"
   (public/app/ui/lists.ts) and the keywords. From the seed's buildQuery, FIELD_MAP and LIST_MAP
   (server/app/routes/v3/people-search.ts); the screen values and their vendor values are list-map.json.

   planOf({ sections, keywords }) -> { query, notSearched: [{ section, value }] }
     each section with values: one must clause, any of its values (bool should of terms)
       ind    industry; a group with no vendor value of its own stands for the vendor values of the industries under it
       func   job_title_role or job_title_sub_role
       level  job_title_levels
       csize  job_company_size
       ctype  never: the vendor has no company type to search (the seed's NOT_SEARCHED)
       loc    the place's own parts (places.ts)
       lang   languages.name (places.ts languagesOf)
     keywords: the whole text, or each of its words, in a title, a summary or a skill (keyClauses of the server's builder)
     A value with no vendor value is left out and named in notSearched. When nothing is left to search, the query is
     the people with a current job title: never an empty query. A section that is not one of the seven: invalid.

   criteriaPlanOf(criteria) -> { query, notSearched }   the query of a need's criteria: the server's own builder of the vendor's query
     (buildQuery: titles with their time, companies, schools, degrees, skills, years, keyword groups, what is left out), its places
     and languages in the vendor's values. Nothing to search: invalid, so a search of everyone is never paid. */

import { readFileSync } from "node:fs";
import { ConnectorError } from "../../../../server/connectors/errors.ts";
import { type Criteria, SECTIONS } from "../../../../server/connectors/contracts/people-search.ts";
import { buildQuery, keyClauses, keyCondition, notSearchedOf } from "../../../../server/app/routes/v3/people-search.ts";
import { listsOf } from "../../../_lib/screen-lists.ts";
import { languagesOf, placeOf } from "./places.ts";

const MAP: Record<"level" | "csize" | "ind", Record<string, string>> & {
  func: Record<string, { role?: string; subrole?: string }>;
} = JSON.parse(readFileSync(new URL("./list-map.json", import.meta.url), "utf8"));
export const NOTHING_LEFT = Object.freeze({ bool: { must: [{ exists: { field: "job_title" } }] } });

/** One clause of the vendor's query. */
export type Clause = import("../../../../server/connectors/contracts/_shapes.ts").JsonObject;

const term = (field: string, v: string): Clause => ({ term: { [field]: v } });

/** The vendor clauses of one value of a section: [] when the vendor has none. */
export function clausesOf(section: string, value: string): Clause[] {
  if (section === "level") return MAP.level[value] ? [term("job_title_levels", MAP.level[value])] : [];
  if (section === "csize") return MAP.csize[value] ? [term("job_company_size", MAP.csize[value])] : [];
  if (section === "func") {
    const f = MAP.func[value];
    return f?.role ? [term("job_title_role", f.role)] : f?.subrole ? [term("job_title_sub_role", f.subrole)] : [];
  }
  if (section === "ind") {
    if (MAP.ind[value]) return [term("industry", MAP.ind[value])];
    const under = listsOf()
      .ind.filter(
        e =>
          e.v !== value &&
          String(e.path ?? "")
            .split(" > ")
            .includes(value)
      )
      .map(e => MAP.ind[e.v])
      .filter(Boolean);
    return [...new Set(under)].map(v => term("industry", v));
  }
  if (section === "loc") {
    const { clause } = placeOf(value);
    return clause ? [clause] : [];
  }
  if (section === "lang") return languagesOf(value).map(v => term("languages.name", v));
  return []; /* ctype */
}

export function planOf({
  sections = {},
  keywords
}: {
  sections?: Record<string, string[] | undefined>;
  keywords?: string;
} = {}) {
  const must: Clause[] = [];
  const notSearched: { section: string; value: string }[] = [];
  for (const [section, values] of Object.entries(sections ?? {})) {
    if (!SECTIONS.includes(section))
      throw new ConnectorError("invalid", `no section ${section}: the sections are ${SECTIONS.join(", ")}`);
    const should: Clause[] = [];
    for (const value of values ?? []) {
      const c = clausesOf(section, value);
      if (c.length) should.push(...c);
      else notSearched.push({ section, value });
    }
    if (should.length) must.push({ bool: { should } });
  }
  const words = (keywords ?? "").split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w));
  if (words.length)
    must.push({
      bool: { should: [...keyClauses(words.join(" ")), { bool: { must: words.map(w => keyCondition([w])) } }] }
    });
  return { query: must.length ? { bool: { must } } : structuredClone(NOTHING_LEFT), notSearched };
}

const NO_FIELD = "People Data Labs has nothing to search this by";
const NO_VALUE = "People Data Labs has no such value";
const BY_TOWN = "People Data Labs does not know the wider place, so the town alone is searched";

export function criteriaPlanOf(criteria: Criteria) {
  const given = criteria.fields ?? {},
    { loc, lang } = given;
  const spoken = (v: string[]) => v.flatMap(languagesOf);
  const c = {
    ...criteria,
    languages: spoken(criteria.languages),
    fields: { ...given, ...(lang ? { lang: { ...lang, inc: spoken(lang.inc), exc: spoken(lang.exc) } } : {}) }
  };
  const query = buildQuery(c, v => {
    const { clause } = placeOf(v);
    return clause ? [clause] : [];
  });
  if (!query.bool.must.length)
    throw new ConnectorError("invalid", "none of these criteria can be searched on People Data Labs");
  const places = [...new Set([...criteria.locations, ...(loc?.inc ?? []), ...(loc?.exc ?? [])])];
  const none = places.filter(v => !placeOf(v).clause),
    loose = places.filter(v => placeOf(v).loose);
  const locations = { id: "loc", label: "Locations" };
  return {
    query,
    notSearched: [
      ...notSearchedOf(c.fields, c).map(x => ({ ...x, reason: x.values ? NO_VALUE : NO_FIELD })),
      ...(none.length ? [{ ...locations, values: none, reason: NO_VALUE }] : []),
      ...(loose.length ? [{ ...locations, values: loose, reason: BY_TOWN, approximate: true }] : [])
    ]
  };
}
