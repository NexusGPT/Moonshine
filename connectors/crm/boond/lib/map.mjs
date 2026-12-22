/* From CRM JSON:API rows to the contract shapes (README.md, "Mapping"). Every value leaves through its
   contract schema: a row the schema refuses throws `internal`, never a half-shaped row. */

/** @import { Row } from "./v3/map-common.mjs" */
/** @import { CrmPerson } from "../../../../src/contracts/types.ts" */
import { crmPersonSchema, crmAdapterRecordSchema } from "../../../../src/contracts/index.mjs";
import { CrmAdapterError } from "../../sample/lib/errors.mjs";
import { INTERVIEW_ACTION_TYPES, KINDS } from "./constants.mjs";
import { productName } from "../../../../server/settings/load.mjs";

const UNREADABLE = `CRM answered something ${productName()} cannot read.`;

/** `candidate:<crm id>` or `resource:<crm id>`. */
export const recordKey = (/** @type {string} */ kind, /** @type {string} */ crmId) => `${kind}:${crmId}`;

/** @returns {{ kind: 'candidate'|'resource', crmId: string } | null} null: not a CRM record id (an Moonshine id). */
/** @param {unknown} personId */
export function parseKey(personId) {
  const m = /^(candidate|resource):([^\s:]+)$/.exec(String(personId));
  const kind = m && KINDS.find(k => k === m[1]);
  return kind ? { kind, crmId: m[2] } : null;
}

/** "YYYY-MM-DD" when the text starts with a calendar date, else null. */
export const dayOf = (/** @type {unknown} */ text) =>
  typeof text === "string" && /^\d{4}-\d{2}-\d{2}/.test(text) && !Number.isNaN(Date.parse(text.slice(0, 10)))
    ? text.slice(0, 10)
    : null;

/** ISO UTC moment of a CRM time text, else null. */
export const momentOf = (/** @type {unknown} */ text) => {
  if (typeof text !== "string" || text.trim() === "") return null;
  const t = Date.parse(text);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};

/** The unit of a row: the name of its pole in `included`, else of its agency, else null (assumption). */
/** @param {Row | null | undefined} row @param {Row[]} included */
export function unitOf(row, included) {
  for (const rel of ["pole", "agency"]) {
    const ref = row?.relationships?.[rel]?.data;
    if (!ref || typeof ref !== "object") continue;
    const hit = included.find(i => i && String(i.id) === String(ref.id) && i.type === ref.type);
    const name = hit?.attributes?.name;
    if (typeof name === "string" && name.trim()) return name.trim();
  }
  return null;
}

const fullName = (/** @type {{ [name: string]: unknown } | null | undefined} */ a) =>
  `${typeof a?.firstName === "string" ? a.firstName.trim() : ""} ${typeof a?.lastName === "string" ? a.lastName.trim() : ""}`.trim();

/** @template {import("zod").ZodType} S @param {S} schema @param {unknown} value @param {string} kind @returns {import("zod").output<S>} */
const parseOut = (schema, value, kind) => {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  console.error(`[crm] a ${kind} row breaks the contract (${r.error.issues.map(i => i.path.join(".")).join(", ")})`);
  throw new CrmAdapterError("internal", UNREADABLE);
};

/** The latest interview action of a person, from a list of CRM actions, or null. */
/** @param {unknown} actions @param {import("./constants.mjs").Kind} kind */
export function latestInterview(actions, kind) {
  const types = INTERVIEW_ACTION_TYPES[kind];
  /** @type {{ id: string, at: string, text: string | null } | null} */
  let best = null;
  for (const a of Array.isArray(actions) ? actions : []) {
    const at = momentOf(a?.attributes?.startDate);
    if (!at || !types.includes(Number(a?.attributes?.typeOf))) continue;
    if (!best || Date.parse(at) > Date.parse(best.at) || (at === best.at && String(a.id) > String(best.id)))
      best = { id: String(a.id), at, text: typeof a.attributes.text === "string" ? a.attributes.text : null };
  }
  return best;
}

/**
 * A CRM resource or candidate row as a CrmPerson.
 * @param {any} row @param {'candidate'|'resource'} kind @param {any[]} included
 * @param {{ unit?: string|null, lastInterview?: string|null }} [over]
 */
export function toPerson(row, kind, included, over = {}) {
  if (!row || typeof row !== "object" || row.id === undefined || row.id === null || !row.attributes) {
    console.error(`[crm] a ${kind} row has no id or attributes`);
    throw new CrmAdapterError("internal", UNREADABLE);
  }
  const a = row.attributes;
  const prev = a.previousAction;
  const prevInterview =
    prev && INTERVIEW_ACTION_TYPES[kind].includes(Number(prev.typeOf)) ? dayOf(prev.startDate) : null;
  return parseOut(
    crmPersonSchema,
    {
      id: recordKey(kind, String(row.id)),
      name: fullName(a),
      unit: over.unit !== undefined ? over.unit : unitOf(row, included),
      benchEnd: kind === "resource" ? (dayOf(a.realAvailability) ?? dayOf(a.availability)) : null,
      lastInterview: over.lastInterview !== undefined ? over.lastInterview : prevInterview,
      sample: false
    },
    kind
  );
}

/** A CrmPerson plus its latest interview as a CrmAdapterRecord. */
/** @param {CrmPerson} person @param {{ at: string, text: string | null } | null} interview */
export function toRecord(person, interview) {
  return parseOut(
    crmAdapterRecordSchema,
    {
      ...person,
      lastInterview: interview ? interview.at.slice(0, 10) : person.lastInterview,
      interviewNotes: interview ? interview.text : null,
      recordedAt: interview ? interview.at : null
    },
    "record"
  );
}

/** Order of a list: soonest bench end first (nulls last), then latest interview first, then name, then id. */
export const byBenchEnd = (/** @type {CrmPerson} */ x, /** @type {CrmPerson} */ y) =>
  (x.benchEnd ?? "9999").localeCompare(y.benchEnd ?? "9999") ||
  x.name.localeCompare(y.name) ||
  x.id.localeCompare(y.id);
export const byLastInterview = (/** @type {CrmPerson} */ x, /** @type {CrmPerson} */ y) =>
  (y.lastInterview ?? "").localeCompare(x.lastInterview ?? "") ||
  x.name.localeCompare(y.name) ||
  x.id.localeCompare(y.id);
