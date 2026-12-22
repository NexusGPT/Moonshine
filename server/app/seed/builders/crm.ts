/* Sample CRM records: the 4 bench consultants and 3 past candidates of the cast C6
   (journeys/fixtures/app/crm-sample.json), held here as well because the hosted image ships no
   journeys/ folder. seed.test.mjs fails when the two drift apart. CRM rows are sample: true only. */

import { row } from "../rows.ts";

export const CRM_BENCH = [
  {
    id: "crm-b01",
    name: "Thibault Verhaegen",
    unit: "Projects unit",
    benchEnd: "2026-12-20",
    lastInterview: "2026-09-14"
  },
  {
    id: "crm-b02",
    name: "Camille Delobelle",
    unit: "Projects unit",
    benchEnd: "2027-01-15",
    lastInterview: "2026-10-02"
  },
  { id: "crm-b03", name: "Roel Pauwaert", unit: "Finance unit", benchEnd: "2026-12-31", lastInterview: "2026-08-21" },
  {
    id: "crm-b04",
    name: "Yasmine Hendrickx-Allal",
    unit: "Life Sciences",
    benchEnd: "2027-02-01",
    lastInterview: "2026-11-05"
  }
];
export const CRM_PAST = [
  { id: "crm-c01", name: "Olivier Stassart", unit: "Projects unit", benchEnd: null, lastInterview: "2025-11-18" },
  { id: "crm-c02", name: "Mathéo D’Hondtsche", unit: "Projects unit", benchEnd: null, lastInterview: "2026-03-09" },
  { id: "crm-c03", name: "Fenna Kuppens", unit: "Finance unit", benchEnd: null, lastInterview: "2026-06-30" }
];

export const crmRow = (
  r: {
    id: string;
    name: string;
    unit: string | null;
    benchEnd: string | null;
    lastInterview: string | null;
    interviewNotes?: string | null;
    recordedAt?: string | null;
  },
  kind: string
) =>
  row("crm-record", {
    id: r.id,
    kind,
    name: r.name,
    unit: r.unit,
    benchEnd: r.benchEnd,
    lastInterview: r.lastInterview,
    interviewNotes: r.interviewNotes ?? null,
    recordedAt: r.recordedAt ?? null,
    sample: true
  });

export function crmSample() {
  return [...CRM_BENCH.map(r => crmRow(r, "consultant")), ...CRM_PAST.map(r => crmRow(r, "past candidate"))];
}
