/* The first steps on Home (public/app/ui/setup-card.ts): what each state says, and what a press does, on a fake server. Invented
   data only. Run: node --test public/app/ui/setup-card.test.ts */
import assert from "node:assert/strict";
import { mock, test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import type { CopyState, SetupAnswer, SetupPart } from "../../../src/contracts/setup.ts";
import { readAnew, SETUP_URL } from "./read-ahead.ts";
import {
  clearSample,
  copyLine,
  doWithout,
  followCopy,
  leading,
  openHome,
  SETUP,
  type Seen,
  setup
} from "./setup-card.ts";
import * as store from "./store.ts";
import { when } from "./when.ts";
import { start as startWords } from "./words.ts";

startWords();
type Answer = Extract<SetupAnswer, { admin: true }>;
const logo = (d: string) => ({ box: "0 0 24 24", paths: [["#111111", d]] });
const FOLIO = logo("M1 1h9"),
  LEDGER = logo("M2 2h9");
const part = (given: Partial<SetupPart> = {}): SetupPart => ({
  state: "not connected",
  account: null,
  testAccount: false,
  logo: null,
  logos: [],
  ...given
});
const NOTHING: Answer = {
  admin: true,
  steps: { crm: false, search: false, messaging: false, ai: false, need: false },
  skipped: [],
  parts: { crm: part({ logos: [FOLIO, LEDGER] }), "people-search": part(), messaging: part(), "ai-steps": part() },
  copy: null,
  fromFile: 0,
  sample: false
};
type Given = Partial<Omit<Answer, "steps" | "parts">> & {
  steps?: Partial<Answer["steps"]>;
  parts?: Partial<Answer["parts"]>;
};
/** An installation with nothing connected, and what a test changes of it. */
const answer = ({ steps, parts, ...given }: Given = {}): Answer => ({
  ...NOTHING,
  ...given,
  steps: { ...NOTHING.steps, ...steps },
  parts: { ...NOTHING.parts, ...parts }
});
const REAL = part({ state: "connected", account: "Example Talent", logo: FOLIO, logos: [FOLIO, LEDGER] });
const copying = (state: CopyState["state"], people = 0) =>
  answer({ parts: { crm: REAL }, copy: { state, people, at: null } });
const ALL = { crm: true, search: true, messaging: true, ai: true, need: true };

const FIVE = ["Your CRM", "People search", "Network messages", "AI", "First need"];
const card = (state: Seen, empty = true) => setup({ empty }, state);
const names = (state: Seen, empty = true) => card(state, empty)?.rows.map(r => r.name);
function crm(state: Seen) {
  const row = card(state)?.rows[0];
  assert.ok(row);
  return row;
}

test("nothing connected: five rows in order, each with a button that says what it is for, and two parts can be done without", () => {
  const rows = card(answer())?.rows ?? [];
  assert.deepEqual(names(answer()), FIVE);
  assert.deepEqual(
    rows.map(r => [r.act?.says, r.act?.name]),
    [
      ["Connect", "Connect your CRM"],
      ["Connect", "Connect people search"],
      ["Connect", "Connect Network messages"],
      ["Connect", "Connect AI"],
      ["Create", "Create first need"]
    ]
  );
  assert.deepEqual(
    rows.map(r => r.skip?.says),
    ["We don't use a CRM", undefined, undefined, "Work without AI", undefined]
  );
  assert.equal(rows[0].logos?.length, 2, "the services to pick from");
});

test("the first copy says how it stands on the CRM's row, which cannot be done without any more", () => {
  for (const [state, icon, words, says] of [
    ["none", "database", "Nothing copied yet", "Copy now"],
    ["partial", "circle-alert", "Copied in part", "Copy now"],
    ["stopped", "circle-alert", "The copy stopped.", "Copy now"],
    ["refused", "key-round", "The CRM refused the key.", "Reconnect"],
    ["copying", "loader", "Copying 900 people", undefined]
  ] as const) {
    const { said, act, account, skip, done, logos } = crm(copying(state, 900));
    assert.deepEqual([said?.icon, said?.words, act?.says], [icon, words, says], state);
    assert.deepEqual([account, skip, done, logos?.length], ["Example Talent", null, false, 1], state);
  }
  const unread = crm({ ...answer({ parts: { crm: REAL } }), copy: "unread" });
  assert.match(unread.said?.words ?? "", /did not answer\.$/);
  assert.equal(unread.act?.name, "Try again: Your CRM");
});

test("a whole copy is done for good, whatever a later one did; a copy whole a moment ago is done at once", () => {
  for (const state of ["copying", "partial", "stopped", "waiting"] as const) {
    const later = crm({ ...copying(state, 9), steps: { ...NOTHING.steps, crm: true } });
    assert.deepEqual([later.done, later.act, later.said], [true, null, null], state);
  }
  assert.equal(crm(copying("whole", 0)).done, true, "a CRM with nobody in it was copied whole");
});

test("a CRM that refused its key loses its check, though it was copied once, and its button is the one that leads", () => {
  const was = { ...NOTHING.steps, crm: true };
  const refused: Seen = { ...copying("refused", 9), steps: was };
  const row = crm(refused);
  assert.deepEqual([row.broken, row.said?.icon, row.act?.says], [true, "key-round", "Reconnect"]);
  assert.equal(leading(card(refused)?.rows ?? [])?.kind, "crm");
  const whole = card({ ...copying("whole", 9), steps: was })?.rows ?? [];
  assert.deepEqual([whole[0].broken, leading(whole)?.kind], [false, "people-search"]);
});

test("who the copy kept is said once on Home: in the CRM's row while the card shows it, else in a line of its own", () => {
  const hold = { people: 245, clients: 0 },
    held = { state: "whole", people: 3, at: null, hold } as const,
    WORDS = "The CRM lists 245 fewer people. Nobody was removed.";
  const done: Seen = { ...copying("whole"), copy: held, steps: { ...ALL, crm: true } };
  assert.deepEqual([copyLine(done)?.words, copyLine(done)?.hold], [WORDS, hold]);
  const row = crm(done);
  assert.deepEqual(
    [row.done, row.said?.words, row.said?.hold, row.act],
    [true, WORDS, hold, null],
    "Home with no need"
  );

  const member = copyLine({ admin: false, copy: held });
  assert.deepEqual([member?.words, member?.hold, member?.act], [WORDS, undefined, undefined]);

  const partial: Seen = { ...copying("partial"), copy: { ...held, state: "partial" }, steps: { ...ALL, crm: false } };
  assert.equal(copyLine(partial), null, "the card shows the CRM above the figures");
  assert.equal(crm(partial).said?.words, WORDS);

  const empty = { state: "whole", people: 0, at: null, empty: { people: 248, clients: 0, requests: 0 } } as const;
  assert.deepEqual(
    [copyLine({ ...done, copy: empty })?.words, copyLine({ ...done, copy: empty })?.act?.says],
    ["The CRM lists no people. Your 248 were kept.", "Copy now"]
  );
  for (const state of ["copying", "whole", "partial", "stopped", "waiting"] as const)
    assert.equal(copyLine({ ...done, copy: { state, people: 3, at: null } }), null, `the night's copy, ${state}`);
  for (const copy of [null, "unread"] as const) assert.equal(copyLine({ admin: false, copy }), null);
});

test("an agency with no CRM whose people came from a file: the row is done and says how many", () => {
  for (const given of [{}, { skipped: ["crm" as const] }]) {
    const state = answer({ ...given, fromFile: 1240 }),
      row = crm(state);
    assert.deepEqual([row.name, row.done, row.account, row.act], ["Your CRM", true, "1,240 people from a file", null]);
    assert.deepEqual(
      names(state, false),
      ["People search", "Network messages", "AI", "First need"],
      "above the figures"
    );
  }
  assert.equal(names(answer({ skipped: ["crm"] }))?.includes("Your CRM"), false, "done without, and no file");
});

test("a CRM somebody began to connect is not done because of a file, and its copy says its own", () => {
  const waits = answer({ fromFile: 240, parts: { crm: part({ state: "waits for its key" }) } });
  assert.equal(crm(waits).act?.says, "Connect");
  const running = { ...copying("copying", 3), fromFile: 240 };
  assert.deepEqual([crm(running).done, crm(running).account], [false, "Example Talent"]);
});

test("connected with invented data is not done", () => {
  const row = card(answer({ parts: { "people-search": part({ state: "connected" }) } }))?.rows[1];
  assert.deepEqual([row?.done, row?.act?.says], [false, "Connect"]);
});

test("a part an agency does without leaves the card; above the figures only what is left shows, and nothing once all is done", () => {
  assert.deepEqual(names(answer({ skipped: ["crm", "ai-steps"] })), [FIVE[1], FIVE[2], FIVE[4]]);
  assert.deepEqual(names(answer({ steps: { search: true, need: true } }), false), [FIVE[0], FIVE[2], FIVE[3]]);
  assert.equal(card(answer({ steps: ALL }), false), null);
  assert.deepEqual(card(answer({ steps: ALL, sample: true }), false), { rows: [], sample: true });
  assert.equal(card(answer({ steps: ALL }))?.rows.at(-1)?.act?.go, "o01-newneed", "Home has no need: it is to do");
});

test("a member, or an answer that could not be read: no card", () => {
  assert.equal(card({ admin: false, copy: null }), null);
  assert.equal(setup({ empty: true }), null, "nothing read it here");
});

/* ---------- what a press does ---------- */
const tick = async () => {
  for (let i = 0; i < 6; i++) await new Promise(ok => setImmediate(ok));
};
const ended = (state: CopyState["state"], people: number) => ({
  available: true,
  copy: { state, people, at: state === "copying" ? null : "2026-03-02T09:00:00.000Z" }
});
/* one fake clock for all of them: the card stops what it followed in the test before when Home is opened anew */
mock.timers.enable({ apis: ["setTimeout"] });
/** Home as the app draws it, on a fake server. */
async function home(t: TestContext, first: SetupAnswer) {
  const dom = new JSDOM(`<!doctype html><body><div id="view"></div><textarea></textarea></body>`, {
    url: "http://localhost/?view=o01-home"
  });
  const { document } = dom.window;
  const asked: string[] = [];
  const at = { state: first, reloads: 0, draws: 0, ended: 0, ok: true, sync: ended("copying", 0) };
  const part200 = { status: 200, body: {} };
  const [startAddress] = (() => {
    Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true, writable: true });
    return store.startAddresses();
  })();
  const put = {
    window: dom.window,
    document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    sessionStorage: dom.window.sessionStorage,
    localStorage: dom.window.localStorage,
    location: { search: "", reload: () => at.reloads++ },
    fetch: async (url: string, init?: { method?: string; body?: string }) => {
      if (url === startAddress)
        return Response.json({ status: 200, docs: {}, at: {}, app: {}, crm: part200, signin: part200 });
      asked.push([init?.method ?? "GET", url, init?.body].filter(Boolean).join(" "));
      if (url === SETUP_URL) return Response.json(at.state);
      if (!at.ok) return new Response("", { status: 503 });
      if (url.endsWith("/crm-sync")) return Response.json(at.sync);
      return Response.json({ ok: true, started: true });
    }
  };
  for (const [k, value] of Object.entries(put))
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  await readAnew(startAddress);
  store.start();
  t.mock.method(store.AppStore, "flush", async () => void asked.push("saved"));
  await readAnew(SETUP_URL);
  document.body.dataset.cur = "o01-home";
  const K = { redraw: () => void at.draws++ };
  Object.assign(SETUP, { sure: false, busy: false, failed: false });
  const leave = openHome(K, () => at.ended++);
  t.after(leave);
  await tick();
  asked.length = 0;
  return {
    K,
    asked,
    at,
    row: (name: string) => setup({ empty: true })?.rows.find(r => r.name === name),
    wait: async (ms: number) => {
      mock.timers.tick(ms);
      await tick();
    }
  };
}

