/* The first steps on Home (public/app/ui/setup-card.ts): what each state draws, and what a press does, on a page of jsdom with a
   stand-in for the connect window (connect-part.test.ts tests the real one). Invented data only.
   Run: node --test public/app/ui/setup-card.test.ts */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { mock, test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import type { CopyState, SetupAnswer, SetupPart, Skippable } from "../../../src/contracts/setup.ts";
import type { ConnectPage } from "./connect-part.ts";

/** each window opened: its part, and what Home handed over */
const opened: { kind: string; page: ConnectPage }[] = [];
Object.defineProperty(globalThis, "windowStandIn", {
  value: async (kind: string, page: ConnectPage) => void opened.push({ kind, page })
});
const STAND_IN = `data:text/javascript,${encodeURIComponent("export const connectPart = (kind, page) => globalThis.windowStandIn(kind, page);")}`;
registerHooks({
  resolve: (name, context, next) =>
    name === "./connect-part.ts" && context.parentURL?.endsWith("/setup-card.ts")
      ? { url: STAND_IN, shortCircuit: true }
      : next(name, context)
});
/* after the hook: these load each other */
const { mountSetupCard, setupCard } = await import("./setup-card.ts");
const { readAnew, SETUP_URL } = await import("./read-ahead.ts");
const store = await import("./store.ts");
const { start: startWords } = await import("./words.ts");

startWords();
const K = {
  esc: (s: unknown) => String(s ?? "").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`),
  ic: (n: string) => `<i data-lucide="${n}"></i>`
};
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
  sample: false,
  mayAddSample: false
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

const words = (e: Element | null | undefined) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The card as it is seen: on Home with no need when `empty`, above the figures when not. */
function card(state: Parameters<typeof setupCard>[2], empty = true) {
  const html = setupCard(K, { empty }, state);
  const doc = new JSDOM(`<!doctype html><body>${html}</body>`).window.document;
  assert.ok(doc.querySelectorAll(".btn.pri").length <= 1, "one black button at most");
  const rows = [...doc.querySelectorAll("li")];
  const row = (name: string) => rows.find(r => words(r.querySelector("b")) === name);
  return {
    html,
    doc,
    text: words(doc.body),
    names: rows.map(r => words(r.querySelector("b"))),
    icons: rows.map(r => r.querySelector(".tile [data-lucide]")?.getAttribute("data-lucide")),
    buttons: rows.map(r => words(r.querySelector(".btn"))),
    /** the name of the row with the black button */
    black: words(doc.querySelector(".btn.pri")?.closest("li")?.querySelector("b")),
    skips: [...doc.querySelectorAll("[data-setup-skip]")].map(words),
    row: (name: string) => {
      const r = row(name);
      assert.ok(r, `${name} is there`);
      return {
        tone: r.querySelector(".tile")?.classList[1],
        spins: !!r.querySelector(".tile .o01cx-spin"),
        logos: r.querySelectorAll("svg").length,
        text: words(r),
        account: words(r.querySelector(".setup-who")),
        button: words(r.querySelector(".btn"))
      };
    }
  };
}
const FIVE = ["Your CRM", "People search", "Network messages", "AI", "First need"];

test("nothing connected: five rows in order, the CRM's button is the black one, and two parts can be done without", () => {
  const c = card(answer());
  assert.deepEqual(c.names, FIVE);
  assert.deepEqual(c.icons, ["database", "search", "send", "sparkles", "briefcase"]);
  assert.deepEqual(c.buttons, ["Connect", "Connect", "Connect", "Connect", "Create"]);
  assert.equal(c.black, "Your CRM");
  assert.deepEqual(c.skips, ["We don't use a CRM", "Work without AI"]);
  assert.match(c.text, /^Get set up /);
  assert.doesNotMatch(c.text, /Until then|invented/i);
});

test("each button says what it is for, to who hears it without seeing the row", () => {
  const names = (state: SetupAnswer) =>
    [...card(state).doc.querySelectorAll(".btn")].map(b => b.getAttribute("aria-label"));
  assert.deepEqual(names(answer()), [
    "Connect your CRM",
    "Connect people search",
    "Connect Network messages",
    "Connect AI",
    "Create first need"
  ]);
  assert.equal(names(copying("none"))[0], "Copy now: Your CRM");
  assert.equal(names(copying("refused"))[0], "Reconnect your CRM");
});

test("the services to pick from show their logos, hidden from a screen reader; with none, the name stands alone", () => {
  const c = card(answer());
  assert.equal(c.row("Your CRM").logos, 2);
  assert.equal(c.row("People search").logos, 0);
  assert.equal(c.doc.querySelectorAll('svg:not([aria-hidden="true"])').length, 0);
  assert.equal(c.row("People search").text, "People search Connect", "no letter in the place of a logo");
  const noPaths = answer({ parts: { crm: part({ logos: [{ box: "0 0 24 24" }] }) } });
  assert.equal(card(noPaths).row("Your CRM").logos, 0, "a logo with nothing to draw leaves no gap");
});

test("the CRM connected and copied for the first time: its account and the figure, and the next part has the black button", () => {
  const c = card(copying("copying", 1240));
  const crm = c.row("Your CRM");
  assert.deepEqual([crm.spins, crm.logos, crm.account, crm.button], [true, 1, "Example Talent", ""]);
  assert.match(crm.text, /Copying 1,240 people$/);
  assert.equal(c.black, "People search");
  assert.deepEqual(c.skips, ["Work without AI"], "a CRM that is connected is not one to do without");
});

test("a copy that is not whole keeps its state and its button on the row, and no check", () => {
  for (const [state, icon, tone, said, button] of [
    ["none", "database", "t-soft", "Nothing copied yet", "Copy now"],
    ["partial", "circle-alert", "warn", "Copied in part", "Copy now"],
    ["stopped", "circle-alert", "warn", "The copy stopped.", "Copy now"],
    ["refused", "key-round", "bad", "Key refused", "Reconnect"]
  ] as const) {
    const c = card(copying(state, 900)),
      crm = c.row("Your CRM");
    assert.deepEqual([c.icons[0], crm.tone, crm.button, c.black], [icon, tone, button, "Your CRM"], state);
    assert.equal(crm.text, `Your CRM Example Talent ${said} ${button}`, state);
  }
});

test("a part that is done has a check, the one logo and its account, and nothing to press", () => {
  const done = answer({
    steps: { crm: true, search: true },
    parts: { crm: REAL, "people-search": part({ state: "connected" }) },
    copy: { state: "whole", people: 1240, at: "2026-03-02T09:00:00.000Z" }
  });
  const c = card(done),
    crm = c.row("Your CRM");
  assert.deepEqual(
    [c.icons[0], crm.tone, crm.logos, crm.account, crm.button],
    ["check", "good", 1, "Example Talent", ""]
  );
  assert.deepEqual([c.icons[1], c.row("People search").button], ["check", ""]);
  assert.doesNotMatch(c.text, /Done/);
  assert.equal(c.row("People search").text, "People search Connected", "what the check says is there in words");
  assert.equal(c.black, "Network messages");
});

test("a whole copy is done for good, whatever a later one did; a copy whole a moment ago is done at once", () => {
  for (const state of ["copying", "partial", "stopped", "refused"] as const) {
    const later = card({ ...copying(state, 9), steps: { ...NOTHING.steps, crm: true } });
    assert.deepEqual([later.icons[0], later.row("Your CRM").button], ["check", ""], state);
  }
  assert.equal(card(copying("whole", 0)).icons[0], "check", "a CRM with nobody in it was copied whole");
});

test("connected with invented data is not done", () => {
  const c = card(answer({ parts: { "people-search": part({ state: "connected" }) } }));
  assert.deepEqual([c.icons[1], c.row("People search").button], ["search", "Connect"]);
});

test("a part an agency does without leaves the card; connected later, it is not hidden", () => {
  const c = card(answer({ skipped: ["crm"] }));
  assert.deepEqual([c.names, c.black], [FIVE.slice(1), "People search"]);
  assert.deepEqual(card(answer({ skipped: ["crm", "ai-steps"] })).names, [FIVE[1], FIVE[2], FIVE[4]]);
});

test("the last thing left is the first need, and it is never held back", () => {
  const c = card(answer({ skipped: ["crm", "ai-steps"], steps: { search: true, messaging: true } }));
  assert.equal(c.black, "First need");
  assert.equal(c.doc.querySelector(".btn.pri")?.getAttribute("data-go"), "o01-newneed");
  assert.equal(c.doc.querySelectorAll(".btn[disabled]").length, 0);
});

test("above the figures only what is left shows, and nothing once all is done or skipped", () => {
  const c = card(answer({ steps: { search: true, need: true } }), false);
  assert.deepEqual(c.names, ["Your CRM", "Network messages", "AI"]);
  assert.equal(setupCard(K, {}, answer({ steps: ALL })), "");
  const without = answer({ skipped: ["crm", "ai-steps"], steps: { search: true, messaging: true, need: true } });
  assert.equal(setupCard(K, {}, without), "");
});

test("on a Home with no need, the first need is still to do", () => {
  assert.equal(card(answer({ steps: ALL }), true).row("First need").button, "Create");
});

test("a member, or an answer that could not be read: no card", () => {
  assert.equal(setupCard(K, { empty: true }, { admin: false }), "");
  assert.equal(setupCard(K, { empty: true }), "", "nothing read it here");
});

test("the sample agency: the same rows, and the way to clear it; once all is set up, that alone", () => {
  const c = card(answer({ sample: true }), false);
  assert.deepEqual(c.names, FIVE);
  assert.match(c.text, /Clear sample data$/);
  const last = card(answer({ sample: true, steps: ALL }), false);
  assert.match(last.text, /^Ready for your own work.*Clear sample data$/);
  assert.equal(last.doc.querySelector("ol"), null);
});

test("an account's name is text, never HTML, and is there whole when it is cut", () => {
  const account = `<img src=x onerror="alert(1)">${"Invented agency ".repeat(6)}`.slice(0, 120);
  assert.equal(account.length, 120);
  for (const state of [copying("copying", 3), copying("whole", 3)]) {
    const parts = { ...state.parts, crm: { ...REAL, account } };
    const { doc } = card({ ...state, parts });
    assert.equal(doc.querySelector("img"), null);
    const who = doc.querySelector(".setup-who");
    assert.equal(who?.textContent, account);
    assert.equal(who?.getAttribute("title"), account);
  }
});

test("the progress of a copy that cannot be read says so, with the button that reads it again", () => {
  const { doc } = card({ ...answer({ parts: { crm: REAL } }), copy: "unread" });
  const row = doc.querySelector('[data-setup-row="crm"]');
  assert.match(words(row), /did not answer\. Try again$/);
  assert.equal(row?.querySelector(".btn")?.getAttribute("aria-label"), "Try again: Your CRM");
});

const LOOK = "Look around with a sample agency";
test("the sample agency is offered under the card, only on an empty Home and only while the server would add it", () => {
  assert.match(card(answer({ mayAddSample: true })).text, new RegExp(`${LOOK}$`));
  assert.equal(card(answer({ mayAddSample: true })).doc.querySelector(".setup-card [data-setup-sample]"), null);
  assert.doesNotMatch(card(answer()).text, /sample/);
  assert.doesNotMatch(card(answer({ mayAddSample: true }), false).text, /sample/);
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
async function home(t: TestContext, first: SetupAnswer, { empty = true } = {}) {
  const dom = new JSDOM(`<!doctype html><body><div id="view"></div><textarea></textarea></body>`, {
    url: "http://localhost/?view=o01-home"
  });
  const { document } = dom.window;
  const asked: string[] = [],
    toasts: string[] = [];
  const at = { state: first, reloads: 0, copies: 0, ok: true, sync: ended("copying", 0) };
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
  const before = Object.keys(put).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
  for (const [k, value] of Object.entries(put))
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  t.after(() => {
    for (const [k, was] of before)
      if (was) Object.defineProperty(globalThis, k, was);
      else Reflect.deleteProperty(globalThis, k);
  });
  await readAnew(startAddress);
  store.start();
  t.mock.method(store.AppStore, "flush", async () => void asked.push("saved"));
  await readAnew(SETUP_URL);
  const view = document.querySelector("#view");
  assert.ok(view);
  const draw = (screen = "o01-home", fresh = false) => {
    view.className = fresh ? "view fresh" : "view";
    view.innerHTML = `<div class="scr v-${screen}">${screen === "o01-home" ? setupCard(kit, { empty }) : ""}</div>`;
    const root = view.querySelector<HTMLElement>(".scr");
    assert.ok(root);
    if (screen === "o01-home") mountSetupCard(root, kit, () => at.copies++);
  };
  const kit = { ...K, redraw: () => draw(), toast: (m: string) => void toasts.push(m) };
  opened.length = 0;
  draw("o01-home", true);
  await tick();
  asked.length = 0;
  return {
    document,
    asked,
    toasts,
    at,
    draw,
    row: (kind: string) => document.querySelector(`[data-setup-row="${kind}"]`),
    text: (kind: string) => words(document.querySelector(`[data-setup-row="${kind}"]`)),
    all: () => words(view),
    /** presses with the keyboard: the button has the focus */
    press: async (selector: string) => {
      const b = document.querySelector<HTMLElement>(selector);
      assert.ok(b, `${selector} is there`);
      b.focus();
      b.click();
      await tick();
    },
    wait: async (ms: number) => {
      mock.timers.tick(ms);
      await tick();
    },
    focus: () => {
      const at = document.activeElement;
      return `${at?.closest("[data-setup-row]")?.getAttribute("data-setup-row") ?? ""} ${at?.classList.contains("btn") ? words(at) : (at?.tagName ?? "")}`;
    }
  };
}

test("Connect opens the window of its part over Home, and the page stays where it is", async t => {
  const h = await home(t, answer());
  await h.press('[data-setup-row="crm"] .btn');
  await h.press('[data-setup-row="ai-steps"] .btn');
  assert.deepEqual(
    opened.map(o => o.kind),
    ["crm", "ai-steps"]
  );
  assert.equal(opened[0].page.opener?.getAttribute("aria-label"), "Connect your CRM");
  assert.equal(h.document.querySelector('[data-setup-row="crm"] [data-go]'), null, "no other address");
  assert.deepEqual([h.asked, h.at.reloads], [[], 0]);
});

test("a part connected over Home: its row is done, and the focus is still on that row", async t => {
  const h = await home(t, answer());
  await h.press('[data-setup-row="people-search"] .btn');
  await opened[0].page.answered?.({ result: "connected", changed: true, copy: false });
  h.at.state = answer({ steps: { search: true }, parts: { "people-search": part({ state: "connected" }) } });
  await readAnew(SETUP_URL);
  opened[0].page.redraw();
  assert.equal(h.text("people-search"), "People search Connected");
  assert.equal(h.focus(), "people-search LI");
});

test("Copy now of the window: the figure runs up on Home's row, and its check comes with the whole copy", async t => {
  const h = await home(t, answer());
  await h.press('[data-setup-row="crm"] .btn');
  h.at.sync = ended("copying", 3);
  const done = opened[0].page.answered?.({ result: "connected", changed: true, copy: true });
  await tick();
  await done;
  h.at.state = copying("copying", 3);
  await readAnew(SETUP_URL);
  opened[0].page.redraw();
  assert.ok(h.asked.includes('POST /api/v3/crm-sync/start {"kind":"manual"}'));
  assert.match(h.text("crm"), /Example Talent Copying 3 people$/);
  const row = h.row("crm");
  h.at.sync = ended("copying", 1240);
  await h.wait(1000);
  assert.match(h.text("crm"), /1,240 people$/);
  assert.equal(h.row("crm"), row, "the page is not drawn again for the figure");
  assert.equal(h.at.copies, 0);
  h.at.sync = ended("whole", 2480);
  await h.wait(1000);
  assert.equal(h.text("crm"), "Your CRM Example Talent Copied");
  assert.equal(h.at.copies, 1, "Home counts its people again");
  assert.equal(h.focus(), "crm LI");
  const asks = h.asked.length;
  await h.wait(5000);
  assert.equal(h.asked.length, asks, "nothing more is asked");
});

test("Copy now, Reconnect and Try again on the row do what they say", async t => {
  const h = await home(t, copying("partial", 900));
  await h.press('[data-setup-row="crm"] .btn');
  assert.equal(h.asked[0], 'POST /api/v3/crm-sync/start {"kind":"manual"}');
  assert.equal(h.focus(), "crm LI", "the focus waits on the row while there is nothing to press");
  h.at.sync = ended("refused", 900);
  await h.wait(1000);
  assert.equal(h.focus(), "crm Reconnect");
  await h.press('[data-setup-row="crm"] .btn');
  assert.deepEqual([opened.length, opened[0].kind], [1, "crm"]);

  /* the key works again: the old refusal is not said any more, though nothing was copied since */
  await opened[0].page.answered?.({ result: "connected", changed: false, copy: false });
  h.at.state = copying("stopped", 900);
  await readAnew(SETUP_URL);
  opened[0].page.redraw();
  assert.match(h.text("crm"), /The copy stopped\. Copy now$/);

  h.at.sync = ended("copying", 900);
  await h.press('[data-setup-row="crm"] .btn');
  h.at.ok = false;
  await h.wait(1000);
  await h.wait(30_000);
  assert.match(h.text("crm"), /did not answer\. Try again$/);
  h.at.ok = true;
  h.at.sync = ended("copying", 7);
  const starts = () => h.asked.filter(a => a.includes("/start")).length;
  const before = starts();
  await h.press('[data-setup-row="crm"] .btn');
  assert.match(h.text("crm"), /7 people$/);
  assert.equal(starts(), before, "its progress is read again, no copy is started");
});

test("a copy already running is followed as Home opens, and left alone once Home is left", async t => {
  const h = await home(t, copying("copying", 12));
  h.at.sync = ended("copying", 40);
  await h.wait(1000);
  assert.match(h.text("crm"), /40 people$/);
  h.draw("o01-people", true);
  await h.wait(1000);
  h.asked.length = 0;
  await h.wait(5000);
  assert.deepEqual(h.asked, []);
  h.at.state = answer({ ...copying("whole", 90), steps: { crm: true } });
  h.draw("o01-home", true);
  await tick();
  assert.equal(h.text("crm"), "Your CRM Example Talent Copied", "what is set up is read again");
  assert.equal(h.at.copies, 1, "and so are the counts of Home");
});

test("done without: one call, the row folds away, and the focus goes to the next button with no message", async t => {
  const h = await home(t, answer());
  await h.press('[data-setup-skip="crm"]');
  h.at.state = answer({ skipped: ["crm"] });
  assert.equal(h.row("crm")?.classList.contains("goes"), true);
  await h.press('[data-setup-skip="crm"]');
  await h.wait(180);
  assert.equal(h.row("crm"), null);
  assert.equal(h.focus(), "people-search Connect");
  assert.equal(h.document.querySelector(".btn.pri")?.getAttribute("aria-label"), "Connect people search");
  assert.deepEqual(
    h.asked.filter(a => a.startsWith("PUT")),
    ['PUT /api/v3/setup/skip {"part":"crm"}'],
    "a second press while it folds changes nothing"
  );
  assert.deepEqual(h.toasts, []);
  assert.deepEqual(store.APPBOOT?.app?.skipped, ["crm"], "the other screens know it without a reload");
  h.draw();
  assert.equal(h.row("crm"), null, "still gone when Home is drawn again");
});

test("done without, and not saved: the row is back, it is said once, and it can be pressed again", async t => {
  const h = await home(t, answer());
  h.at.ok = false;
  await h.press('[data-setup-skip="ai-steps"]');
  await h.wait(180);
  assert.deepEqual(h.toasts, ["Not saved. Try again."]);
  assert.match(h.text("ai-steps"), /Work without AI Connect$/);
  assert.equal(h.document.activeElement?.getAttribute("data-setup-skip"), "ai-steps");
  h.at.ok = true;
  await h.press('[data-setup-skip="ai-steps"]');
  await h.wait(180);
  assert.equal(h.row("ai-steps"), null);
  assert.equal(h.focus(), "need Create");
});

test("both parts done without, one right after the other: both stay away", async t => {
  const h = await home(t, answer());
  const skipped: Skippable[] = ["crm", "ai-steps"];
  for (const part of skipped) {
    h.at.state = answer({ skipped: skipped.slice(0, skipped.indexOf(part) + 1) });
    await h.press(`[data-setup-skip="${part}"]`);
    await h.wait(180);
  }
  assert.equal(h.document.querySelectorAll("li").length, 3);
});

test("the sample agency: what is typed is saved first, one call however often it is pressed, then the page is read again", async t => {
  const h = await home(t, answer({ mayAddSample: true }));
  const link = h.document.querySelector<HTMLElement>("[data-setup-sample]");
  link?.click();
  link?.click();
  const pressed = h.document.querySelector("[data-setup-sample]");
  assert.ok(pressed?.querySelector(".o01cx-spin"));
  assert.equal(pressed?.hasAttribute("disabled"), true);
  await tick();
  assert.deepEqual([h.asked, h.at.reloads], [["saved", "POST /api/v3/setup/sample"], 1]);
});

test("a sample that could not be added says so beside the link, which works again", async t => {
  const h = await home(t, answer({ mayAddSample: true }));
  h.at.ok = false;
  await h.press("[data-setup-sample]");
  const link = h.document.querySelector("[data-setup-sample]");
  assert.equal(link?.parentElement?.querySelector('[role="alert"]')?.textContent, "The sample could not be added.");
  assert.equal(h.document.activeElement, link);
  assert.equal(h.at.reloads, 0);
  h.at.ok = true;
  await h.press('[data-setup-skip="ai-steps"]');
  await h.wait(180);
  assert.doesNotMatch(h.all(), /could not be added/, "it is not said any more once something else was done");
  await h.press("[data-setup-sample]");
  assert.equal(h.at.reloads, 1);
});

test("clearing the sample asks first, with one black button while it asks, and says it when nothing was deleted", async t => {
  const h = await home(t, answer({ sample: true }), { empty: false });
  await h.press("[data-setup-sure]");
  assert.deepEqual([...h.document.querySelectorAll(".btn.pri")].map(words), ["Delete the sample"]);
  h.at.ok = false;
  await h.press("[data-setup-clear]");
  assert.match(h.all(), /The sample data could not be cleared\. Nothing was deleted; try again in a moment\.$/);
  h.at.ok = true;
  await h.press("[data-setup-clear]");
  assert.deepEqual([h.asked.at(-1), h.at.reloads], ["POST /api/v3/setup/clear-sample", 1]);
});
