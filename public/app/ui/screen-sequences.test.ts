/* What a person's line says on the Sequences screen from their run in x.sequences: why the next step waits (held, the sequences job's
   own words, escaped) and who stopped them. Invented data only.
   Run: node --test public/app/ui/screen-sequences.test.ts */
import type { PersonRun } from "../../../server/app/schedule/stored-docs.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import { campaignRules } from "./sequences/campaign.ts";
import { readySequences } from "./sequences/ready.ts";
import * as said from "./sequences/said.ts";
import { sampleList, sampleSequences } from "./sequences/sample.ts";
import { sendingTimes } from "./sequences/times.ts";
import { FRESH } from "./sequences/types.ts";
import { settingsSchema } from "../../../server/settings/schema.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
const BRUSSELS = { start: "09:00", end: "17:00", zone: "Europe/Brussels", place: "Brussels" };
type Fn<T = unknown> = (...args: unknown[]) => T;
type Seq = {
  runLine: Fn<{ st: string } | null>;
  doneLine: Fn<{ st: string }>;
  stateOf: Fn<{ st: string; why?: string }>;
  firstStep: Fn<string>;
  guide: Fn<{ at: number; start: string; check: string; add: string }>;
  fitNote: Fn<string>;
  hours: Fn<string>;
} & { [method: string]: Fn };
function sequences(
  live: boolean | null = null,
  campaigns: boolean = false,
  sending: typeof BRUSSELS = BRUSSELS,
  page: { Date: new () => Date; Intl: typeof Intl } = { Date, Intl },
  more: object = {}
) {
  const win: { [name: string]: unknown; SEQ?: Seq; O01SEQ?: { all(): { id: string }[] } } = {
    APPSERVICE: {
      networkHead: "The network",
      network: "the network",
      networkCap: "The network",
      networkName: "network",
      email: "e-mail",
      emailHead: "E-mail",
      emailCap: "E-mail",
      emailName: "e-mail",
      live,
      campaigns
    },
    APPWORDS: { KEY: { replied: "Replied", contacted: "Contacted" } },
    APPBRAND: { name: "Moonshine" },
    APPSENDING: sending,
    campaignRules,
    readySequences,
    ...said,
    sampleList,
    sampleSequences,
    sendingTimes,
    FRESH,
    addEventListener() {},
    ...more
  };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-sequences.ts")),
    vm.createContext({ window: win, document: { addEventListener() {} }, ...page })
  );
  assert.ok(win.SEQ && win.O01SEQ);
  return Object.assign(win.SEQ, { others: win.O01SEQ });
}
const st = run => sequences().runLine(run)?.st ?? null;

test("a person whose next step waits shows why, in the job's words", () => {
  assert.equal(st({ steps: {}, held: "no value for {sector}" }), "Waiting: no value for {sector}");
  assert.equal(
    st({ steps: { 0: { dry: false } }, held: "waiting for the invitation to be accepted" }),
    "Waiting for the invitation to be accepted"
  );
  assert.equal(
    st({ steps: {}, held: "the owner's own LinkedIn account is not connected" }),
    "Waiting: the owner's own LinkedIn account is not connected"
  );
  assert.equal(
    st({ steps: {}, held: "could not check for a reply: <b>refused</b>" }),
    "Waiting: could not check for a reply: <b>refused</b>",
    "the words as they are: React writes them as text"
  );
  assert.equal(st({ steps: { 0: { dry: true } } }), null, "nothing waits: the line of the step stays");
});

test("a person the job stopped on a reply shows they replied; one stopped on the screen shows it was you", () => {
  assert.equal(st({ steps: {}, stopped: "replied", held: "the person replied" }), "Stopped: they replied");
  assert.equal(st({ steps: {}, stopped: true }), "Stopped by you");
  assert.equal(
    st({ steps: {}, stopped: "do not contact <in the CRM>" }),
    "Stopped: do not contact <in the CRM>",
    "the job's own words, which React writes as text"
  );
});

