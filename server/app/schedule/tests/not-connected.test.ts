/* The scheduled jobs while their service is not connected: with the agency's own data and a sample service in the settings they
   change nothing and say why, because a send refused in the middle of the job would stand as failed on the person's record. The
   sample agency keeps its rehearsal. The connectors are loaded as the server loads them, on documents held in memory. Invented
   data only.
   Run: node --test server/app/schedule/tests/not-connected.test.ts */

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConnector } from "../../../connectors/registry.ts";
import { loadSettings } from "../../../settings/load.ts";
import type { Database } from "../../db/database.ts";
import { MARK } from "../../usecases/setup/start.ts";
import { createRunner } from "../index.ts";
import { memoryDb } from "./_memory-db.ts";

const NOON = new Date("2026-12-09T11:03:00Z"); /* a Wednesday, 12:03 in Brussels: inside the hours sequences send in */
const NOTHING_SENT = { ok: true, note: "messaging is not connected: nothing sent" };
const SEQUENCES = {
  v: 1,
  d: {
    list: [
      {
        id: "s1",
        name: "Planners",
        need: null,
        owner: "user-1",
        state: "active",
        sent: 0,
        steps: [
          { ch: "out", d: 0, b: "Hello {first}, a planner role.", subj: "A planner role" },
          { ch: "out", d: 4, b: "{first}, a follow-up." }
        ]
      }
    ],
    enrolled: { s1: ["roster-1"] },
    runs: { s1: {} },
    tests: []
  }
};
const SEARCHES = {
  v: 1,
  d: [
    {
      name: "Planners, every day at noon",
      src: "People search",
      sched: "Every day at 12:00",
      f: { rep: "day", n: 1, at: "12:00" },
      found: 0,
      fresh: 0,
      state: "Scheduled",
      need: null,
      at: "2026-12-07T11:03:00.000Z",
      fields: { key: { inc: ["planner"], exc: [] } }
    }
  ]
};
const PERSON = {
  id: "roster-1",
  firstName: "Ysolde",
  email: "ysolde.vantreck@example.test",
  linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck",
  positions: [{ company: "Brivane", title: "Planner" }]
};

/** An installation with one step and one search due, and its jobs on the sample services; byHand: connectors with no refused(). */
async function installation({ sampleAgency = false, byHand = false } = {}) {
  const memory = memoryDb({
      "@members": { "user-1": { id: "member-1", name: "Ines Vandaal", accounts: [] } },
      "x.sequences": SEQUENCES,
      "x.searches": SEARCHES,
      data: { v: 1, d: { people: [PERSON] } },
      ...(sampleAgency ? { [MARK]: { at: "2026-12-08" } } : {})
    }),
    asked: string[] = [];
  const db: Database = {
    configured: true,
    close: async () => {},
    transaction: memory.transaction,
    query: async (sql, params) => {
      if (/to_regclass/.test(sql)) return JSON.parse('{"rows":[{"t":"app_state"}]}');
      asked.push(sql);
      return memory.query(sql, params);
    }
  };
  const settings = loadSettings(),
    load = (kind: string, name: string) => loadConnector(kind, name, byHand ? {} : { settings, db, env: {} });
  const connectors = {
    messaging: await load("messaging", "dry-run"),
    "people-search": await load("people-search", "sample")
  };
  asked.length = 0;
  const run = createRunner({ db, connectors, settings, now: () => NOON, crm: { mode: "sample" }, log: () => {} });
  return { doc: memory.doc, run, asked };
}

test("own data and no messaging: the due step waits, unwritten, and nobody moves on", async () => {
  const { doc, run } = await installation();
  const out = await run("sequences");
  assert.deepEqual(doc("x.sequences"), SEQUENCES);
  assert.deepEqual(out, NOTHING_SENT);
});

test("the sample agency: the same step is recorded as a dry run", async () => {
  const { doc, run } = await installation({ sampleAgency: true });
  assert.equal((await run("sequences")).ok, true);
  assert.equal(doc("x.sequences").d.runs.s1["roster-1"].steps?.[0]?.dry, true);
});

test("own data and no people search: a scheduled search does not run", async () => {
  const { doc, run } = await installation();
  const out = await run("searches");
  assert.deepEqual(doc("x.searches"), SEARCHES);
  assert.deepEqual(out, { ok: true, note: "no people search is connected: nothing searched" });
});

for (const job of ["messaging-events", "opt-outs"])
  test(`own data and no messaging: ${job} asks nothing of the service and reads no person`, async () => {
    const { run, asked } = await installation();
    assert.deepEqual(await run(job), NOTHING_SENT);
    assert.deepEqual(
      asked.filter(sql => !/^select value from app_state/.test(sql)),
      []
    );
  });

test("connectors handed over without that question run as before", async () => {
  const { doc, run } = await installation({ byHand: true });
  assert.equal((await run("sequences")).ok, true);
  assert.equal(doc("x.sequences").d.runs.s1["roster-1"].steps?.[0]?.dry, true);
});
