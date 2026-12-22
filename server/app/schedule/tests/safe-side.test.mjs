/* The searches and campaign jobs when what they read is gone or half there: paid results are kept, a campaign nobody can
   answer for stops, and another installation's is never touched. A scratch database, stand-in connectors, invented data.
   Run: node --test server/app/schedule/tests/safe-side.test.mjs */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { runSearches } from "../searches.mjs";
import { runCampaigns } from "../sequence-campaigns.mjs";
import { scratchDatabase, putDoc, getDoc } from "./_scratch.mjs";

const NOW = new Date(2026, 11, 9, 12, 3);
const PERSON = {
  id: "ps-1",
  name: "Invented Person",
  headline: null,
  location: null,
  url: null,
  positions: [],
  education: [],
  skills: [],
  languages: []
};
const never = async () => assert.fail("nothing else is asked of the service");

/* a messaging service holding one running campaign of a sequence; every status asked for is kept in `set` */
function service() {
  /** @type {string[]} */
  const set = [];
  let listed = 0;
  return {
    set,
    listed: () => listed,
    connector: {
      label: "Invented",
      connect: { test: never },
      send: never,
      channels: never,
      repliedSince: never,
      connectedWith: never,
      setDailyLimits: never,
      live: async () => ({ live: true }),
      findCampaigns: async () => {
        listed++;
        return { campaigns: [{ id: "cmp_1", status: "active", metadata: { sequence: "s-1", key: "k" } }] };
      },
      setCampaignStatus: async (/** @type {{ campaignId: string, status: string }} */ { campaignId, status }) => {
        set.push(status);
        return { id: campaignId, status };
      },
      ensureClient: never,
      ensureRole: never,
      startCampaign: never,
      addPeople: never,
      removePerson: never,
      readCampaign: never,
      listPeople: never
    }
  };
}

describe("the jobs on the safe side", () => {
  /** @type {Awaited<ReturnType<typeof scratchDatabase>>} */
  let scratch;
  before(async () => {
    scratch = await scratchDatabase();
  });
  after(() => scratch?.drop());

  it("a schedule taken away while its search ran: the results found are kept", async () => {
    const { db } = scratch,
      item = {
        name: "Planners",
        src: "People search",
        f: { rep: "day", n: 1, at: "12:00" },
        at: new Date(+NOW - 864e5).toISOString(),
        fields: { key: { inc: ["planner"] } }
      };
    await putDoc(db, "x.searches", [item]);
    const search = async () => {
      const { f: _f, ...unscheduled } = item;
      await putDoc(db, "x.searches", [unscheduled]);
      return { people: [PERSON], total: 1, next: null };
    };
    const out = await runSearches({
      db,
      peopleSearch: { label: "Invented", connect: { test: never }, search, getProfile: never },
      now: NOW,
      periodMinutes: 5
    });
    assert.equal(out.ok, true, out.note);
    assert.deepEqual((await getDoc(db, "x.searches"))?.value[0].ids, ["ps-1"]);
  });

  it("no sequences document while the service still runs our campaign: it is stopped", async () => {
    const S = service();
    await runCampaigns({ db: scratch.db, messaging: S.connector, now: NOW });
    assert.deepEqual(S.set, ["stopped"]);
  });

  it("an installation row with no id: the job stops before it lists or touches any campaign", async () => {
    const S = service();
    await putDoc(scratch.db, "@server/install", {});
    await assert.rejects(runCampaigns({ db: scratch.db, messaging: S.connector, now: NOW }), /no id/);
    assert.deepEqual([S.listed(), S.set], [0, []]);
  });
});