test("once people are added, step 1 is said to go in dry run only when the messaging connection sends dry runs", () => {
  assert.match(sequences(false).firstStep(), /in dry run\. Nothing is sent\./);
  for (const live of [true, null]) {
    const line = sequences(live).firstStep();
    assert.match(line, /^Queued: the next run sends step 1/, `live ${live}`);
    assert.doesNotMatch(line, /dry run/);
  }
});

test("a person's steps done say dry run only when every one of them was a dry run", () => {
  const s = {
      steps: [
        { ch: "out", d: 0 },
        { ch: "out", d: 4 }
      ]
    },
    Q = sequences(true);
  assert.equal(Q.doneLine({ steps: { 0: { dry: true } } }, s, 1).st, "Step 1 done, dry run");
  assert.equal(Q.doneLine({ steps: { 0: { dry: false } } }, s, 1).st, "Step 1 done");
  assert.equal(Q.doneLine({ steps: { 0: { dry: false }, 1: { dry: false } } }, s, 2).st, "Every step done");
});

test("the line of a person whose e-mail was skipped says so, and the one after a later step leaves it out", () => {
  const s = { steps: [{ ch: "out" }, { ch: "msg" }, { ch: "msg" }] },
    skipped = { ch: "out", dry: false, skipped: "opted out of e-mail in the CRM" },
    Q = sequences(false);
  assert.equal(Q.doneLine({ steps: { 0: skipped } }, s, 1).st, "Skipped: opted out of e-mail in the CRM");
  assert.equal(Q.doneLine({ steps: { 0: skipped, 1: { dry: true } } }, s, 2).st, "Step 2 done, dry run");
  assert.equal(Q.doneLine({ steps: { 0: skipped, 1: { dry: false } } }, s, 2).st, "Step 2 done");
});

test("Results says of each step what its record says: a dry run only for a dry run", () => {
  const on = "2026-12-01T11:03:00.000Z",
    records = [
      { on, dry: false },
      { on, dry: true },
      { on, dry: false, already: "connected" },
      { on, failed: "the account is off" },
      { on, dry: false, skipped: "opted out of e-mail in the CRM" },
      { on, by: "timer" }
    ];
  assert.deepEqual(
    records.map(r => said.recordSaid(r).st),
    [
      "Sent",
      "Not sent: dry run",
      "Not needed: already connected",
      "Failed: the account is off",
      "Skipped: opted out of e-mail in the CRM",
      "Sending, not confirmed yet"
    ]
  );
  assert.equal(said.recordsLine(records), "1 sent, 1 dry run, 1 failed, 1 skipped, 2 other");
  assert.equal(
    said.recordsLine([
      { on, dry: true },
      { on, dry: true }
    ]),
    "0 sent, 2 dry runs"
  );
});

test("when the messaging connection runs each sequence as a campaign: an invitation first and messages only, no note, and a started sequence keeps its steps", () => {
  const C = sequences(true, true),
    plain = sequences(true, false),
    js = v => JSON.parse(JSON.stringify(v)); /* the page's arrays are of its own context */
  assert.deepEqual(
    js([C.kinds(0), C.kinds(1)]),
    [["inv"], ["msg"]],
    "step 1 is an invitation: a message reaches only people already connected"
  );
  assert.deepEqual(js(plain.kinds(1)), ["inv", "msg", "inm", "out"], "the own setup keeps every kind");
  assert.deepEqual(
    [
      C.locked({ state: "draft" }),
      C.locked({ state: "active" }),
      C.locked({ state: "paused" }),
      plain.locked({ state: "active" })
    ],
    [false, true, true, false]
  );
  const ready = [
    { ch: "inv", d: 0, b: "A note." },
    { ch: "msg", d: 3, b: "Hello {first}.", cond: "Once the invitation is accepted" },
    { ch: "out", d: 4, b: "An e-mail." },
    { ch: "inm", d: 5, b: "Paid." },
    { ch: "msg", d: 7, b: "Again." }
  ];
  assert.deepEqual(
    js(C.fit(ready)).map(x => [x.ch, x.b]),
    [
      ["inv", ""],
      ["msg", "Hello {first}."],
      ["msg", "Again."]
    ]
  );
  assert.deepEqual(
    js(C.fit([{ ch: "out", d: 0, b: "Mail." }])).map(x => x.ch),
    ["inv", "msg"],
    "never an empty sequence, nor one without a message"
  );
  assert.equal(plain.fit(ready), ready, "the own setup keeps the steps as they are");
});

