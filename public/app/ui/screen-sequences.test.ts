/* The Sequences screen: what a person's line says from their run in x.sequences (why the next step waits, in the sequences job's own
   words, escaped, and who stopped them), and what a press on a step's own controls does to it. Invented data only.
   Run: node --test public/app/ui/screen-sequences.test.ts */
import type { PersonRun } from "../../../server/app/schedule/stored-docs.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { declarationsUnder, flat } from "../../../scripts/lib/source-text.ts";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import * as figures from "./sequence-figures.ts";
import { settingsSchema } from "../../../server/settings/schema.ts";
import { readStep } from "../../../server/ai/step.ts";
import * as draft from "./ai-draft.ts";
import { nothingConnected, partState } from "./not-connected.ts";
import { readAnew } from "./read-ahead.ts";
import { APPBOOT, start as startStore, startAddresses } from "./store.ts";
import { plural } from "./words.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
const BRUSSELS = { start: "09:00", end: "17:00", zone: "Europe/Brussels", place: "Brussels" };
type Fn<T = unknown> = (...args: unknown[]) => T;
type Seq = {
  line: Fn<{ st: string } | null>;
  done: Fn<{ st: string }>;
  firstStep: Fn<string>;
  guide: Fn<string>;
  hours: Fn<string>;
  pill: Fn<string>;
} & { [method: string]: Fn };
function sequences(
  live: boolean | null = null,
  campaigns: boolean = false,
  sending: typeof BRUSSELS = BRUSSELS,
  page: { Date: new () => Date; Intl: typeof Intl } = { Date, Intl }
) {
  const win: { [name: string]: unknown; O01SEQ?: Seq } = {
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
    ...figures,
    partState,
    addEventListener() {}
  };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-sequences.ts")),
    vm.createContext({ window: win, document: { addEventListener() {} }, ...page })
  );
  assert.ok(win.O01SEQ);
  return win.O01SEQ;
}
const K = { esc: s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") };
const st = run => sequences().line(K, run)?.st ?? null;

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
    "Waiting: could not check for a reply: &lt;b&gt;refused&lt;/b&gt;",
    "written as text"
  );
  assert.equal(st({ steps: { 0: { dry: true } } }), null, "nothing waits: the line of the step stays");
});