const STARTED = 'POST /api/v3/crm-sync/start {"kind":"manual"}';
test("Copy now on the row: the figure runs up, the row is done with the whole copy, and Home counts its people again", async t => {
  const h = await home(t, copying("partial", 900));
  h.at.sync = ended("copying", 1240);
  h.row("Your CRM")?.act?.press?.();
  await tick();
  assert.equal(h.asked[0], STARTED);
  await h.wait(1000);
  assert.equal(h.row("Your CRM")?.said?.words, "Copying 1,240 people");
  h.at.sync = ended("whole", 2480);
  await h.wait(1000);
  assert.deepEqual([h.row("Your CRM")?.done, h.at.ended], [true, 1]);
  const asks = h.asked.length;
  await h.wait(5000);
  assert.equal(h.asked.length, asks, "nothing more is asked");
});

test("an empty list, copied again from Home's line: its progress shows there, and the line goes with a whole copy", async t => {
  const empty = { people: 248, clients: 0, requests: 0 };
  const h = await home(t, {
    ...copying("whole"),
    steps: ALL,
    copy: { state: "whole", people: 0, at: null, empty }
  });
  h.at.sync = ended("copying", 120);
  copyLine()?.act?.press?.();
  await tick();
  assert.equal(h.asked[0], STARTED);
  await h.wait(1000);
  assert.deepEqual([copyLine()?.words, copyLine()?.act?.busy], ["Copying 120 people", true]);
  h.at.sync = ended("partial", 200);
  await h.wait(1000);
  assert.deepEqual(
    [copyLine()?.words, copyLine()?.act?.says],
    [`Copied in part ${when("2026-03-02T09:00:00.000Z")}`, "Copy now"],
    "pressed here, told here"
  );
  h.at.sync = ended("whole", 248);
  copyLine()?.act?.press?.();
  await tick();
  await h.wait(1000);
  assert.deepEqual([copyLine(), h.at.ended], [null, 2]);
});

