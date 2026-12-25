/* What People and Clients say where their rows would be (public/app/ui/list-empty.ts): each reason a list is empty for, then a
   copy started and followed over a list, with the real store. Then what a search says where its count and its run would be
   (public/app/ui/search-asked.ts). Invented data only.
   Run: node --test public/app/ui/list-empty.test.ts */
import assert from "node:assert/strict";
import { mock, test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { saidHtml } from "../../../scripts/lib/said-html.ts";
import type { CopyState } from "../../../src/contracts/setup.ts";
import { type EmptyGiven, emptyList, listCopy } from "./list-empty.ts";
import type { PartState } from "./not-connected.ts";
import { readAnew, SETUP_URL } from "./read-ahead.ts";
import { askedOf, blocked, missing, sourceWords, unread } from "./search-asked.ts";
import { APPBOOT, start as startStore, startAddresses } from "./store.ts";
import { when } from "./when.ts";
import { APPSERVICE, start as startWords } from "./words.ts";

const ready = { state: "ready", label: "Folio", admin: true } satisfies PartState;
const copyIs = (state: CopyState["state"], people = 0): CopyState => ({ state, people, at: null });
const GIVEN: EmptyGiven = { crm: ready, skipped: false, copy: null, mine: false, filtered: false, rows: 0 };
const LISTS = ["people", "clients"] as const;

const does = { start() {}, again() {} };
/** Where it is said, the words, and what the button says. */
function said(list: "people" | "clients", given: Partial<EmptyGiven>) {
  const e = emptyList(list, { ...GIVEN, ...given }, does);
  return e && [e.where, e.said.words, ...(e.said.act ? [e.said.act.says] : [])];
}

test("while it is not known what is connected, the list keeps its loading look", () => {
  for (const list of LISTS)
    for (const rows of [0, 3]) assert.deepEqual(said(list, { crm: null, copy: copyIs("none"), rows }), null);
  assert.deepEqual(said("people", { copy: null }), null, "a CRM whose copy was not asked about yet");
});

test("no CRM: the block with Connect; a CRM that waits for its key is named; for a member, who connects it", () => {
  const none = { ...ready, state: "none" } satisfies PartState,
    waiting = { ...ready, state: "waiting" } satisfies PartState;
  for (const list of LISTS) {
    assert.deepEqual(said(list, { crm: none }), ["body", "No CRM connected", "Connect"]);
    assert.deepEqual(said(list, { crm: waiting }), ["body", "Folio is waiting for its key", "Connect"]);
    assert.deepEqual(said(list, { crm: { ...none, admin: false } }), [
      "body",
      "No CRM connected. An administrator connects it."
    ]);
  }
});

test("one row is enough for the block to leave, whether a CRM is connected or not", () => {
  const none = { ...ready, state: "none" } satisfies PartState;
  for (const crm of [none, ready])
    for (const copy of [copyIs("none"), copyIs("whole", 1)])
      assert.deepEqual(said("people", { crm, copy, rows: 1 }), null);
});

test("connected and never copied: Nothing copied yet, with Copy now", () => {
  for (const list of LISTS)
    assert.deepEqual(said(list, { copy: copyIs("none") }), ["body", "Nothing copied yet", "Copy now"]);
});

test("a running copy shows its figure in an empty list; above the rows of another only when this page started it", () => {
  assert.deepEqual(said("people", { copy: copyIs("copying", 1240) }), ["body", "Copying 1,240 people", "Copy now"]);
  assert.equal(said("people", { copy: copyIs("copying", 1240), rows: 4 }), null);
  assert.deepEqual(said("people", { copy: copyIs("copying", 1240), mine: true, rows: 4 }), [
    "above",
    "Copying 1,240 people",
    "Copy now"
  ]);
});

test("a copy that did not end well stands above the rows it brought, and in the place of the rows it did not", () => {
  const cases: [EmptyGiven["copy"], string, string][] = [
    [copyIs("partial", 9), "Copied in part", "Copy now"],
    [copyIs("stopped", 9), "The copy stopped.", "Copy now"],
    [copyIs("waiting", 9), "Trying again.", "Copy now"],
    [copyIs("refused", 9), "Key refused", "Reconnect"],
    ["unread", "The app did not answer.", "Try again"]
  ];
  for (const list of LISTS)
    for (const [copy, words, act] of cases) {
      assert.deepEqual(said(list, { copy, rows: 9 }), ["above", words, act]);
      assert.deepEqual(said(list, { copy }), ["body", words, act]);
    }
  const member = { ...ready, admin: false };
  assert.deepEqual(said("people", { crm: member, copy: copyIs("refused") }), ["body", "Key refused"]);
  assert.deepEqual(said("people", { crm: member, copy: copyIs("stopped") }), ["body", "The copy stopped.", "Copy now"]);
});

test("a whole copy that brought nobody, and an agency without a CRM: no one here yet, never a missing CRM", () => {
  const none = { ...ready, state: "none" } satisfies PartState;
  for (const [given, act] of [
    [{ copy: copyIs("whole") }, "New search"],
    [{ crm: none, skipped: true }, "Import a file"]
  ] as const) {
    assert.deepEqual(said("people", given), ["body", "No one here yet", act]);
    assert.deepEqual(said("clients", given), ["body", "No client yet", "New need"]);
  }
});

test("a search or a filter that leaves nobody keeps the list's own words", () => {
  const none = { ...ready, state: "none" } satisfies PartState;
  for (const given of [{ crm: none }, { copy: copyIs("none") }, { copy: copyIs("partial", 9) }])
    assert.deepEqual(said("people", { ...given, filtered: true }), null);
  assert.equal(said("people", { copy: copyIs("partial", 9), filtered: true, rows: 2 })?.[0], "above");
});

/* ---- a copy over a list ---- */
const tick = () => new Promise(r => setImmediate(r));
type Server = { state: string; crm: string; at: string | null; whole?: string; setup: object; rows: number };
/** A list as a screen draws it: the line above, then its rows or what stands in their place. */
async function opened(t: TestContext, first: Partial<Server> = {}) {
  const dom = new JSDOM(`<!doctype html><body><div id="view"></div></body>`, { url: "http://localhost/" });
  const { document } = dom.window;
  const server: Server = { state: "none", crm: "ready", at: null, setup: { admin: false }, rows: 0, ...first };
  const START = (() => {
    Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true, writable: true });
    return startAddresses()[0];
  })();
  const asked: string[] = [];
  const answers: { [address: string]: () => object } = {
    [START]: () => ({
      status: 200,
      docs: {},
      at: {},
      crm: { status: 200, body: {} },
      signin: { status: 200, body: {} },
      app: { connectors: { crm: { name: "folio", label: "Folio", state: server.crm } }, skipped: [], admin: true }
    }),
    [SETUP_URL]: () => server.setup,
    "/api/v3/crm-sync": () => ({
      available: true,
      copy: { state: server.state, people: 5, at: server.at, whole: server.whole },
      run: { kind: "manual" }
    }),
    "/api/v3/crm-sync/start": () => ({ started: true })
  };
  const put = {
    window: dom.window,
    document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    sessionStorage: dom.window.sessionStorage,
    localStorage: dom.window.localStorage,
    fetch: async (url: string, init?: { method?: string }) => {
      asked.push(`${init?.method ?? "GET"} ${url}`);
      return answers[url] ? Response.json(answers[url]()) : new Response("", { status: 404 });
    }
  };
  for (const [name, value] of Object.entries(put))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  await readAnew(START);
  await readAnew(SETUP_URL);
  startStore();
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => mock.timers.reset());
  const view = document.querySelector("#view");
  assert.ok(view);
  let ended = 0,
    rows = server.rows;
  const list = listCopy("people", {
    live: () => true,
    here: () => true,
    redraw: draw,
    ended() {
      ended++;
      rows = server.rows;
    },
    status: () => null
  });
  function draw() {
    if (!view) return;
    const place = rows ? null : list.body(false),
      above = rows ? list.above() : null,
      reading = place === "reading",
      said = reading ? null : place;
    view.innerHTML = `<div class="above">${saidHtml(above)}</div><div data-t-card tabindex="-1">${rows ? `${rows} rows` : reading ? "reading" : saidHtml(said)}</div><small>${list.head(rows).words}</small>`;
    const act = said?.act;
    if (act?.press && !act.busy) view.querySelector("[data-said-act]")?.addEventListener("click", act.press);
    list.follow();
  }
  asked.length = 0;
  draw();
  const pass = async (ms = 0) => {
    mock.timers.tick(ms);
    for (let i = 0; i < 6; i++) await tick();
  };
  return {
    document,
    server,
    asked,
    pass,
    open: () => {
      list.open();
      draw();
    },
    ended: () => ended,
    body: () => document.querySelector("[data-t-card]")?.textContent,
    above: () => document.querySelector(".above")?.textContent,
    head: () => document.querySelector("small")?.textContent,
    /** what a page with no list says: a person's, a client's, a panel */
    alone: () => list.head(),
    running: () => list.running(),
    button: () => document.querySelector<HTMLButtonElement>("[data-t-card] button")
  };
}

