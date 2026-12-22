/* }
   A record is answered only when its file is SHOWN under this person: the file's own record "@server/person-file.<fileId>" names the same
   person (a hidden file names "hold:..."); the CV record names that person too. ONE statement, by keys only: the person's list, then for
   each 16-hex file id of it, the file's small record and the CV record by their exact keys. A file id is checked to be 16 hex characters
   before any key is made of it, so no key it makes can be a file piece (".p<k>") or a picture's bytes (".d"); the table is never scanned.

   CvRecord = { file, name, lang, role, experiences: [{ role, org, start, end, place, text }], degrees: [{ title, school, year }],
                certifications: [{ title }], languages: [{ language, level }], tools: [{ tool }] }
   Every text trimmed, a missing text "", a missing list []; an item with no text at all is left out; older fields (environment, tools of
   an experience, expertises) and every field not named above are left out. Limits: LIMITS. Order: the most experiences first, then the
   file name, then the file id. No other score, search or AI task reads it; a person's birth date, age, gender and picture
   are never read by any of them. This file is imported by the copy's routes only. A log line holds a route, a code and counts: never a name, an employer or a file name. */

/** @import { Database, Rows } from "../db/database.mjs" */
import { faultOf } from "../db/database.mjs";
export const PREFIX = "@server/person-cv.";
export const LIST_PREFIX = "@server/person-cvs.";
const FILE_PREFIX = "@server/person-file.";
export const LIMITS = Object.freeze({
  experiences: 40,
  degrees: 20,
  certifications: 30,
  languages: 20,
  tools: 60,
  experienceText: 2000
});
/** The most file ids read from one person's list (a guard; a person has a few files). */
export const MAX_FILES = 100;
/** A person id as the CRM contract allows it (personKey of src/contracts/crm-connector.mjs): the kind, then 1 to 40 letters, digits, "_" or "-". */
export const PERSON = /^(candidate|resource):[A-Za-z0-9_-]{1,40}$/;
const NO_TABLE = "42P01";
const LOG = "[person-cv]";

/** A line of the log: a route, a code and numbers. */
export function cvLog(/** @type {string} */ code, /** @type {{ [name: string]: number }} */ counts = {}) {
  const extra = Object.entries(counts)
    .filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === "number" && Number.isFinite(v))
    .map(([k, v]) => ` ${k}=${Math.round(v)}`)
    .join("");
  console.log(`${LOG} cv: ${/^[a-z-]{1,20}$/.test(code) ? code : "ok"}${extra}`);
}

/** "<kind>:<crmId>" of a request, or null. */
export const parseCvPerson = (/** @type {unknown} */ v) => (typeof v === "string" && PERSON.test(v) ? v : null);

/* ONE statement, by keys only. $1 the list's key, $2 the person. */
export const CV_SQL = `with list as (select value->'files' as files from app_state where key = $1),
  ids as (select distinct f.id from list, jsonb_array_elements_text(case when jsonb_typeof(list.files) = 'array' then list.files else '[]'::jsonb end) as f(id)
    where f.id ~ '^[0-9a-f]{16}$' limit ${MAX_FILES})
  select ids.id as file, fr.value->>'name' as file_name, r.value as cv from ids
    join app_state fr on fr.key = '${FILE_PREFIX}' || ids.id
    join app_state r on r.key = '${PREFIX}' || ids.id
  where fr.value->>'person' = $2 and r.value->>'person' = $2`;

const str = (/** @type {unknown} */ v, max = Infinity) => {
  const t = typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
  return t.length > max ? t.slice(0, max).trimEnd() : t;
};
/** The items of a list as objects with the named texts; an item with no text at all is left out; at most `max`. */
const listOf = (
  /** @type {unknown} */ v,
  /** @type {string[]} */ keys,
  /** @type {number} */ max,
  /** @type {{ [key: string]: number }} */ cut = {}
) =>
  (Array.isArray(v) ? v : [])
    .filter(x => x && typeof x === "object" && !Array.isArray(x))
    .map(x => Object.fromEntries(keys.map(k => [k, str(x[k], cut[k])])))
    .filter(x => keys.some(k => x[k] !== ""))
    .slice(0, max);

/** One stored record in the CvRecord shape. */
/** @param {string} file @param {unknown} fileName @param {{ [k: string]: unknown } | null | undefined} r */
export function toCvRecord(file, fileName, r) {
  const v = r && typeof r === "object" && !Array.isArray(r) ? r : {};
  return {
    file,
    name: str(v.name) || str(fileName),
    lang: str(v.lang),
    role: str(v.role),
    experiences: listOf(v.experiences, ["role", "org", "start", "end", "place", "text"], LIMITS.experiences, {
      text: LIMITS.experienceText
    }),
    degrees: listOf(v.degrees, ["title", "school", "year"], LIMITS.degrees),
    certifications: listOf(v.certifications, ["title"], LIMITS.certifications),
    languages: listOf(v.languages, ["language", "level"], LIMITS.languages),
    tools: listOf(v.tools, ["tool"], LIMITS.tools)
  };
}

const noTable = (/** @type {unknown} */ e) => faultOf(e).pgCode === NO_TABLE || faultOf(e).code === NO_TABLE;

/** The CV records of a person, best first: [CvRecord]; [] when none or no table. ONE statement. */
export async function readPersonCv(/** @type {Database} */ db, /** @type {string | null} */ person) {
  /** @type {Rows<{ file: string, fileName: string | null, cv: { [k: string]: unknown } }>["rows"]} */
  let rows;
  try {
    /** @type {Rows<{ file: string, fileName: string | null, cv: { [k: string]: unknown } }>} */
    const answer = await db.query(CV_SQL, [LIST_PREFIX + person, person]);
    rows = answer.rows;
  } catch (e) {
    if (noTable(e)) return [];
    throw e;
  }
  return rows
    .map(r => toCvRecord(r.file, r.fileName, r.cv))
    .sort(
      (x, y) =>
        y.experiences.length - x.experiences.length ||
        (x.name < y.name ? -1 : x.name > y.name ? 1 : 0) ||
        (x.file < y.file ? -1 : 1)
    );
}