test("a person the job stopped on a reply shows they replied; one stopped on the screen shows it was you", () => {
  assert.equal(st({ steps: {}, stopped: "replied", held: "the person replied" }), "Stopped: they replied");
  assert.equal(st({ steps: {}, stopped: true }), "Stopped by you");
  assert.equal(
    st({ steps: {}, stopped: "do not contact <in the CRM>" }),
    "Stopped: do not contact &lt;in the CRM&gt;",
    "the job's own words, written as text"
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
  assert.equal(Q.done({ steps: { 0: { dry: true } } }, s, 1).st, "Step 1 done, dry run");
  assert.equal(Q.done({ steps: { 0: { dry: false } } }, s, 1).st, "Step 1 done");
  assert.equal(Q.done({ steps: { 0: { dry: false }, 1: { dry: false } } }, s, 2).st, "Every step done");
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
  const Kg = { ...K, ic: () => "" },
    draft = {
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
    C.guide(Kg, draft),
    /Changed to run as a campaign: step 3 \(email\) was left out: a campaign sends an invitation and messages only\./,
    "the draft's guide says what changed"
  );
});

test("with no sequence open (the New sequence sheet) nothing is locked: a click there never throws when each sequence runs as a campaign", () => {
  for (const C of [sequences(true, true), sequences(true, false)]) assert.equal(C.locked(undefined), false);
});

test("the guide says dry run only when the messaging connection sends dry runs", () => {
  const Kg = { ...K, ic: () => "" },
    s = people => ({
      fresh: true,
      ready: "Open to work",
      people,
      steps: [
        { ch: "inv", ok: true },
        { ch: "msg", ok: true }
      ]
    });
  assert.match(sequences(false).guide(Kg, s(0)), /Then it starts, in dry run/);
  assert.match(sequences(false).guide(Kg, s(1)), /1 people, dry run/);
  for (const live of [true, null]) {
    const g = [0, 1].map(n => sequences(live).guide(Kg, s(n))).join(" ");
    assert.doesNotMatch(g, /dry run/, `live ${live}`);
    assert.match(g, /Then it starts</);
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
  const k = { ...K, ic: n => `[${n}]`, pill: t => t };
  const runs = c => ({ s1: { "@campaign": c } });
  const off = C.pill(
    k,
    s,
    runs({ campaign: "cmp_1", status: "paused", held: "real sending is off: the campaign starts once it is on" })
  );
  assert.match(off, /Waiting<\/span>$/);
  assert.match(off, /data-tip="Waiting: real sending is off: the campaign starts once it is on"/);
  assert.match(
    C.pill(k, s, runs({ campaign: "cmp_1", status: "paused" })),
    /data-tip="Waiting: its campaign is paused"/
  );
  assert.match(
    C.pill(k, s, runs({ campaign: "cmp_1", status: "active", held: "a <b>held</b> why" })),
    /data-tip="Waiting: a &lt;b&gt;held&lt;\/b&gt; why"/,
    "written as text"
  );
  assert.match(C.pill(k, s, runs({ campaign: "cmp_1", status: "active" })), /Running/);
  assert.match(
    plain.pill(k, s, runs({ campaign: "cmp_1", status: "paused" })),
    /Running/,
    "the own setup has no campaign"
  );
  assert.equal(
    C.pill(k, { id: "s1", state: "paused" }, runs({ status: "paused", held: "x" })),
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
  const src = fs.readFileSync(path.join(HERE, "screen-sequences.ts"), "utf8"),
    ok = flat(declarationsUnder(src, "ids", 't.hasAttribute("data-sq-addok")')[0] ?? "");
  assert.ok(ok && ok.includes("added(Q.D.enrolled[s.id]"), "the sheet's Add keeps the people already in the sequence");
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
  const src = fs.readFileSync(path.join(HERE, "screen-sequences.ts"), "utf8");
  assert.ok(!/\$\{s\.replied\}/.test(src), "no list or panel draws the stored figure directly");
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
  assert.equal(sequences(true, true).line({ esc: x => x }, r)?.st, "Stopped: they replied");
});

/* ---- a press on the screen: an invented sequence, drawn with a stand-in for the page's kit, over the real start answer ---- */
type Part = { state: "ready" | "none" | "waiting"; sample?: boolean; label?: string };
type Doc = { list: { id: string; steps: { b: string; [field: string]: unknown }[]; [field: string]: unknown }[] } & {
  [part: string]: unknown;
};
/** The sample agency: every service answers, from samples. */
const SAMPLE: { [kind: string]: Part } = {
  "ai-steps": { state: "ready", sample: true },
  "messaging": { state: "ready", sample: true }
};
const NOTHING: { [kind: string]: Part } = { "ai-steps": { state: "none" }, "messaging": { state: "none" } };
/** What the step write-message answers for anybody while no AI is connected: a letter to an invented person. */
const LETTER = readStep("write-message").cases[0].expected.text;
const MINE = "Hello {first}, these are my own words.";

/** The start answer as the page keeps it, with these services in it. */
async function startAnswer(connectors: { [kind: string]: Part }, admin = true) {
  const { window } = new JSDOM("", { url: "http://localhost/" });
  const app = {
    connectors: Object.fromEntries(
      Object.entries(connectors).map(([k, c]) => [k, { name: "x", label: "Folio", ...c }])
    ),
    skipped: [],
    admin
  };
  const answer = {
    status: 200,
    docs: {},
    at: {},
    crm: { status: 200, body: {} },
    signin: { status: 200, body: {} },
    app
  };
  const put = {
    window,
    document: window.document,
    localStorage: window.localStorage,
    sessionStorage: window.sessionStorage,
    location: { search: "" },
    fetch: async () => Response.json(answer)
  };
  for (const [name, value] of Object.entries(put))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  await readAnew(startAddresses()[0]);
  startStore();
}

async function screen(
  connectors: { [kind: string]: Part },
  {
    st = "step",
    state = "draft",
    live = false,
    admin = true,
    ai = async (): Promise<unknown> => assert.fail("no AI is asked")
  } = {}
) {
  await startAnswer(connectors, admin);
  const { window } = new JSDOM(`<!doctype html><body data-cur="o01-sequences"><div id="view"></div></body>`);
  const { document } = window;
  const step = (ch: string, d: number, b: string) => ({ ch, d, b, ok: true });
  const doc: Doc = {
    list: [
      {
        id: "s1",
        name: "Planners",
        need: null,
        own: [0],
        state,
        people: 0,
        sent: 0,
        replied: 0,
        steps: [step("inv", 0, "Hello {first}."), step("msg", 3, MINE)]
      }
    ],
    enrolled: { s1: ["p-2"] },
    runs: {},
    tests: []
  };
  const at = { asked: 0, saves: 0, said: "" };
  const person = (id: string, name: string) => ({
    id,
    name,
    short: name,
    current: "Planner",
    positions: [{ title: "Planner", company: "Harbour" }]
  });
  const P = [person("p-1", "Noor Example"), person("p-2", "Olga Example")];
  const no = () => "";
  const K = {
    P,
    T: { members: [{ n: "Ines Example", me: true }] },
    esc: (s: unknown) => String(s ?? "").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`),
    ic: no,
    av: no,
    bav: no,
    bfaces: no,
    kbd: no,
    ring: no,
    city: no,
    pill: (t: string) => t,
    stage: () => "Kept",
    idx: (p: object) => P.findIndex(x => x === p),
    first: (p: { name: string }) => p.name.split(" ")[0],
    toast: (t: string) => {
      at.said = t;
    },
    go() {},
    redraw() {
      const view = document.querySelector("#view"),
        root = document.createElement("div");
      root.className = "scr";
      root.innerHTML = win.SCREENS?.["o01-sequences"].html(K, st) ?? "";
      view?.replaceChildren(root);
      win.SCREENS?.["o01-sequences"].mount(root, K);
    }
  };
  const win: { [name: string]: unknown; SCREENS?: { [id: string]: { html: Fn<string>; mount: Fn } } } = {
    APPSERVICE: {
      networkHead: "The network",
      network: "the network",
      networkName: "network",
      emailName: "e-mail",
      live
    },
    APPWORDS: { KEY: { replied: "Replied" }, stage: () => "Selected", stageOf: String },
    APPBRAND: { name: "Moonshine" },
    APPSENDING: BRUSSELS,
    AppStore: {
      get: (key: string, make: unknown) =>
        key === "x.sequences" ? doc : typeof make === "function" ? make() : structuredClone(make),
      save: (key: string) => {
        if (key === "x.sequences") at.saves++;
      },
      ai: () => {
        at.asked++;
        return ai();
      }
    },
    O01: () => ({
      needs: [],
      real: true,
      openNeeds: () => [],
      needClosed: () => null,
      count: (l: object[]) => l.length
    }),
    O01CLOCK: { todayIn: () => "10:10" },
    O01LOGO: no,
    ...figures,
    nothingConnected,
    partState,
    plural,
    ...draft,
    addEventListener() {}
  };
  const {
    CustomEvent,
    Element,
    HTMLElement,
    HTMLInputElement,
    HTMLTextAreaElement,
    HTMLSelectElement,
    HTMLButtonElement,
    Event
  } = window;
  const ELEMENTS = {
    Element,
    HTMLElement,
    HTMLInputElement,
    HTMLTextAreaElement,
    HTMLSelectElement,
    HTMLButtonElement,
    Event
  };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-sequences.ts")),
    vm.createContext({ window: win, document, console, getSelection: () => window.getSelection(), ...ELEMENTS })
  );
  K.redraw();
  const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
  return {
    doc,
    at,
    all,
    document,
    CustomEvent,
    redraw: K.redraw,
    /** the line of a part, as it is read; null when it is not drawn */
    line: (kind: string) => document.querySelector(`#nc-line-${kind}`)?.textContent ?? null,
    text: () => document.querySelector("#view")?.textContent ?? "",
    press: async (sel: string) => {
      const b = document.querySelector<HTMLElement>(sel);
      assert.ok(b, `${sel} is there`);
      b.click();
      await new Promise(r => setTimeout(r, 0));
    },
    type: (sel: string, text: string) => {
      const box = document.querySelector<HTMLElement>(sel);
      assert.ok(box, `${sel} is there`);
      box.textContent = text;
      box.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };
}
const AI = "[data-sq-ai]";

test('"Write with AI" on the sample agency leaves the step as it was: the sample letter is not written into it, nor saved', async () => {
  const h = await screen(SAMPLE, { ai: async () => ({ text: LETTER, subject: "A role", sample: true }) }),
    was = JSON.stringify(h.doc);
  await h.press(AI);
  assert.equal(h.doc.list[0].steps[1].b, MINE, "a letter to an invented person is in the step");
  assert.equal(JSON.stringify(h.doc), was, "its text, its subject, its check and its AI mark");
  assert.equal(h.at.saves, 0, "x.sequences is not saved");
  assert.equal(h.line("ai-steps"), "No AI connected");
  assert.doesNotMatch(h.text(), /sample/i);
});

test('"Write with AI" with own data and no AI: the same line, and nothing is asked; a refusal of the server reads the same', async () => {
  const none = await screen(NOTHING);
  await none.press(AI);
  assert.deepEqual([none.at.asked, none.at.saves, none.line("ai-steps")], [0, 0, "No AI connected"]);
  assert.equal(none.doc.list[0].steps[1].b, MINE);

  const gone = await screen(
    { ...NOTHING, "ai-steps": { state: "ready" } },
    { ai: () => Promise.reject(new Error("No AI is connected")) }
  );
  await gone.press(AI);
  assert.deepEqual([gone.at.asked, gone.at.saves, gone.line("ai-steps")], [1, 0, "No AI connected"]);
  assert.doesNotMatch(gone.text(), /AI not reached/);
  assert.equal(gone.doc.list[0].steps[1].b, MINE);

  const waiting = await screen({ ...NOTHING, "ai-steps": { state: "waiting" } });
  await waiting.press(AI);
  assert.equal(waiting.line("ai-steps"), "Folio is waiting for its key");
  const member = await screen(NOTHING, { admin: false });
  await member.press(AI);
  assert.equal(member.line("ai-steps"), "No AI connected. An administrator connects it.");
});

test("the line is there only after the press; it leaves when the person types, or once an AI is connected", async () => {
  const h = await screen(NOTHING);
  assert.equal(h.line("ai-steps"), null);
  await h.press(AI);
  h.type("[data-sq-tx]", "Hello {first}, one more word.");
  assert.equal(h.line("ai-steps"), null);
  assert.equal(h.doc.list[0].steps[1].b, "Hello {first}, one more word.");

  const c = await screen(SAMPLE, { ai: async () => ({ text: LETTER, sample: true }) });
  await c.press(AI);
  assert.ok(APPBOOT?.app?.connectors);
  APPBOOT.app.connectors["ai-steps"] = { name: "folio", label: "Folio", state: "ready" };
  c.document.dispatchEvent(new c.CustomEvent("app:connected", { detail: "ai-steps" }));
  c.redraw();
  assert.equal(c.line("ai-steps"), null);
  assert.equal(c.doc.list[0].steps[1].b, MINE);
});

test("a real answer is written into the step and saved; an AI that does not answer says so, and shows no sample", async () => {
  const real = { ...NOTHING, "ai-steps": { state: "ready" } } satisfies { [kind: string]: Part };
  const h = await screen(real, { ai: async () => ({ text: "Hello Olga, a real letter.", sample: false }) });
  await h.press(AI);
  const [, x] = h.doc.list[0].steps;
  assert.deepEqual([x.b, x.ok, x.ai, h.at.saves], ["Hello {first}, a real letter.", false, true, 1]);
  assert.equal(h.line("ai-steps"), null);

  const silent = await screen(real, { ai: () => Promise.reject(new Error("the AI step could not be reached")) });
  await silent.press(AI);
  assert.match(silent.text(), /AI not reached\. Try again\./);
  assert.deepEqual([silent.doc.list[0].steps[1].b, silent.at.saves, silent.line("ai-steps")], [MINE, 0, null]);
});

/* the acts that would send or start, each as the person reaches it: the view it is in, the presses before it, its button */
const ACTS: { act: string; st: string; state: string; on: string[]; button: string }[] = [
  { act: "Start again", st: "open", state: "paused", on: [], button: "[data-sq-pause]" },
  { act: "the add that starts a draft", st: "open", state: "draft", on: ["[data-sq-addp]"], button: "[data-sq-addok]" },
  { act: "the add to a paused one", st: "open", state: "paused", on: ["[data-sq-addp]"], button: "[data-sq-addok]" },
  { act: "a test to myself", st: "preview", state: "draft", on: [], button: "[data-sq-test]" }
];
const OWN_AI = { "ai-steps": { state: "ready" } } satisfies { [kind: string]: Part };

test("with own data and no messaging, each act that starts or sends is disabled beside the line, and a press writes nothing", async () => {
  for (const { act, st, state, on, button } of ACTS) {
    const h = await screen({ ...OWN_AI, "messaging": { state: "none" } }, { st, state });
    for (const sel of on) await h.press(sel);
    const [b] = h.all(button),
      was = JSON.stringify(h.doc);
    const drawn = [b.hasAttribute("disabled"), b.getAttribute("aria-describedby")];
    await h.press(button);
    assert.equal(JSON.stringify(h.doc), was, act);
    assert.deepEqual(drawn, [true, "nc-line-messaging"], act);
    assert.equal(h.line("messaging"), "No messaging connected", act);
    assert.equal(h.all("#nc-line-messaging").length, 1, `${act}: said once on the page`);
    b.removeAttribute("disabled"); /* a button drawn before the messaging was taken away */
    await h.press(button);
    assert.equal(JSON.stringify(h.doc), was, act);
    assert.deepEqual([h.at.saves, h.at.said], [0, ""], act);
  }
});

test("people ticked while no messaging is connected stay ticked, and start the sequence once it is", async () => {
  const h = await screen({ ...OWN_AI, "messaging": { state: "none" } }, { st: "open", live: true });
  await h.press("[data-sq-addp]");
  const ticks = () => h.all("[data-sq-addt]").map(x => x.hasAttribute("checked"));
  await h.press('[data-sq-addt="0"]');
  assert.equal(h.all("[data-sq-addok]")[0].hasAttribute("disabled"), true, "a tick does not open the start");
  assert.ok(APPBOOT?.app?.connectors);
  APPBOOT.app.connectors.messaging = { name: "folio", label: "Folio", state: "ready" };
  h.redraw();
  assert.deepEqual([ticks(), h.line("messaging")], [[false, true], null]);
  await h.press("[data-sq-addok]");
  assert.deepEqual([h.doc.list[0].state, h.at.saves], ["active", 1]);
  assert.match(h.at.said, /Queued: the next run sends step 1/);
});

test("with own data and no messaging, no view of a sequence speaks of a dry run or plans a send", async () => {
  for (const st of ["panel", "open", "people", "preview", "step"])
    for (const state of ["draft", "active", "paused"]) {
      const h = await screen({ ...OWN_AI, "messaging": { state: "none" } }, { st, state });
      assert.doesNotMatch(h.text(), /dry run|Queued/i, `${st}, ${state}`);
      if (st === "people") {
        await h.press("[data-sq-pp]");
        assert.doesNotMatch(h.text(), /dry run|Today from|Tomorrow from/, `a person's panel, ${state}`);
      }
      if (st === "open") {
        await h.press('[data-sq-tab="results"]');
        assert.doesNotMatch(h.text(), /dry run/i, `results, ${state}`);
      }
    }
  const panel = await screen({ ...OWN_AI, "messaging": { state: "none" } }, { st: "panel", state: "active" });
  assert.equal(panel.line("messaging"), "No messaging connected", "in the place of the next sends");
});

test("pausing needs no messaging; a service with no key is named; a member reads who connects it", async () => {
  const run = await screen({ ...OWN_AI, "messaging": { state: "none" } }, { st: "open", state: "active" });
  await run.press("[data-sq-pause]");
  assert.deepEqual([run.doc.list[0].state, run.at.saves], ["paused", 1]);
  const waiting = await screen({ ...OWN_AI, "messaging": { state: "waiting" } }, { st: "open", state: "paused" });
  assert.equal(waiting.line("messaging"), "Folio is waiting for its key");
  const none = { ...OWN_AI, "messaging": { state: "none" } } satisfies { [kind: string]: Part };
  const member = await screen(none, { st: "open", state: "paused", admin: false });
  assert.equal(member.line("messaging"), "No messaging connected. An administrator connects it.");
});

test("the sample agency keeps its rehearsal: the start, the test and their words", async () => {
  const add = await screen(SAMPLE, { st: "open" });
  await add.press("[data-sq-addp]");
  assert.match(add.text(), /in dry run\. Nothing is sent\./);
  await add.press("[data-sq-addok]");
  assert.deepEqual([add.doc.list[0].state, add.at.saves, add.line("messaging")], ["active", 1, null]);
  assert.match(add.at.said, /in dry run/);

  const test = await screen(SAMPLE, { st: "preview" });
  await test.press("[data-sq-test]");
  assert.equal(Array.isArray(test.doc.tests) && test.doc.tests.length, 1);
  assert.match(test.at.said, /^Not sent: dry run\./);

  const again = await screen(SAMPLE, { st: "open", state: "paused" });
  await again.press("[data-sq-pause]");
  assert.deepEqual([again.doc.list[0].state, again.at.said], ["active", "Running again, in dry run"]);
});
