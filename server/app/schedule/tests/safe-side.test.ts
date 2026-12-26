/* The searches and campaign jobs when what they read is gone or half there: paid results are kept, a campaign nobody can
   answer for stops, and another installation's is never touched. A scratch database, stand-in connectors, invented data.
   Run: node --test server/app/schedule/tests/safe-side.test.ts */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { runSearches } from "../searches.ts";
import { runCampaigns } from "../sequence-campaigns.ts";
import { scratchDatabase, putDoc, getDoc } from "./_scratch.ts";

const NOW = new Date("2026-12-09T11:03Z");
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
  const set: string[] = [];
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
      setCampaignStatus: async ({ campaignId, status }: { campaignId: string; status: string }) => {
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
  let scratch: Awaited<ReturnType<typeof scratchDatabase>>;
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

  it("each search is saved before the next one is asked: a stop of the server between them loses and pays nothing again", async () => {
    const { db } = scratch,
      item = (name: string) => ({
        name,
        src: "People search",
        f: { rep: "day", n: 1, at: "12:00" },
        at: new Date(+NOW - 864e5).toISOString(),
        fields: { key: { inc: [name] } }
      });
    await putDoc(db, "x.searches", [item("one"), item("two")]);
    const saved: (string[] | undefined)[] = [];
    const search = async () => {
      saved.push((await getDoc(db, "x.searches"))?.value[0].ids);
      return { people: [PERSON], total: 1, next: null };
    };
    const out = await runSearches({
      db,
      peopleSearch: { label: "Invented", connect: { test: never }, search, getProfile: never },
      now: NOW,
      periodMinutes: 5
    });
    assert.equal(out.note, "2 searches run");
    assert.deepEqual(saved, [undefined, ["ps-1"]]);
  });

  it("a search archived, or of a need closed, paused, filled, gone or past its closing day, asks and pays nothing", async () => {
    const { db } = scratch,
      item = (name: string, more: object) => ({
        name,
        src: "People search",
        f: { rep: "day", n: 1, at: "12:00", until: "close" },
        at: new Date(+NOW - 864e5).toISOString(),
        fields: { key: { inc: [name] } },
        ...more
      });
    await putDoc(db, "x.needs", [
      { state: "running", closes: "9 December" },
      { state: "closed" },
      { state: "paused" },
      { state: "filled" },
      { state: "running", closes: "8 December" }
    ]);
    await putDoc(db, "x.searches", [
      item("runs", { need: 0 }),
      item("archived", { need: 0, archived: true }),
      ...[1, 2, 3, 4, 9].map(need => item(`need ${need}`, { need }))
    ]);
    const asked: (string | undefined)[] = [];
    const out = await runSearches({
      db,
      peopleSearch: {
        label: "Invented",
        connect: { test: never },
        search: async q => {
          asked.push(q.keywords);
          return { people: [], total: 0, next: null };
        },
        getProfile: never
      },
      now: NOW,
      periodMinutes: 5
    });
    assert.equal(out.note, "1 search run");
    assert.deepEqual(asked, ["runs"]);
  });

  it("a scheduled run asks what Run now asks, and leaves out the people that run already bought", async () => {
    const { db } = scratch;
    await putDoc(db, "@server/people-run.first", { ids: ["ps-0"] });
    await putDoc(db, "x.searches", [
      {
        name: "Own run",
        src: "LinkedIn and CRM",
        f: { rep: "day", n: 1, at: "12:00" },
        at: new Date(+NOW - 864e5).toISOString(),
        run: { id: "first" },
        fields: { titles: { inc: ["Planner"] } },
        ask: { titles: ["Planner"], locations: ["Belgium"], yearsMin: 5 }
      }
    ]);
    const asked: unknown[] = [];
    const out = await runSearches({
      db,
      peopleSearch: {
        label: "Invented",
        connect: { test: never },
        search: never,
        searchCriteria: async ({ criteria, exclude }) => {
          asked.push([criteria.titles, criteria.locations, criteria.yearsMin, exclude]);
          return { people: [PERSON], total: 1, next: null };
        },
        getProfile: never
      },
      now: NOW,
      periodMinutes: 5
    });
    assert.equal(out.note, "1 search run");
    assert.deepEqual(asked, [[["Planner"], ["Belgium"], 5, ["ps-0"]]]);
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
