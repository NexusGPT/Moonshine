/* The Inbox in real mode names a conversation's person only by the id the conversation stored (`who`); a stored place alone
   (`person` with no `who`) names nobody. Invented people only.
   Run: node --test public/app/ui/inbox-who.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
function inbox(saved, fetch = undefined) {
  const win = {
    O01: () => ({ real: true, needs: [] }),
    O01LOGO: () => "",
    O01CLOCK: { todayIn: () => "10:00" },
    APPSERVICE: {
      networkHead: "The network",
      emailHead: "E-mail",
      searchHead: "The people search",
      networkName: "network account",
      emailName: "e-mail account"
    },
    AppStore: { get: (k, make) => (k === "x.inbox" ? saved : make()), save() {} }
  };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-inbox.js")),
    vm.createContext({
      window: win,
      document: { addEventListener() {} },
      sessionStorage: { getItem: () => "", setItem() {} },
      console,
      fetch
    })
  );
  return win.O01INBOX;
}
const K = {
  P: [
    { id: "sample-1", name: "Wendel Tarrow" },
    { id: "sample-2", name: "Orla Vennick" }
  ],
  T: { members: [{ n: "Ilse Marvent" }] },
  idx: () => 0
};
const entry = o => ({
  unread: false,
  own: 0,
  status: "waiting",
  need: null,
  msgs: [{ by: "them", at: "2026-01-02T10:00:00Z", t: "Hello (invented)" }],
  ...o
});

test("a conversation with a stored person id is named after that person, wherever the person stands", () => {
  const T = inbox({ c: { a: entry({ who: "id:sample-2", person: 0 }) } }).threads(K);
  assert.deepEqual(JSON.parse(JSON.stringify(T.map(t => [t.id, t.name]))), [["a", "Orla Vennick"]]);
});

test("a conversation with only a stored place names nobody", () => {
  const T = inbox({ c: { a: entry({ person: 0 }), b: entry({ who: "id:sample-9", person: 1 }) } }).threads(K);
  assert.equal(T.length, 0);
});

test("in real mode a conversation of the app's database (a reply the messaging connection brought in) shows under its person, with its last message", async () => {
  const items = [
    {
      kind: "thread",
      threadId: "thr-1",
      person: { id: "sample-2" },
      product: "LinkedIn",
      waiting: true,
      sample: false,
      ownedByMe: true,
      lastMessage: {
        text: "Yes, I am interested (invented)",
        at: "2026-01-02T10:00:00Z",
        direction: "in",
        sendMode: null
      }
    },
    {
      kind: "thread",
      threadId: "thr-2",
      person: { id: "not-on-the-page" },
      product: "LinkedIn",
      waiting: true,
      sample: false,
      lastMessage: null
    },
    {
      kind: "thread",
      threadId: "thr-3",
      person: { id: "sample-1" },
      product: "LinkedIn",
      waiting: true,
      sample: true,
      lastMessage: null
    }
  ];
  const asked = [],
    I = inbox({ c: {} }, async url => {
      asked.push(url);
      return { ok: true, json: async () => ({ data: { items } }) };
    });
  assert.equal(I.threads(K).length, 0, "nothing until the read answers");
  await new Promise(r => setTimeout(r, 0));
  const T = JSON.parse(JSON.stringify(I.threads(K)));
  assert.deepEqual(asked, ["/api/screens/inbox"], "asked once a page");
  assert.deepEqual(
    T.map(t => [t.id, t.name]),
    [["thr-1", "Orla Vennick"]],
    "only a person on the page, never a sample"
  );
  assert.equal(I.waiting(K), 1, "the person waits on an answer");
  assert.equal(T[0].mine, true, "the member's own conversation is theirs, as the server says");
});
