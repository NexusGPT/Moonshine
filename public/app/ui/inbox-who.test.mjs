/* The Inbox in real mode names a conversation's person only by the id the conversation stored (`who`); a stored place alone
   (`person` with no `who`) names nobody. Invented people only.
   Run: node --test public/app/ui/inbox-who.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
function inbox(saved) {
  const win = {
    O01: () => ({ real: true, needs: [] }), O01LOGO: () => "", O01CLOCK: { todayIn: () => "10:00" },
    APPSERVICE: { networkHead: "The network", emailHead: "E-mail", searchHead: "The people search", networkName: "network account", emailName: "e-mail account" },
    AppStore: { get: (k, make) => (k === "x.inbox" ? saved : make()), save() {} },
  };
  vm.runInContext(fs.readFileSync(path.join(HERE, "screen-inbox.js"), "utf8"), vm.createContext({ window: win, document: { addEventListener() {} }, sessionStorage: { getItem: () => "", setItem() {} }, console }));
  return win.O01INBOX;
}
const K = { P: [{ id: "sample-1", name: "Wendel Tarrow" }, { id: "sample-2", name: "Orla Vennick" }], T: { members: [{ n: "Ilse Marvent" }] }, idx: () => 0 };
const entry = (o) => ({ unread: false, own: 0, status: "waiting", need: null, msgs: [{ by: "them", at: "2026-01-02T10:00:00Z", t: "Hello (invented)" }], ...o });

test("a conversation with a stored person id is named after that person, wherever the person stands", () => {
  const T = inbox({ c: { a: entry({ who: "id:sample-2", person: 0 }) } }).threads(K);
  assert.deepEqual(JSON.parse(JSON.stringify(T.map((t) => [t.id, t.name]))), [["a", "Orla Vennick"]]);
});

test("a conversation with only a stored place names nobody", () => {
  const T = inbox({ c: { a: entry({ person: 0 }), b: entry({ who: "id:sample-9", person: 1 }) } }).threads(K);
  assert.equal(T.length, 0);
});
