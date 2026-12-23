/* listBench({ unit }): the consultants of one unit that CRM holds in state Bench.
   One call: searchResources { resourceStates: 1, page: 1, maxResults: 50 } plus, when the factory's `units`
   names the unit (case and spaces ignored), its CRM perimeter (e.g. { perimeterPoles: 3 }). Without a
   perimeter the rows are kept when their pole (else agency) name equals the unit. Each row's unit is the
   unit asked. Soonest bench end first. A blank unit is `invalid` (field unit), with no call. */

import { filled } from "../../sample/lib/rows.ts";
import { callCrm } from "./call.ts";
import { toPerson, unitOf, byBenchEnd } from "./map.ts";
import { MAX_ROWS, RESOURCE_STATE_BENCH } from "./constants.ts";

const norm = (s: string) => String(s).trim().toLowerCase();

export async function listBench(
  deps: { execute: import("./call.ts").Execute; units?: Record<string, Record<string, number>> },
  args: { unit: string }
) {
  const unit = filled(args?.unit, "unit");
  const named = Object.entries(deps.units ?? {}).find(([name]) => norm(name) === norm(unit));
  const perimeter = named ? named[1] : {};
  const { data, included } = await callCrm(deps, "searchResources", {
    resourceStates: RESOURCE_STATE_BENCH,
    maxResults: MAX_ROWS,
    ...perimeter
  });
  const rows = Array.isArray(data) ? data : [];
  const kept = named
    ? rows
    : rows.filter(r => {
        const u = unitOf(r, included);
        return u !== null && norm(u) === norm(unit);
      });
  const label = named ? named[0] : null;
  return kept
    .map(r => toPerson(r, "resource", included, { unit: label ?? unitOf(r, included), lastInterview: null }))
    .sort(byBenchEnd);
}