test("Copy now from an empty list: its figure, then the rows, read again once, and the focus never lost", async t => {
  const h = await opened(t);
  assert.equal(h.body(), "reading", "nothing wrong is said while the copy was not asked about");
  await h.pass();
  assert.equal(h.body(), "Nothing copied yetCopy now");
  h.button()?.focus();
  h.server.state = "copying";
  h.button()?.click();
  await h.pass();
  assert.deepEqual([h.body(), h.head(), h.ended()], ["Copying 5 peopleCopy now", "", 0]);
  Object.assign(h.server, { state: "whole", at: "2026-12-24T10:00:00Z", rows: 5 });
  await h.pass(1000);
  assert.deepEqual([h.body(), h.head(), h.ended()], ["5 rows", `CRM copied ${when("2026-12-24T10:00:00Z")}`, 1]);
  assert.equal(h.document.activeElement?.hasAttribute("data-t-card"), true);
  assert.equal(h.asked.filter(a => a.startsWith("POST")).length, 1);
});

test("a copy that ended in part while the list was left: the rows are read again, with the line above them", async t => {
  const h = await opened(t, { state: "whole", at: "2026-12-24T10:00:00Z", rows: 2 });
  await h.pass();
  assert.deepEqual([h.body(), h.above(), h.ended()], ["2 rows", "", 0]);
  Object.assign(h.server, { state: "partial", at: "2026-12-24T11:00:00Z", rows: 4 });
  h.open();
  await h.pass();
  assert.deepEqual(
    [h.body(), h.above(), h.ended()],
    ["4 rows", `Copied in part ${when("2026-12-24T11:00:00Z")}Copy now`, 1]
  );
  await h.pass(60_000);
  assert.equal(h.asked.length, 2, "an ended copy is not asked about again");
});

