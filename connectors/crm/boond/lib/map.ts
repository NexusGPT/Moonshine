/* From CRM JSON:API rows to the contract shapes (README.md, "Mapping"). Every value leaves through its
   contract schema: a row the schema refuses throws `internal`, never a half-shaped row. */

import type { Json } from "./call.ts";
import type { Row } from "./v3/map-common.ts";
import type { CrmPerson } from "../../../../src/contracts/types.ts";
import { crmPersonSchema, crmAdapterRecordSchema } from "../../../../src/contracts/index.ts";
import { CrmAdapterError } from "../../sample/lib/errors.ts";
import { INTERVIEW_ACTION_TYPES, KINDS } from "./constants.ts";
import { productName } from "../../../../server/settings/load.ts";

const UNREADABLE = `CRM answered something ${productName()} cannot read.`;

/** `candidate:<crm id>` or `resource:<crm id>`. */
export const recordKey = (kind: string, crmId: string) => `${kind}:${crmId}`;

/** @returns null: not a CRM record id (an Moonshine id). */
export function parseKey(personId: unknown): { kind: "candidate" | "resource"; crmId: string } | null {
  const m = /^(candidate|resource):([^\s:]+)$/.exec(String(personId));
  const kind = m && KINDS.find(k => k === m[1]);
  return kind ? { kind, crmId: m[2] } : null;
}

/** "YYYY-MM-DD" when the text starts with a calendar date, else null. */
export const dayOf = (text: unknown) =>
  typeof text === "string" && /^\d{4}-\d{2}-\d{2}/.test(text) && !Number.isNaN(Date.parse(text.slice(0, 10)))
    ? text.slice(0, 10)
    : null;

/** ISO UTC moment of a CRM time text, else null. */
export const momentOf = (text: unknown) => {
  if (typeof text !== "string" || text.trim() === "") return null;
  const t = Date.parse(text);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};

/** The unit of a row: the name of its pole in `included`, else of its agency, else null (assumption). */
export function unitOf(row: Row | null | undefined, included: Row[]) {
  for (const rel of ["pole", "agency"]) {
    const ref = row?.relationships?.[rel]?.data;
    if (!ref || typeof ref !== "object") continue;
    const hit = included.find(i => i && String(i.id) === String(ref.id) && i.type === ref.type);
    const name = hit?.attributes?.name;
    if (typeof name === "string" && name.trim()) return name.trim();
  }
  return null;
}

const fullName = (a: { [name: string]: unknown } | null | undefined) =>
  `${typeof a?.firstName === "string" ? a.firstName.trim() : ""} ${typeof a?.lastName === "string" ? a.lastName.trim() : ""}`.trim();

const parseOut = <S extends import("zod").ZodType>(
  schema: S,
  value: unknown,
  kind: string
): import("zod").output<S> => {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  console.error(`[crm] a ${kind} row breaks the contract (${r.error.issues.map(i => i.path.join(".")).join(", ")})`);
  throw new CrmAdapterError("internal", UNREADABLE);
};

/** The latest interview action of a person, from a list of CRM actions, or null. */
export function latestInterview(actions: unknown, kind: import("./constants.ts").Kind) {
  const types = INTERVIEW_ACTION_TYPES[kind];
  let best: { id: string; at: string; text: string | null } | null = null;
  for (const a of Array.isArray(actions) ? actions : []) {
    const at = momentOf(a?.attributes?.startDate);
    if (!at || !types.includes(Number(a?.attributes?.typeOf))) continue;
    if (!best || Date.parse(at) > Date.parse(best.at) || (at === best.at && String(a.id) > String(best.id)))
      best = { id: String(a.id), at, text: typeof a.attributes.text === "string" ? a.attributes.text : null };
  }
  return best;
}

/** A CRM resource or candidate row as a CrmPerson. */
export function toPerson(
  row: Json,
  kind: "candidate" | "resource",
  included: Json[],
  over: { unit?: string | null; lastInterview?: string | null } = {}
) {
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
export function toRecord(person: CrmPerson, interview: { at: string; text: string | null } | null) {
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
export const byBenchEnd = (x: CrmPerson, y: CrmPerson) =>
  (x.benchEnd ?? "9999").localeCompare(y.benchEnd ?? "9999") ||
  x.name.localeCompare(y.name) ||
  x.id.localeCompare(y.id);
export const byLastInterview = (x: CrmPerson, y: CrmPerson) =>
  (y.lastInterview ?? "").localeCompare(x.lastInterview ?? "") ||
  x.name.localeCompare(y.name) ||
  x.id.localeCompare(y.id);
