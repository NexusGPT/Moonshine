/* What the campaign says of a person is what their run record shows: an accepted invitation, and why they ended.
   In memory, a stand-in service, invented data. Run: node --test server/app/schedule/tests/campaign-people.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMove } from "../sequence-campaigns.ts";
import type { PersonRun } from "../stored-docs.ts";
import { service } from "./_campaign-service.ts";
import { BOUND, campaignWorld, personOf, tick, YSOLDE } from "./_campaign-world.ts";

const STEPS = { steps: [{ ch: "inv", d: 0, b: "" }] };
const MOVE = { at: "2026-12-08T10:00:00.000Z", done: 1, state: "going", reason: null };
const after = (r: Partial<PersonRun>, move: object) => {
  applyMove(STEPS, r, "UTC", { ...MOVE, ...move });
  return r;
};

test("an invitation accepted in the campaign counts as accepted, from an event and from the service's list", async () => {
  assert.equal(after({}, { accepted: true }).accepted, true);
  assert.equal(after({ accepted: true }, { accepted: false }).accepted, true, "never taken back");
  assert.equal(after({}, { accepted: false }).accepted, undefined);
  const db = campaignWorld({}, { "@campaign": BOUND }),
    S = service();
  S.hold("cmp_1", "active", [["enr_0", String(YSOLDE.linkedin)]]);
  const listPeople = async (x: { campaignId: string }) => ({
    people: (await S.listPeople(x)).people.map(p => ({ ...p, accepted: true }))
  });
  await tick(db, { ...S, listPeople });
  assert.equal(personOf(db).accepted, true);
});
