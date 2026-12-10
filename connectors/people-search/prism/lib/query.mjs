/* The seven sections of "Select manually" (public/app/ui/lists.js) and the keywords -> the body of the service's search.
     query         one plain-English sentence holding the keywords and every value of every section
     requirements  locations  <- loc (where a person lives: the service's "cities, regions or countries")
     preferences   industries <- ind; seniority <- level and company_size <- csize, only for a value that is exactly one of the
                   service's own (SENIORITY, SIZE below); any other value is in the sentence only
   func, ctype and lang have no field of the service: they are in the sentence only.
   bodyOf({ sections, keywords }) -> { query, requirements?, preferences? } or throws ConnectorError invalid. */

import { ConnectorError } from "../../../../server/connectors/errors.mjs";
import { SECTIONS } from "../../../../server/connectors/contracts/people-search.mjs";

/** The service's longest query and its most values of one field. */
export const QUERY_MAX = 4000;
export const FIELD_MAX = 25;

/** lists.js seniority -> the service's seniority. */
export const SENIORITY = Object.freeze({ "Entry-level": "entry", Senior: "senior", Manager: "manager", Director: "director", "Vice President (VP)": "vp", "Chief X Officer (CxO)": "cxo" });
/** lists.js company headcount -> the service's company_size, where the two ranges are the same. */
export const SIZE = Object.freeze({ "1-10 employees": "1-10", "11-50 employees": "11-50", "51-200 employees": "51-200", "1001-5000 employees": "1001-5000" });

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
  if (vals.loc.length) requirements.locations = field(vals.loc, "locations");
  if (vals.ind.length) preferences.industries = field(vals.ind, "industries");
  const seniority = [...new Set(vals.level.map((v) => SENIORITY[v]).filter(Boolean))];
  if (seniority.length) preferences.seniority = seniority;
  const size = [...new Set(vals.csize.map((v) => SIZE[v]).filter(Boolean))];
  if (size.length) preferences.company_size = size;
  return {
    query,
    ...(Object.keys(requirements).length ? { requirements } : {}),
    ...(Object.keys(preferences).length ? { preferences } : {}),
  };
}
