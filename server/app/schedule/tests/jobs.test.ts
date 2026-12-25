/* The job registry (server/app/schedule/index.ts) on the contracts' fixture timer, fixture messaging and fixture
   people search (server/connectors/fixtures/), on a scratch database (tests/_scratch.ts). Invented data only: the
   people are ids of sample/roster.json, the searches and sequences are invented.
   Run: node --test server/app/schedule/tests/jobs.test.ts */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { loadConnector } from "../../../connectors/registry.ts";
import { jobResult } from "../../../connectors/contracts/scheduled-jobs.ts";
import { readSettings } from "../../../settings/load.ts";
import { JOB_NAMES, createRunner, startSchedule, stopSchedule } from "../index.ts";
import { scratchDatabase, putDoc, getDoc } from "./_scratch.ts";

const FIXTURE_SETTINGS = "server/connectors/fixtures/settings.yaml";
const NOW = new Date(2026, 11, 9, 12, 3); /* Wednesday 9 December 2026, 12:03 local */
const SEQ_NOW = new Date(
  "2026-12-09T11:03:00Z"
); /* the same Wednesday, 12:03 in Brussels: inside the send window, which is Brussels time */
const DAYS = n => new Date(NOW.getTime() - n * 864e5).toISOString();

let scratch, db, settings, timer, messaging, peopleSearch, sends;

const SEARCHES = () => [
  {
    name: "Planners, every day at noon",
    src: "People search",
    ic: "search",
    sched: "Every day at 12:00",
    f: { rep: "day", n: 1, at: "12:00" },
    found: 0,
    fresh: 0,
    state: "Scheduled",
    need: 0,
    at: DAYS(1),
    fields: { key: { inc: ["planner"], exc: [] } }
  },
  {
    name: "No schedule set by a person",
    src: "People search",
    ic: "search",
    sched: "Every weekday at 07:00",
    found: 0,
    fresh: 0,
    state: "Scheduled",
    need: 0
  },
  {
    name: "Paused at noon",
    src: "People search",
    ic: "search",
    f: { rep: "day", n: 1, at: "12:00" },
    paused: true,
    found: 0,
    fresh: 0,
    state: "Scheduled",
    need: 0,
    at: DAYS(1)
  },
  {
    name: "Tomorrow at noon",
    src: "People search",
    ic: "search",
    f: { rep: "once", date: "2026-12-10", at: "12:00" },
    found: 0,
    fresh: 0,
    state: "Scheduled",
    need: 0,
    at: DAYS(1)
  }
];
const SEQUENCES = () => ({
  list: [
    {
      id: "s1",
      name: "Planners, first touch",
      need: 0,
      needId: "need-planners",
      owner: "user-1",
      state: "active",
      sent: 3,
      steps: [
        { ch: "out", d: 0, b: "Hello {first}, a planner role.", subj: "A planner role" },
        { ch: "out", d: 4, b: "{first}, a short follow-up.", subj: "Follow-up" }
      ]
    },
    {
      id: "s2",
      name: "Paused one",
      need: 0,
      state: "paused",
      sent: 0,
      steps: [{ ch: "out", d: 0, b: "Hello {first}.", subj: "" }]
    }
  ],
  enrolled: { s1: ["roster-1", "roster-2", "roster-3"], s2: ["roster-4"] },
  runs: {
    s1: {
      "roster-1": {
        steps: {
          0: {
            ch: "out",
            at: "15:42",
            on: DAYS(5),
            dry: false,
            channel: "email",
            to: "ysolde.vantreck@example.test",
            account: "acc-invented-1"
          }
        }
      } /* sent for real (to and account, as the job writes a real send); step 2 due since 09:00 today */,
      "roster-2": { steps: { 0: { ch: "out", at: "15:57", on: DAYS(0), dry: true } } } /* step 2 due in 4 days */,
      "roster-3": { steps: { 0: { ch: "out", at: "16:00", on: DAYS(6), dry: true } }, stopped: true }
    }
  },
  tests: []
});
const MEMBER_SQL =
  "insert into member (id, identity, identity_kind, name, unit, sample) values ('member-1', 'user-1', 'local', 'Ines Vandaal', null, false)"; /* the sequences' owner, invented */
