/* The vendor's query for the contract's search input: the values of the seven sections of "Select manually"
   (public/app/ui/lists.js) and the keywords. From the seed's buildQuery, FIELD_MAP and LIST_MAP
   (server/app/routes/v3/people-search.mjs); the screen values and their vendor values are list-map.json.

   planOf({ sections, keywords }) -> { query, notSearched: [{ section, value }] }
     each section with values: one must clause, any of its values (bool should of terms)
       ind    industry; a group with no vendor value of its own stands for the vendor values of the industries under it
       func   job_title_role or job_title_sub_role
       level  job_title_levels
       csize  job_company_size
       ctype  never: the vendor has no company type to search (the seed's NOT_SEARCHED)
       loc    a region: location_continent; a country: location_country; an area: location_name (its words)
       lang   languages.name (the language's first word: "Chinese - Simplified" is chinese)
     keywords: one must clause, the words in any of the five fields of the seed's KEY_FIELDS
     A value with no vendor value is left out and named in notSearched. When nothing is left to search, the query is
     the people with a current job title: never an empty query. A section that is not one of the seven: invalid. */

import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { ConnectorError } from "../../../../server/connectors/errors.mjs";
import { SECTIONS } from "../../../../server/connectors/contracts/people-search.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** @type {Record<"level" | "csize" | "ind", Record<string, string>> & { func: Record<string, { role?: string, subrole?: string }> }} */
const MAP = JSON.parse(readFileSync(path.join(HERE, "list-map.json"), "utf8"));
const LISTS_FILE = path.resolve(HERE, "../../../../public/app/ui/lists.js");
export const KEY_FIELDS = ["job_title", "summary", "skills", "experience.title.name", "experience.summary"];
export const NOTHING_LEFT = Object.freeze({ bool: { must: [{ exists: { field: "job_title" } }] } });

/** @typedef {{ v: string, g?: string, k?: string, path?: string }} Entry */
/** One clause of the vendor's query. @typedef {import("../../../../server/connectors/contracts/_shapes.mjs").JsonObject} Clause */
/** @type {Record<string, Entry[]> | null} */
let lists = null;
/** The entries of lists.js, read once: { ind: [{ v, g, path }], loc: [{ v, g, k }], ... }. */
function listsOf() {
  if (!lists) {
    /** @type {{ window: { O01LISTS?: Record<string, { values?: Entry[] }> } }} */
    const ctx = { window: {} };
    vm.runInNewContext(readFileSync(LISTS_FILE, "utf8"), ctx, { filename: LISTS_FILE });
    lists = Object.fromEntries(SECTIONS.map(s => [s, ctx.window.O01LISTS?.[s]?.values ?? []]));
  }
  return lists;
}

/** @param {string} field @param {string} v @returns {Clause} */
const term = (field, v) => ({ term: { [field]: v } });

/** The vendor clauses of one value of a section: [] when the vendor has none.
    @param {string} section @param {string} value @returns {Clause[]} */
export function clausesOf(section, value) {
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
    const e = listsOf().loc.find(x => x.v === value);
    if (e?.k === "Region") return [term("location_continent", value.toLowerCase())];
    if (e?.k === "Country") return [term("location_country", value.toLowerCase())];
    const words = value
      .replace(/\bArea\b/g, "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    return words ? [{ match_phrase: { location_name: words } }] : [];
  }
  if (section === "lang") {
    const w = value
      .split(/\s+-\s+|\s+/)[0]
      .trim()
      .toLowerCase();
    return w ? [term("languages.name", w)] : [];
  }
  return []; /* ctype */
}

/** @param {{ sections?: Record<string, string[] | undefined>, keywords?: string }} [asked] */
export function planOf({ sections = {}, keywords } = {}) {
  /** @type {Clause[]} */
  const must = [];
  /** @type {{ section: string, value: string }[]} */
  const notSearched = [];
  for (const [section, values] of Object.entries(sections ?? {})) {
    if (!SECTIONS.includes(section))
      throw new ConnectorError("invalid", `no section ${section}: the sections are ${SECTIONS.join(", ")}`);
    /** @type {Clause[]} */
    const should = [];
    for (const value of values ?? []) {
      const c = clausesOf(section, value);
      if (c.length) should.push(...c);
      else notSearched.push({ section, value });
    }
    if (should.length) must.push({ bool: { should } });
  }
  const k = typeof keywords === "string" ? keywords.trim().toLowerCase() : "";
  if (k) must.push({ bool: { should: KEY_FIELDS.map(f => ({ match: { [f]: k } })) } });
  return { query: must.length ? { bool: { must } } : structuredClone(NOTHING_LEFT), notSearched };
}
