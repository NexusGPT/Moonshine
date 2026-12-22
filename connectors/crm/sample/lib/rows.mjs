/* From a `crm_record` row (wire fields, as server/app/db returns them) to the contract's
   shapes. Every value leaves through its contract schema: a row the schema refuses is a store
   defect and throws `internal`, never a half-shaped answer. */

import { crmPersonSchema, crmAdapterRecordSchema } from "../../../../src/contracts/index.mjs";
import { CrmAdapterError } from "./errors.mjs";
import { productName } from "../../../../server/settings/load.mjs";

/** The columns every read selects, in one place. */
export const COLUMNS = "id, kind, name, unit, bench_end, last_interview, interview_notes, recorded_at, sample";

/** @template {import('zod').ZodType} S @param {S} schema @param {Record<string, unknown>} value @param {string} what @returns {import('zod').output<S>} */
const parseOut = (schema, value, what) => {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  console.error(`[crm-sample] ${what} ${value?.id ?? "?"} breaks the contract: ${r.error.message}`);
  throw new CrmAdapterError("internal", `CRM answered something ${productName()} cannot read.`);
};

/** @param {Record<string, unknown>} row @returns {import('../../../../src/contracts/types.ts').CrmPerson} */
export const toPerson = row =>
  parseOut(
    crmPersonSchema,
    {
      id: row.id,
      name: row.name,
      unit: row.unit ?? null,
      benchEnd: row.benchEnd ?? null,
      lastInterview: row.lastInterview ?? null,
      sample: row.sample
    },
    "person"
  );

/** @param {Record<string, unknown>} row @returns {import('../../../../src/contracts/types.ts').CrmAdapterRecord} */
export const toRecord = row =>
  parseOut(
    crmAdapterRecordSchema,
    {
      id: row.id,
      name: row.name,
      unit: row.unit ?? null,
      benchEnd: row.benchEnd ?? null,
      lastInterview: row.lastInterview ?? null,
      sample: row.sample,
      interviewNotes: row.interviewNotes ?? null,
      recordedAt: row.recordedAt ?? null
    },
    "record"
  );

/**
 * A filled text input, or `invalid` naming the field.
 * @param {unknown} value @param {string} field @returns {string}
 */
export function filled(value, field) {
  if (typeof value !== "string" || value.trim() === "")
    throw new CrmAdapterError("invalid", `${field} is required.`, { field });
  return value.trim();
}
