/* The Inbox in real mode names a conversation's person only by the id the conversation stored (`who`); a stored place alone
   (`person` with no `who`) names nobody. Invented people only.
   Run: node --test public/app/ui/inbox-who.test.ts */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { messagesIn } from "./last-contact.ts";
import { dayWords } from "./need-dates.ts";
import { colleagues, firstName, nameIn } from "./inbox-team.ts";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
type Inbox = { threads(k: object): { name: string; [field: string]: unknown }[]; waiting(k: object): number };
/** @param saved the stored x.inbox */
function inbox(
  saved: object,
  fetch: ((url: string) => Promise<object>) | undefined = undefined,
  needs: { need: string; client: string; i: number }[] = [],
  memberId: string | undefined = undefined
) {
  const win: { [name: string]: unknown; O01INBOX?: Inbox } = {
    addEventListener() {},
    O01: () => ({ real: true, needs }),
    O01LOGO: () => "",
    messagesIn,
    colleagues,
    dayWords,
    firstName,
    nameIn,
    O01CLOCK: { todayIn: () => "10:00" },
    APPSERVICE: {
      networkHead: "The network",
      emailHead: "E-mail",
      searchHead: "The people search",
      networkName: "network account",
      emailName: "e-mail account"
    },
    AppStore: {
      get: (k: string, make: () => unknown) => (k === "x.inbox" ? saved : make()),
      save() {},
      me: () => ({ memberId })
    }
  };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-inbox.ts")),
    vm.createContext({
      window: win,
      document: { addEventListener() {} },
      sessionStorage: { getItem: () => "", setItem() {} },
      console,
      fetch
    })
  );
  assert.ok(win.O01INBOX);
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
const entry = (o: object) => ({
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
  const asked: string[] = [],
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

/* a thread a person started on the page (`made`) stores the id of the person it is with, the mode and the need's place */
const started = (made: object, conversation = {}) => ({
  c: { "nt-1": entry({ msgs: [], ...conversation }) },
  made: [{ id: "nt-1", p: 0, ch: "ol", need: 0, ...made }]
});
const names = (T: { name: string }[]) => Array.from(T, t => t.name);

test("a started thread shows under the person whose id it stored, in any order of the people", () => {
  const saved = () => started({ who: "id:sample-2", mode: "real" });
  assert.deepEqual(names(inbox(saved()).threads(K)), ["Orla Vennick"]);
  assert.deepEqual(names(inbox(saved()).threads({ ...K, P: [...K.P].reverse() })), ["Orla Vennick"]);
  assert.equal(inbox(saved()).waiting(K), 1);
});

test("a started thread whose person is gone, that stored a place only, or that the sample page started shows nowhere and waits for nobody", () => {
  for (const [why, made] of Object.entries({
    gone: { who: "id:sample-9", mode: "real" },
    "a place only": {},
    "of the sample": { who: "id:sample-2", mode: "sample" }
  })) {
    const saved = started(made),
      before = JSON.stringify(saved),
      I = inbox(saved);
    assert.equal(I.threads(K).length, 0, why);
    assert.equal(I.waiting(K), 0, why);
    assert.equal(JSON.stringify(saved), before, `${why}: the stored document stays as it is`);
  }
});

test("a started thread whose need is gone shows with no need, never under another one", () => {
  const needs = [{ need: "Data engineer", client: "Brivane Group", i: 0 }];
  const at = (place: number) =>
    inbox(started({ who: "id:sample-2", mode: "real", need: place }, { need: place }), undefined, needs).threads(K)[0]
      .need;
  assert.equal(at(0), 0);
  assert.equal(at(9), null);
});

/* two members of one team read the same stored document (invented) */
const TEAM = [
  { memberId: "m-ilse", name: "Ilse Marvent", access: "active" },
  { memberId: "m-jodie", name: "Jodie Varn", access: "active" }
];
const readBy = async (saved: object, memberId: string) => {
  mock.method(globalThis, "fetch", async () => Response.json({ data: { members: TEAM } }));
  const I = inbox(saved, undefined, [], memberId),
    me = { ...K, T: { members: [{ n: TEAM.find(m => m.memberId === memberId)?.name }] } };
  I.threads(me);
  await new Promise(r => setTimeout(r, 20));
  mock.restoreAll();
  return JSON.parse(JSON.stringify(I.threads(me)))[0];
};
const writers = (t: { messages: { by: string }[] }) => t.messages.map(m => m.by);

test("a conversation one member holds is theirs alone, and each member sees who wrote each message", async () => {
  const saved = {
    c: {
      a: entry({
        who: "id:sample-2",
        own: "m-jodie",
        msgs: [
          { by: "m-ilse", at: "2026-01-02T09:00:00Z", t: "Open to a call? (invented)" },
          { by: "them", at: "2026-01-02T10:00:00Z", t: "Yes (invented)" }
        ],
        replies: [{ t: "Thursday? (invented)", ch: "li", day: "Today", note: "", by: "m-jodie" }]
      })
    }
  };
  const jodie = await readBy(saved, "m-jodie"),
    ilse = await readBy(saved, "m-ilse");
  assert.deepEqual([jodie.mine, ilse.mine], [true, false]);
  assert.deepEqual(writers(jodie), ["Ilse", "", "You"]);
  assert.deepEqual(writers(ilse), ["You", "", "Jodie"]);
});

test("what an older page stored by place names nobody, is nobody's own, and stays stored as it was", async () => {
  const saved = {
      c: {
        a: entry({ who: "id:sample-2", own: 0, replies: [{ t: "Hi (invented)", ch: "li", day: "Today", note: "" }] })
      }
    },
    before = JSON.stringify(saved),
    t = await readBy(saved, "m-ilse");
  assert.equal(t.mine, false);
  assert.deepEqual(writers(t), ["", "Someone on your team"]);
  assert.equal(JSON.stringify(saved), before);
});