test("a ready sequence turned into a campaign says each step it left out, moved or changed, and why: never message-only, never silently", () => {
  const C = sequences(true, true),
    js = v => JSON.parse(JSON.stringify(v)),
    fit = steps => {
      const notes = [];
      return [js(C.fit(steps, notes)).map(x => x.ch), js(notes)];
    };
  assert.deepEqual(
    fit([
      { ch: "out", d: 0, b: "Mail." },
      { ch: "inv", d: 2, b: "" },
      { ch: "msg", d: 3, b: "Hello {first}." }
    ]),
    [
      ["inv", "msg"],
      [
        "step 2 (invitation) was moved first: a campaign starts with an invitation: a message reaches only people already connected",
        "step 1 (email) was left out: a campaign sends an invitation and messages only"
      ]
    ]
  );
  assert.deepEqual(
    fit([
      { ch: "msg", d: 0, b: "Hello." },
      { ch: "msg", d: 3, b: "Again." }
    ]),
    [["inv", "msg", "msg"], ["an invitation was put first: a message reaches only people already connected"]],
    "a message-first template gets an invitation first"
  );
  assert.deepEqual(
    fit([
      { ch: "inv", d: 0, b: "A note." },
      { ch: "msg", d: 3, b: "Hi." },
      { ch: "inv", d: 5, b: "" }
    ])[1],
    [
      "the invitation's note was taken out: a campaign's invitation has none",
      "step 3 (invitation) was left out: an invitation goes only first"
    ]
  );
  assert.deepEqual(
    fit([
      { ch: "inv", d: 0, b: "" },
      { ch: "msg", d: 3, b: "Hi." }
    ]),
    [["inv", "msg"], []],
    "nothing to change: nothing said"
  );
  const draft = {
    fresh: true,
    ready: "Specific mission",
    people: 0,
    steps: [
      { ch: "inv", ok: false },
      { ch: "msg", ok: false }
    ],
    fitted: ["step 3 (email) was left out: a campaign sends an invitation and messages only"]
  };
  assert.match(
    C.fitNote(draft),
    /Changed to run as a campaign: step 3 \(email\) was left out: a campaign sends an invitation and messages only\./,
    "the draft's guide says what changed"
  );
});

test("with no sequence open (the New sequence sheet) nothing is locked: a click there never throws when each sequence runs as a campaign", () => {
  for (const C of [sequences(true, true), sequences(true, false)]) assert.equal(C.locked(undefined), false);
});

test("the guide says dry run only when the messaging connection sends dry runs", () => {
  const s = people => ({
    fresh: true,
    ready: "Open to work",
    people,
    steps: [
      { ch: "inv", ok: true },
      { ch: "msg", ok: true }
    ]
  });
  assert.match(sequences(false).guide(s(0)).add, /Then it starts, in dry run/);
  assert.match(sequences(false).guide(s(1)).add, /1 people, dry run/);
  for (const live of [true, null]) {
    const g = [0, 1].map(n => sequences(live).guide(s(n)).add).join(" | ");
    assert.doesNotMatch(g, /dry run/, `live ${live}`);
    assert.match(g, /Then it starts( \||$)/);
  }
});

