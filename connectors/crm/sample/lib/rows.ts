/* From a `crm_record` row (wire fields, as server/app/db returns them) to the contract's
   shapes. Every value leaves through its contract schema: a row the schema refuses is a store
   defect and throws `internal`, never a half-shaped answer. */

import { crmPersonSchema, crmAdapterRecordSchema } from "../../../../src/contracts/index.ts";
import { CrmAdapterError } from "./errors.ts";
import { productName } from "../../../../server/settings/load.ts";

/** The columns every read selects, in one place. */
export const COLUMNS = "id, kind, name, unit, bench_end, last_interview, interview_notes, recorded_at, sample";

const parseOut = <S extends import("zod").ZodType>(
  schema: S,
  value: Record<string, unknown>,
  what: string
): import("zod").output<S> => {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  console.error(`[crm-sample] ${what} ${value?.id ?? "?"} breaks the contract: ${r.error.message}`);
  throw new CrmAdapterError("internal", `CRM answered something ${productName()} cannot read.`);
};

export const toPerson = (row: Record<string, unknown>): import("../../../../src/contracts/types.ts").CrmPerson =>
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

export const toRecord = (row: Record<string, unknown>): import("../../../../src/contracts/types.ts").CrmAdapterRecord =>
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

/** A filled text input, or `invalid` naming the field. */
export function filled(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "")
    throw new CrmAdapterError("invalid", `${field} is required.`, { field });
  return value.trim();
}