test("a member's Home asks again each time it opens, and draws the line that came", async t => {
  const h = await home(t, { admin: false, copy: null });
  assert.equal(copyLine(), null);
  h.at.state = { admin: false, copy: { state: "whole", people: 3, at: null, hold: { people: 245, clients: 0 } } };
  t.after(openHome(h.K, () => {}));
  await tick();
  assert.equal(copyLine()?.words, "The CRM lists 245 fewer people. Nobody was removed.");
});

test("a copy already running is followed as Home opens, and left alone once Home is left", async t => {
  const h = await home(t, copying("copying", 12));
  h.at.sync = ended("copying", 40);
  followCopy();
  await h.wait(0);
  assert.equal(h.row("Your CRM")?.said?.words, "Copying 40 people");
  document.body.dataset.cur = "o01-people";
  await h.wait(1000);
  const asks = h.asked.length;
  await h.wait(5000);
  assert.equal(h.asked.length, asks);
});

test("done without: one call however often it is pressed, gone at once; not saved: it is back", async t => {
  const h = await home(t, answer());
  h.at.ok = false;
  const refused = doWithout(h.K, "crm");
  assert.equal(h.row("Your CRM"), undefined, "gone at once");
  assert.equal(await refused, false);
  assert.ok(h.row("Your CRM"), "it was not saved");
  h.at.ok = true;
  h.asked.length = 0;
  h.at.state = answer({ skipped: ["crm", "ai-steps"] });
  assert.deepEqual(await Promise.all([doWithout(h.K, "crm"), doWithout(h.K, "crm"), doWithout(h.K, "ai-steps")]), [
    true,
    true,
    true
  ]);
  assert.equal(h.asked.filter(a => a.startsWith("PUT")).length, 2);
  assert.deepEqual([h.row("Your CRM"), h.row("AI")], [undefined, undefined]);
});

test("clearing the sample: what is typed is saved first, then the page is read again; refused, it says so", async t => {
  const h = await home(t, answer({ sample: true }));
  h.at.ok = false;
  await clearSample(h.K);
  assert.deepEqual([SETUP.failed, SETUP.busy, h.at.reloads], [true, false, 0]);
  h.at.ok = true;
  h.asked.length = 0;
  await clearSample(h.K);
  assert.deepEqual([h.asked, h.at.reloads], [["saved", "POST /api/v3/setup/clear-sample"], 1]);
});