test("the sending hours say Weekdays only while the rule Weekdays only is on", () => {
  const Q = sequences(true);
  assert.equal(Q.hours({}), "Weekdays, 09:00 to 17:00, Brussels time", "the rule's own default is on");
  assert.equal(Q.hours({ rules: [true, true, true, false] }), "Weekdays, 09:00 to 17:00, Brussels time");
  assert.equal(Q.hours({ rules: [true, false, true, false] }), "Every day, 09:00 to 17:00, Brussels time");
  const ny = sequences(true, false, { start: "08:30", end: "18:00", zone: "America/New_York", place: "New York" });
  assert.equal(ny.hours({}), "Weekdays, 08:30 to 18:00, New York time", "the settings' own hours and zone");
});

test("a running sequence whose campaign does not send says Waiting with the campaign's own why, never Running; the own setup and a campaign that sends say Running", () => {
  const C = sequences(true, true),
    plain = sequences(true, false),
    s = { id: "s1", state: "active" };
  const runs = c => ({ s1: { "@campaign": c } }),
    said = (Q, c) => {
      const { st, why = "" } = Q.stateOf(s, runs(c));
      return [st, why];
    };
  assert.deepEqual(
    said(C, { campaign: "cmp_1", status: "paused", held: "real sending is off: the campaign starts once it is on" }),
    ["Waiting", "Waiting: real sending is off: the campaign starts once it is on"]
  );
  assert.deepEqual(said(C, { campaign: "cmp_1", status: "paused" }), ["Waiting", "Waiting: its campaign is paused"]);
  assert.deepEqual(
    said(C, { campaign: "cmp_1", status: "active", held: "a <b>held</b> why" }),
    ["Waiting", "Waiting: a <b>held</b> why"],
    "the words as they are: React writes them as text"
  );
  assert.deepEqual(said(C, { campaign: "cmp_1", status: "active" }), ["Running", ""]);
  assert.deepEqual(
    said(plain, { campaign: "cmp_1", status: "paused" }),
    ["Running", ""],
    "the own setup has no campaign"
  );
  assert.equal(
    C.stateOf({ id: "s1", state: "paused" }, runs({ status: "paused", held: "x" })).st,
    "Paused",
    "a sequence paused on the page says Paused"
  );
});