test("a copy started elsewhere is no news over the rows: the last whole one is said, until Copy now is pressed here", async t => {
  const whole = "2026-12-24T10:00:00Z";
  const h = await opened(t, { state: "copying", whole, rows: 2 });
  await h.pass();
  const copied = `CRM copied ${when(whole)}`;
  assert.deepEqual([h.above(), h.head(), h.running()], ["", copied, null]);
  assert.deepEqual([h.alone().words, h.alone().busy], [copied, false]);
  h.alone().copy?.();
  assert.deepEqual([h.running()?.words, h.running()?.percent], ["Copying 5 people", null]);
  assert.deepEqual([h.head(), h.alone().words, h.alone().busy], [copied, "Copying 5 people", true]);
  assert.equal(h.asked.filter(a => a.startsWith("POST")).length, 0, "the copy that runs is the one that was asked for");
  Object.assign(h.server, { state: "whole", at: whole });
  await h.pass(1000);
  h.server.state = "copying";
  h.open();
  await h.pass();
  assert.equal(h.running(), null, "the next copy is not this page's");
});

test("a page with no list says every state of the copy, and offers Copy now where that helps", async t => {
  const at = "2026-12-24T11:00:00Z",
    whole = "2026-12-24T10:00:00Z",
    last = `Last full copy ${when(whole)}.`;
  const h = await opened(t, { rows: 2 });
  for (const [state, words, act] of [
    ["none", "Nothing copied yet", true],
    ["whole", `CRM copied ${when(at)}`, true],
    ["partial", `Copied in part ${when(at)}. ${last}`, true],
    ["stopped", `The copy stopped. ${last}`, true],
    ["waiting", `Trying again. ${last}`, true],
    ["refused", `Key refused. ${last}`, false]
  ] as const) {
    Object.assign(h.server, { state, at, whole: state === "none" ? undefined : whole });
    h.open();
    await h.pass();
    assert.deepEqual([h.alone().words, !!h.alone().copy], [words, act], state);
    assert.equal(h.head(), state === "none" || state === "whole" ? words : "", `${state}: the line above says it`);
  }
});

