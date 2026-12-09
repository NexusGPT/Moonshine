/* The harness that runs ../../crm-sample/tests/contract.test.mjs against the REAL adapter, with the fake
   CRM tool of ./fake-crm.mjs (invented values, no network, no database).
   Run: CRM_HARNESS="$PWD/server/app/adapters/crm/tests/harness-real.mjs" node --test server/app/adapters/crm-sample/tests/contract.test.mjs
   Units: the fixture's poles "Unit North" (id 31) and "Unit South" (id 32); North is given as a perimeter,
   South is found by its pole name, so both paths of listBench run. */

import { startFakeCrm } from "./fake-crm.mjs";
import { createCrmAdapter } from "../index.mjs";

const START = Date.parse("2026-12-03T10:00:00Z");
const NEEDS = new Set(["need-invented-1"]);

export async function openHarness() {
  let clock = START;
  let fake = startFakeCrm();
  // One adapter for the whole run; reset() swaps the fake CRM behind it.
  const adapter = createCrmAdapter({
    execute: (action, input) => fake.execute(action, input),
    now: () => new Date(clock),
    writes: true,
    units: { "Unit North": { perimeterPoles: 31 } },
    findNeed: async (id) => (NEEDS.has(id) ? { id } : null),
  });
  const build = () => {
    fake = startFakeCrm();
  };
  const h = {
    adapter,
    get fake() {
      return fake;
    },
    expectSample: false,
    capabilities: { createsPerson: false },
    advance: (ms) => {
      clock += ms;
    },
    async reset() {
      clock = START;
      build();
    },
    async close() {},
    known: {
      benchByUnit: { "Unit North": ["resource:101", "resource:102"], "Unit South": ["resource:103"] },
      pastIds: ["candidate:7", "candidate:8", "candidate:9"],
      pastSearch: { text: "MOELENKAMP sander", ids: ["candidate:8"] },
      crmPersonId: "candidate:8",
      newPerson: { id: "person-app-invented-1", name: "Quentoor Invented" },
      needId: "need-invented-1",
      unknownId: "candidate:99999",
    },
  };
  return h;
}