test("Add people only adds: those ticked join the people already in the sequence; leaving someone unticked never takes them out", () => {
  const Q = sequences(true, true),
    js = v => JSON.parse(JSON.stringify(v));
  assert.equal(typeof Q.added, "function", "the sheet's add, as the screen runs it");
  assert.deepEqual(
    js(Q.added(["p-1", "p-2", "p-3"], ["p-2"])),
    ["p-1", "p-2", "p-3"],
    "a teammate who ticks one person removes nobody"
  );
  assert.deepEqual(js(Q.added(["p-1"], ["p-4", "p-1"])), ["p-1", "p-4"]);
  assert.deepEqual(js(Q.added(undefined, ["p-1"])), ["p-1"], "a sequence's first add");
  const src = fs.readFileSync(path.join(HERE, "screen-sequences.ts"), "utf8");
  assert.match(
    src,
    /const ids = added\(\s*Q\.D\.enrolled\[s\.id\]/,
    "the window's Start keeps the people already in the sequence"
  );
});

test("the Replied count of a sequence that runs for real is the people its runs stopped as replied, not the sample's figure", () => {
  const Q = sequences(true, true);
  assert.equal(typeof Q.replied, "function");
  const runs = {
    s1: {
      "p-1": { steps: {}, stopped: "replied" },
      "p-2": { steps: {}, stopped: true },
      "p-3": { steps: { 0: { dry: false } } },
      "@campaign": { campaign: "cmp_1" }
    }
  };
  assert.equal(Q.replied({ id: "s1", real: true, replied: 0 }, runs), 1);
  assert.equal(Q.replied({ id: "s9", real: false, replied: 4 }, runs), 4, "a sample sequence keeps its sample figure");
  for (const file of ["list.tsx", "one.tsx", "people.tsx"])
    assert.doesNotMatch(
      fs.readFileSync(path.join(HERE, "sequences", file), "utf8"),
      /\bs\.replied\b/,
      "no list or panel draws the stored figure directly"
    );
});

test("words.ts hands the screen the hours of the boot answer; with no answer, the settings' own defaults", () => {
  const sendingOf = (app: object) => {
    const win = { APPBOOT: { app }, APPSENDING: BRUSSELS };
    vm.runInContext(scriptOf(path.join(HERE, "words.ts")), vm.createContext({ window: win }));
    return { ...win.APPSENDING };
  };
  const ny = { start: "08:30", end: "18:00", zone: "America/New_York", place: "New York" };
  assert.deepEqual(sendingOf({ sending: ny }), ny);
  const h = settingsSchema.shape.sending_hours.parse(undefined);
  assert.deepEqual(sendingOf({}), { start: h.start, end: h.end, zone: h.time_zone, place: "Brussels" });
});

test("\"step 1 goes today/tomorrow from HH:MM\" reads the clock of the sending hours' zone, whatever the browser's clock", () => {
  const FIXED = Date.parse("2026-12-21T15:30:00Z"); /* 16:30 in Brussels: step 1 can still go today, from 16:40 */
  class Fake extends Date {
    constructor(a = FIXED) {
      super(a);
    }
    static now() {
      return FIXED;
    }
  }
  const at = (sending: typeof BRUSSELS) => sequences(true, false, sending, { Date: Fake, Intl }).firstStep();
  assert.match(at(BRUSSELS), /today from 16:40\.$/);
  assert.match(at({ ...BRUSSELS, zone: "America/New_York" }), /today from 10:40\.$/);
  assert.match(
    at({ ...BRUSSELS, zone: "Asia/Tokyo" }),
    /today from 09:00\.$/,
    "00:30 there: the window opens later today"
  );
});

test("on a Friday after the sending hours step 1 goes on Monday; every day of the week when the rule Weekdays only is off", () => {
  const FIXED = Date.parse("2026-12-25T18:00:00Z"); /* Friday 19:00 in Brussels */
  class Fake extends Date {
    constructor(a = FIXED) {
      super(a);
    }
  }
  const say = sequences(true, false, BRUSSELS, { Date: Fake, Intl }).firstStep;
  assert.match(say({ rules: [true, true, true, false] }), /step 1, 28 Dec from 09:00\.$/);
  assert.match(say({ rules: [true, false, true, false] }), /step 1, tomorrow from 09:00\.$/);
});

test("a person who replies in a campaign ends as replied, and the sequence's Replied count goes up", async () => {
  const { applyMove } = await import("../../../server/app/schedule/sequence-campaigns.ts");
  const s = { id: "s1", real: true, steps: [{ ch: "inv" }, { ch: "msg" }] },
    r: PersonRun = { steps: {} };
  applyMove(s, r, "Europe/Brussels", { at: "2026-12-21T11:00:00.000Z", done: 2, state: "replied", reason: null });
  assert.equal(r.stopped, "replied", "replied, not taken out");
  assert.equal(sequences(true, true).replied(s, { s1: { "olga-invented": r } }), 1);
  assert.equal(sequences(true, true).runLine(r)?.st, "Stopped: they replied");
});

test("a hidden sample sequence takes no place in the list the other screens read: the first is one that shows", () => {
  const seq = (id: string) => ({ id, name: id, need: 0, state: "draft", steps: [], people: 0 }),
    doc = { list: [seq("hidden"), seq("own")], enrolled: {}, runs: {}, tests: [] },
    hideSequences = (list: object[]) => {
      /* the view of data.ts: a hole where a sequence is hidden, passed over when the list is spread */
      const view = [...list];
      delete view[0];
      return Object.assign(view, {
        *[Symbol.iterator]() {
          yield* list.slice(1);
        }
      });
    },
    Q = sequences(true, false, BRUSSELS, undefined, {
      APP: { P: [] },
      O01: () => ({}),
      O01X: { hideSequences },
      AppStore: { get: () => doc, save() {} }
    }),
    all = Q.others.all();
  assert.equal(all.length, 1);
  assert.equal(all[0]?.id, "own");
});
