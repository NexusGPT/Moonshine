/* The Inbox of an agency that has a conversation and no need at all: it opens, with the profile and a new thread beside it.
   Invented people only. Run: node --test public/app/ui/inbox/no-need.test.ts */
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { shared } from "../shared.ts";
import { start as startWords } from "../words.ts";

emptyPage();
startWords();
/** what a test needs of the app */
const part = v => v;
const needs: { i: number; need: string; client: string; own: number[] }[] = [];
const X = {
  real: true,
  needs,
  open: undefined,
  model: { crit: [], read: () => null },
  needOpen: (n: unknown) => !!n,
  openNeeds: () => needs.map((n, i) => ({ n, i }))
};
const inbox = {
  c: {
    a: {
      who: "id:p-1",
      own: 0,
      status: "waiting",
      need: null,
      msgs: [{ by: "them", at: "2026-01-02T10:00:00Z", t: "Hello" }]
    }
  }
};
Object.assign(shared, { O01: () => X });
/* the store of a page that reads and writes nothing: its Inbox is the one above */
window.history.replaceState(null, "", "/?nostore=1");
const store = await import("../store.ts");
store.start();
store.AppStore.get("x.inbox", inbox, 1);
/* the conversations of the app's own database: none */
mock.method(globalThis, "fetch", async () => Response.json({ data: { items: [] } }));
const screen = await import("../screen-inbox.ts");
screen.start();
const { INBOX } = screen;
const { default: Inbox } = await import("./inbox.tsx");
const K = part({
  P: [{ id: "p-1", name: "Orla Vennick", short: "Orla V.", score: 71, positions: [] }],
  T: { members: [{ n: "Ilse Marvent" }] },
  D: {},
  idx: () => 0,
  first: () => "Orla",
  av: () => "",
  city: () => "",
  stage: () => "",
  not: () => null,
  cand: () => null,
  todayIn: () => "10:00",
  redraw() {}
});
const drawn = () => {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(createElement(Inbox, { K, state: "" }));
  return page;
};

test("a conversation opens with its profile when there is no need", () => {
  drawn();
  INBOX.go(K, "a");
  INBOX.set(K, { prof: true });
  const page = drawn();
  assert.match(page.querySelector("[data-ib-conversation]")?.textContent ?? "", /Orla V\..*Not in a need/);
  assert.doesNotMatch(page.textContent ?? "", /71/, "a score belongs to a need");
});

test("a new thread with them starts with no need picked", () => {
  INBOX.newThread(K, 0);
  assert.equal(INBOX.Q.nt?.need, null);
  drawn();
  INBOX.set(K, { nt: null });
});