test("with no CRM, or a service that waits, the copy is not asked about; the head says where it stands", async t => {
  const h = await opened(t, { crm: "none" });
  await h.pass();
  assert.deepEqual([h.body(), h.head(), h.asked.length], ["No CRM connectedConnect", "No CRM connected", 0]);
});

/* ---- a search ---- */
const BOTH = "LinkedIn and CRM";
/** The page with these parts in these states. */
async function withParts(t: TestContext, states: { [kind: string]: "ready" | "waiting" | "none" }) {
  if (!APPBOOT) await opened(t);
  assert.ok(APPBOOT?.app);
  APPBOOT.app.connectors = Object.fromEntries(
    Object.entries(states).map(([kind, state]) => [kind, { name: "folio", label: "Folio", state }])
  );
}
test("a search is asked of the people search while it is ready, else of the CRM it names, else nowhere", async t => {
  await withParts(t, { "crm": "ready", "people-search": "ready" });
  assert.deepEqual([BOTH, "LinkedIn", "CRM"].map(askedOf), ["people", "people", "crm"]);
  assert.deepEqual([BOTH, "LinkedIn", "CRM"].map(missing), [null, null, null]);
  await withParts(t, { "crm": "ready", "people-search": "waiting" });
  assert.deepEqual([BOTH, "LinkedIn", "CRM", ""].map(askedOf), ["crm", null, "crm", null]);
  assert.equal(missing(BOTH)?.words, "Folio is waiting for its key");
  await withParts(t, { "crm": "none", "people-search": "none" });
  assert.deepEqual([BOTH, "LinkedIn", "CRM"].map(askedOf), [null, null, null]);
  await withParts(t, { "crm": "none", "people-search": "ready" });
  assert.deepEqual([BOTH, "CRM"].map(askedOf), ["people", null]);
  assert.equal(missing("CRM")?.words, "No CRM connected");
  await withParts(t, {});
  assert.deepEqual([BOTH, "CRM"].map(askedOf), ["people", "crm"], "not known: as ever");
});

test("a search that can be asked nowhere waits, described by the line that says what is missing", async t => {
  await withParts(t, { "crm": "none", "people-search": "none" });
  assert.deepEqual(blocked({ src: "LinkedIn" }), { "isDisabled": true, "aria-describedby": "nc-line-people-search" });
  assert.equal(sourceWords(["LinkedIn", "CRM"]), "no source");
  await withParts(t, { "crm": "ready", "people-search": "none" });
  assert.deepEqual(blocked({ src: "CRM" }), {});
  assert.equal(sourceWords(["LinkedIn", "CRM"]), "CRM");
  await withParts(t, { "crm": "ready", "people-search": "ready" });
  assert.deepEqual(blocked({ src: "LinkedIn" }), {}, "connected over the box: the run is back");
});

test("a text the AI did not read: No AI connected, or read on this computer", async t => {
  await withParts(t, { "ai-steps": "none" });
  assert.equal(unread().words, "No AI connected");
  await withParts(t, { "ai-steps": "ready" });
  assert.equal(unread().words, "Read on this computer: the AI did not answer");
});

test("a people search that is not connected has no name: the sample service that stands in for it is not one", async t => {
  await withParts(t, { "people-search": "none" });
  startWords();
  assert.deepEqual([APPSERVICE.searchHead, APPSERVICE.search], ["People search", "the people search"]);
  await withParts(t, { "people-search": "waiting" });
  startWords();
  assert.equal(APPSERVICE.searchHead, "Folio");
});
