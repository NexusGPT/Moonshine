/* What the campaign says of a person is what their run record shows: an accepted invitation, and why they ended.
   In memory, a stand-in service, invented data. Run: node --test server/app/schedule/tests/campaign-people.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { keepSequences } from "../../routes/v3/state.ts";
import { applyMove } from "../sequence-campaigns.ts";
import type { PersonRun } from "../stored-docs.ts";
import { service } from "./_campaign-service.ts";
import { BOUND, campaignWorld, campOf, personOf, tick, YSOLDE } from "./_campaign-world.ts";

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

test("a person who said no stays so, whatever the campaign says after or said before", () => {
  const no = { state: "ended", reason: "said no" };
  assert.equal(after({ stopped: "said no" }, { state: "replied" }).stopped, "said no");
  assert.equal(after({ stopped: "replied" }, no).stopped, "said no");
  assert.equal(after({}, no).stopped, "said no");
  assert.equal(after({ stopped: "taken out" }, { state: "replied" }).stopped, "replied");
  assert.equal(after({ stopped: "replied" }, { state: "ended", reason: "taken out" }).stopped, "replied");
});

test("a sequence a teammate starts again sends nothing from the account of the member who started it, until that member starts it", async () => {
  const db = campaignWorld({ state: "paused" }, { "@campaign": BOUND }),
    S = service();
  S.hold("cmp_1", "paused");
  const start = async (writer: string) => {
    const stored = db.doc("x.sequences"),
      page = structuredClone(stored);
    stored.d.list[0].state = "paused";
    page.d.list[0].state = "active";
    keepSequences(page, stored, writer);
    Object.assign(stored.d.list[0], page.d.list[0]);
    S.asked.length = 0;
    await tick(db, S);
    return S.campaigns.get("cmp_1");
  };
  const theirs = await start("user-2");
  assert.equal(theirs?.status, "paused");
  assert.equal(theirs?.people.length, 0);
  assert.ok(!S.asked.some(([fn]) => ["startCampaign", "addPeople"].includes(fn)));
  assert.ok(campOf(db).held);
  const again = await start("user-1");
  assert.deepEqual([again?.status, again?.people.length, campOf(db).held], ["active", 1, undefined]);
});
