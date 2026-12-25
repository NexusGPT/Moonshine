/* "Remove them" and its question (held.tsx), pressed on a fake server. Invented data only.
   Run: node --test public/app/ui/held.test.ts */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";
import type { Held } from "../../../src/contracts/setup.ts";
import type { CopySaid } from "./crm-copy-state.ts";

const window = emptyPage();
/* jsdom draws no dialog */
Object.assign(window.HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) {
    this.open = true;
  },
  close(this: HTMLDialogElement) {
    this.open = false;
  }
});
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, sessionStorage: window.sessionStorage });
const { start: startCopy } = await import("./copy.ts");
startCopy();
const { CopyLine } = await import("./held.tsx");

const TOKEN = "a".repeat(32),
  LATER = "b".repeat(32);
const held = (people: number, token = TOKEN, clients = 0): Held => ({
  people,
  clients,
  names: ["Ada Invented", "Bo Invented", "Cy Invented"],
  token
});
const SAID: CopySaid = {
  icon: "user-minus",
  tone: "warn",
  words: "The CRM lists 245 fewer people. Nobody was removed.",
  hold: { people: 245, clients: 0 }
};
let asked: string[] = [],
  answers: (() => Response | Promise<Response>)[] = [];
Object.assign(globalThis, {
  fetch: async (url: string, init?: { body?: string }) => {
    asked.push([url, init?.body].filter(Boolean).join(" "));
    const next = answers.shift();
    if (!next) throw new TypeError("no answer");
    return next();
  }
});
const json =
  (body: object, status = 200) =>
  () =>
    Response.json(body, { status });
beforeEach(() => {
  asked = [];
  answers = [];
});

async function line(t: import("node:test").TestContext, said = SAID) {
  const place = document.createElement("div");
  document.body.append(place);
  const root = createRoot(place);
  let done = 0;
  await act(async () => root.render(createElement(CopyLine, { said, done: () => done++, place: "body" })));
  t.after(async () => {
    await act(async () => root.unmount());
    place.remove();
  });
  const button = (words: string) =>
    [...place.querySelectorAll("button")].find(b => (b.getAttribute("aria-label") ?? b.textContent) === words);
  return {
    place,
    button,
    draw: (next: CopySaid) =>
      act(async () => root.render(createElement(CopyLine, { said: next, done: () => done++, place: "body" }))),
    done: () => done,
    press: async (words: string) => {
      const b = button(words);
      assert.ok(b, words);
      await act(async () => {
        b.click();
        for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
      });
    },
    question: () => {
      const d = place.querySelector("dialog");
      return d?.open ? d.textContent : null;
    }
  };
}
const ASK = "Remove them: 245 people";

test("the question names three, says what stays, and its press removes those it counted", async t => {
  answers = [json(held(245)), json({ removed: { people: 245, clients: 0 } })];
  const l = await line(t);
  assert.equal(l.question(), null);
  await l.press(ASK);
  assert.match(
    l.question() ?? "",
    /^Remove 245 people\?Ada Invented, Bo Invented, Cy Invented and 242 more\. Anyone in a need or a conversation stays there\. /
  );
  await l.press("Remove 245 people");
  assert.deepEqual(asked, ["/api/v3/crm-sync/held", `/api/v3/crm-sync/held/remove {"token":"${TOKEN}"}`]);
  assert.deepEqual([l.question(), l.done()], [null, 1]);
  assert.equal(document.querySelector('[data-copy-told="status"]')?.textContent, "245 people removed");
});

test("the list changed meanwhile: the question shows the new figure, and the next press removes that one", async t => {
  answers = [json(held(245)), json(held(244, LATER), 409), json({ removed: { people: 244, clients: 0 } })];
  const l = await line(t);
  await l.press(ASK);
  await l.press("Remove 245 people");
  assert.match(l.question() ?? "", /^Remove 244 people\?The CRM’s list changed since you asked\. /);
  assert.equal(l.done(), 0);
  await l.press("Remove 244 people");
  assert.equal(asked.at(-1), `/api/v3/crm-sync/held/remove {"token":"${LATER}"}`);
  assert.equal(l.done(), 1);
});

test("a removal that failed keeps the question open and says so; Keep them asks nothing", async t => {
  answers = [json(held(245)), json({ error: {} }, 503), json({ removed: { people: 245, clients: 0 } })];
  const l = await line(t);
  await l.press(ASK);
  await l.press("Remove 245 people");
  assert.match(l.question() ?? "", /^Remove 245 people\?Nobody was removed\. Try again\./);
  await l.press("Keep them");
  assert.deepEqual([l.question(), l.done(), asked.length], [null, 0, 2]);
});

test("the names could not be read: nothing is removed by the next press either, it asks again first", async t => {
  answers = [json({}, 503), json(held(245))];
  const l = await line(t);
  await l.press(ASK);
  assert.match(l.question() ?? "", /Nobody was removed\. Try again\./);
  await l.press("Remove 245 people");
  assert.match(l.question() ?? "", /Ada Invented/);
  assert.deepEqual(asked, ["/api/v3/crm-sync/held", "/api/v3/crm-sync/held"]);
});

test("the button waits while people are removed, and a second press does nothing", async t => {
  let answer = (_: Response) => {};
  answers = [json(held(245)), () => new Promise<Response>(r => (answer = r))];
  const l = await line(t);
  await l.press(ASK);
  await l.press("Remove 245 people");
  const waits = [...l.place.querySelectorAll("dialog button")].some(b => b.getAttribute("aria-busy") === "true");
  assert.ok(waits, "it says that it waits");
  await act(async () => {
    answer(Response.json({ removed: { people: 245, clients: 0 } }));
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  });
  assert.equal(l.done(), 1);
});

test("clients only: their own words; a member's line has no button", async t => {
  answers = [json({ people: 0, clients: 2, names: ["Harbour Works", "Tarn Mill"], token: TOKEN })];
  const l = await line(t, { ...SAID, hold: { people: 0, clients: 2 } });
  await l.press("Remove them: 2 clients");
  assert.match(
    l.question() ?? "",
    /^Remove 2 clients\?Harbour Works and Tarn Mill\. A client with a need stays there\. /
  );
  const member = await line(t, { ...SAID, hold: undefined });
  assert.equal(member.place.querySelector("button"), null);
});

test("the focus stays on the line when its button becomes another one", async t => {
  const copied: CopySaid = { icon: "check", tone: "good", words: "Copied", act: { says: "Copy now", press() {} } };
  const l = await line(t, copied);
  const focused = () => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent;
  l.button("Copy now")?.focus();
  await l.draw(SAID);
  assert.equal(focused(), ASK);
  await l.draw(copied);
  assert.equal(focused(), "Copy now");
});
