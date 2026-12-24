/* The first steps on Home (public/app/ui/setup-card.ts): what each state draws. Invented data only.
   Run: node --test public/app/ui/setup-card.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import type { CopyState, SetupAnswer, SetupPart } from "../../../src/contracts/setup.ts";
import { setupCard } from "./setup-card.ts";
import { start as startWords } from "./words.ts";

startWords();
const K = {
  esc: (s: unknown) => String(s ?? "").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`),
  ic: (n: string) => `<i data-lucide="${n}"></i>`,
  redraw() {}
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
function card(state: SetupAnswer, empty = true) {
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