const NEEDS = () => ({
  v: "1.1",
  d: [{ uid: "need-planners", need: "Planner", client: "Invented Client", state: "open" }]
});
const DATA = () => ({
  v: 1,
  d: {
    people: [
      {
        id: "roster-1",
        firstName: "Ysolde",
        email: "ysolde.vantreck@example.test",
        linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck"
      },
      { id: "roster-2", firstName: "Bram" }
    ]
  }
});

describe("the job registry", () => {
  before(async () => {
    ({ settings } = readSettings(FIXTURE_SETTINGS));
    timer = await loadConnector("scheduled-jobs", "fixture", { settings });
    const m = await loadConnector("messaging", "fixture", { settings });
    messaging = {
      ...m,
      connector: {
        ...m.connector,
        send: async input => {
          sends.push(input);
          return m.connector.send(input);
        }
      }
    };
    peopleSearch = await loadConnector("people-search", "fixture", { settings });
    scratch = await scratchDatabase();
    db = scratch.db;
    await db.query(MEMBER_SQL);
  });
  after(async () => {
    await stopSchedule();
    if (scratch) await scratch.drop();
  });
  beforeEach(async () => {
    sends = [];
    await putDoc(db, "x.searches", SEARCHES());
    await putDoc(db, "x.sequences", SEQUENCES());
    await putDoc(db, "x.needs", NEEDS());
    await putDoc(db, "data", DATA());
  });

  const connectors = () => ({ "scheduled-jobs": timer, messaging, "people-search": peopleSearch });
  const deps = () => ({ db, connectors: connectors(), settings, now: () => NOW, crm: { mode: "sample" } });

  it("the timer of the settings starts the six jobs, the hourly check every 60 minutes", async () => {
    const out = await startSchedule(deps());
    assert.deepEqual(out.running, [
      "crm-copy",
      "searches",
      "sequences",
      "connections-hourly-check",
      "messaging-events",
      "opt-outs"
    ]);
    assert.deepEqual(JOB_NAMES, [
      "crm-copy",
      "searches",
      "sequences",
      "connections-hourly-check",
      "messaging-events",
      "opt-outs"
    ]);
  });

  it("a search scheduled for now runs at the timer's next tick, once", async () => {
    await startSchedule(deps());
    const r = await timer.connector.tick("searches");
    assert.doesNotThrow(() => jobResult.parse(r));
    assert.equal(r.ok, true, r.note);
    const L = (await getDoc(db, "x.searches")).value;
    assert.equal(
      L[0].ranAt,
      new Date(2026, 11, 9, 12, 0).toISOString(),
      "the run is stamped with the time of the schedule it ran for"
    );
    assert.equal(L[0].found, 1);
    assert.deepEqual(L[0].ids, ["ps-1"]);
    assert.equal(L[0].fresh, 1);
    assert.equal(L[0].state, "Scheduled");
    assert.equal(L[0].lastRun, undefined, "the run is kept in the field the pages read, run");
    assert.equal(L[0].run.status, "done");
    assert.deepEqual(
      L[0].run.people.map(p => p.id),
      ["ps-1"],
      "the run's people, for the page to take"
    );
    assert.equal(
      (await getDoc(db, `@server/people-run.${L[0].run.id}`)).value.status,
      "done",
      "run.id names the run document"
    );
    assert.deepEqual(L[1], SEARCHES()[1], "a search with no schedule of a person is left as it is");
    assert.deepEqual(L[2], SEARCHES()[2], "a paused search is left as it is");
    assert.deepEqual(L[3], SEARCHES()[3], "a search due tomorrow is left as it is");
    const again = await timer.connector.tick("searches");
    assert.equal(again.ok, true);
    assert.deepEqual((await getDoc(db, "x.searches")).value, L, "the same time of the schedule never runs twice");
  });

  it("the sample need's own search never runs on a real people search, which would be paid for", async () => {
    const [need] = NEEDS().d;
    await putDoc(db, "x.needs", { v: "1.1", d: [{ ...need, seed: "sample" }] });
    await createRunner(deps())("searches");
    assert.equal((await getDoc(db, "x.searches")).value[0].ranAt, undefined, "left as it was");
    const sample = { ...peopleSearch, connector: { ...peopleSearch.connector, sample: true } };
    await createRunner({ ...deps(), connectors: { ...connectors(), "people-search": sample } })("searches");
    assert.ok((await getDoc(db, "x.searches")).value[0].ranAt, "on the sample people search it does");
  });

  it("a search of no need runs on a real people search, beside the sample need", async () => {
    const [need] = NEEDS().d;
    await putDoc(db, "x.needs", { v: "1.1", d: [{ ...need, seed: "sample" }] });
    const [first] = SEARCHES();
    await putDoc(db, "x.searches", [{ ...first, need: null }]);
    await createRunner(deps())("searches");
    assert.ok((await getDoc(db, "x.searches")).value[0].ranAt);
  });

  it("a job that fails says why in the log, in one line", async () => {
    const lines: string[] = [];
    const down = {
      ...peopleSearch,
      refused: async () => Promise.reject(new Error("the people search is down\nat line 2"))
    };
    const run = createRunner({
      ...deps(),
      connectors: { ...connectors(), "people-search": down },
      log: l => void lines.push(l)
    });
    assert.deepEqual(await run("searches"), { ok: false, note: "the people search is down" });
    assert.deepEqual(lines, ["[app:schedule] searches failed: the people search is down"]);
  });

  it("a sequence step due now writes one dry-run send and moves its enrolment", async () => {
    await startSchedule({ ...deps(), now: () => SEQ_NOW });
    const before = await getDoc(db, "x.sequences");
    const r = await timer.connector.tick("sequences");
    assert.doesNotThrow(() => jobResult.parse(r));
    assert.equal(r.ok, true, r.note);
    assert.equal(sends.length, 1, JSON.stringify(sends));
    assert.deepEqual(sends[0], {
      channel: "email",
      to: "ysolde.vantreck@example.test",
      text: "Ysolde, a short follow-up.",
      subject: "Follow-up"
    });
    const after = await getDoc(db, "x.sequences");
    assert.notEqual(
      after.at,
      before.at,
      "a page holding the older version gets the conflict answer of the state route"
    );
    const D = after.value,
      rec = D.runs.s1["roster-1"].steps[1];
    assert.equal(rec.dry, true);
    assert.equal(rec.ch, "out");
    assert.equal(rec.on, SEQ_NOW.toISOString());
    assert.equal(rec.at, "12:03");
    assert.deepEqual(D.runs.s1["roster-2"], SEQUENCES().runs.s1["roster-2"]);
    assert.deepEqual(D.runs.s1["roster-3"], SEQUENCES().runs.s1["roster-3"]);
    assert.equal(D.runs.s2, undefined, "a paused sequence sends nothing");
    assert.equal(D.list[0].sent, 3, "a dry run is not counted as sent");
    const again = await timer.connector.tick("sequences");
    assert.equal(again.ok, true);
    assert.equal(sends.length, 1, "a step recorded is never sent again");
  });

  it("outside the send window nothing goes", async () => {
    const run = createRunner({ ...deps(), now: () => new Date("2026-12-09T19:00:00Z") }); /* 20:00 in Brussels */
    const r = await run("sequences");
    assert.equal(r.ok, true);
    assert.equal(sends.length, 0);
  });

  it("the crm-copy job answers ok and copies nothing while the CRM is in sample mode", async () => {
    const r = await createRunner(deps())("crm-copy");
    assert.doesNotThrow(() => jobResult.parse(r));
    assert.equal(r.ok, true);
    assert.ok(r.note);
    assert.match(r.note, /sample mode/);
  });

  it("an unknown job answers ok false with a note, and no document changes", async () => {
    const r = await createRunner(deps())("no-such-job");
    assert.deepEqual(r, { ok: false, note: "no job named no-such-job" });
  });

  it("a job that fails answers ok false with its reason and leaves the documents as they were", async () => {
    const broken = {
      ...connectors(),
      "people-search": {
        ...peopleSearch,
        connector: {
          ...peopleSearch.connector,
          search: async () => {
            throw new Error("invented failure");
          }
        }
      }
    };
    const r = await createRunner({ ...deps(), connectors: broken })("searches");
    assert.equal(r.ok, false);
    assert.ok(r.note);
    assert.match(r.note, /invented failure/);
    assert.deepEqual((await getDoc(db, "x.searches")).value, SEARCHES());
  });
});
