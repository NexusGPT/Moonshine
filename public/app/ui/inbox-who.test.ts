/* The Inbox in real mode names a conversation's person only by the id the conversation stored (`who`); a stored place alone
   (`person` with no `who`) names nobody. Invented people only.
   Run: node --test public/app/ui/inbox-who.test.ts */
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { messagesIn } from "./last-contact.ts";
import { channels } from "./inbox/channels.ts";
import { askNeed, askReply } from "./inbox/ask.ts";
import { dayOf, meansOf, sayings } from "./inbox/said.ts";
import { postReply, readMessages, readThreads } from "./inbox/server.ts";
import { sampleThreads } from "./inbox/sample.ts";
import { entryOf, joinPeople, madeAt, newest, placesOf, storedThreads, whoOf } from "./inbox/stored.ts";
import { tab } from "./inbox/tab.ts";
import { asleep, dayLabel, tomorrowAt9 } from "./inbox/times.ts";
import { colleagues, firstName, nameIn } from "./inbox-team.ts";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

const part = v => v;
const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
type Line = { id: string; [field: string]: unknown };
type Desk = {
  Q: { text: { [id: string]: string } };
  open(k: object, state: string): Line | undefined;
  go(k: object, id: string): void;
  done(k: object): void;
  reopen(k: object, t: Line): void;
  turnOf(t: Line): string;
  thread(id: string): Line;
  groups(k: object): { ts: Line[] }[];
  write(id: string, v: string): void;
  reading(): string;
  readAgain(k: object): void;
};
type Inbox = {
  threads(k: object): { name: string; [field: string]: unknown }[];
  waiting(k: object): number;
  waitingIds(k: object): string[];
};
/** @param saved the stored x.inbox */
function page(
  saved: object,
  fetch: ((url: string) => Promise<object>) | undefined = undefined,
  needs: { need: string; client: string; i: number }[] = [],
  memberId: string | undefined = undefined
) {
  const win: { [name: string]: unknown; O01INBOX?: Inbox; INBOX?: Desk } = {
    addEventListener() {},
    O01: () => ({ real: true, needs }),
    messagesIn,
    channels,
    colleagues,
    firstName,
    nameIn,
    askNeed,
    askReply,
    asleep,
    dayLabel,
    tomorrowAt9,
    dayOf,
    joinPeople,
    madeAt,
    entryOf,
    meansOf,
    newest,
    placesOf,
    postReply,
    readMessages,
    readThreads,
    sampleThreads,
    sayings,
    storedThreads,
    tab,
    whoOf,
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
  if (fetch) mock.method(globalThis, "fetch", fetch);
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
  assert.ok(win.O01INBOX && win.INBOX);
  return { list: win.O01INBOX, desk: win.INBOX };
}
const inbox = (...of: Parameters<typeof page>) => page(...of).list;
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
  mock.restoreAll();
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
  return JSON.parse(JSON.stringify({ ...I.threads(me)[0], badge: I.waiting(me), waits: I.waitingIds(me) }));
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
  assert.deepEqual([jodie.badge, ilse.badge], [1, 0], "the side bar counts only what waits on you");
  assert.deepEqual([jodie.waits, ilse.waits], [["a"], ["a"]], "the need still shows that the person waits");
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
  assert.equal(t.myTurn, t.wait, "one nobody holds waits on whoever looks, on the client page as in the Inbox");
  assert.deepEqual(writers(t), ["", "Someone on your team"]);
  assert.equal(JSON.stringify(saved), before);
});

const used = { ...K, redraw() {}, toast() {} };
/** a tab that keeps what it is given, as a browser does through a reload */
const keepTab = () => {
  const kept = new Map<string, string>();
  mock.method(tab, "get", (k: string) => kept.get(k) || "");
  mock.method(tab, "put", (k: string, v: string) => void kept.set(k, v));
};

test("a conversation marked done and reopened waits on the reader again at once", () => {
  const { desk } = page({ c: { a: entry({ who: "id:sample-2" }) } });
  desk.open(used, "");
  desk.go(used, "a");
  desk.done(used);
  assert.equal(desk.turnOf(desk.thread("a")), "cand");
  desk.reopen(used, desk.thread("a"));
  assert.equal(desk.turnOf(desk.thread("a")), "me");
});

test("a conversation marked done waits again when the person writes after it", () => {
  const doc: { c: { [id: string]: ReturnType<typeof entry> } } = { c: { a: entry({ who: "id:sample-2" }) } },
    { desk } = page(doc);
  desk.open(used, "");
  desk.go(used, "a");
  desk.done(used);
  assert.equal(desk.turnOf(desk.thread("a")), "cand");
  /* the page read again, first with nothing new, then with a later message */
  const again = () => {
    const other = page(doc).desk;
    other.open(used, "");
    return other.turnOf(other.thread("a"));
  };
  assert.equal(again(), "cand", "nothing new was written");
  doc.c.a.msgs.push({ by: "them", at: "2026-01-05T09:00:00Z", t: "One more question (invented)" });
  assert.equal(again(), "me");
});

test("the conversations that wait on nobody show the newest first", () => {
  const at = (who: string, day: string) =>
      entry({ who, status: "answered", msgs: [{ by: "them", at: `2026-01-${day}T10:00:00Z`, t: "Hello (invented)" }] }),
    { desk } = page({ c: { old: at("id:sample-1", "02"), recent: at("id:sample-2", "09") } });
  desk.open(used, "");
  assert.deepEqual(
    [...desk.groups(used)].map(g => g.ts[0].id),
    ["recent", "old"]
  );
});

test("a half-written reply and the open conversation come back after a reload, for the member who wrote it only", () => {
  keepTab();
  const load = (member: string) => page({ c: { a: entry({ who: "id:sample-2" }) } }, undefined, [], member).desk;
  mock.method(globalThis, "fetch", async () => Response.json({ data: { members: [] } }));
  const before = load("m-ilse");
  before.open(used, "loaded");
  before.go(used, "a");
  before.write("a", "Shall we say Thursday");
  before.open(used, "loaded");
  const after = load("m-ilse");
  assert.equal(after.open(used, "loaded")?.id, "a");
  assert.equal(after.Q.text.a, "Shall we say Thursday");
  const other = load("m-jodie");
  other.open(used, "loaded");
  assert.equal(other.Q.text.a, undefined);
  mock.restoreAll();
});

test("conversations that could not be read are said as such, and asked again on a press", async () => {
  let up = false;
  const { desk, list } = page({ c: {} }, async () => ({
    ok: up,
    status: 500,
    json: async () => ({
      data: { items: [{ kind: "thread", threadId: "t", person: { id: "sample-1" }, waiting: true }] }
    })
  }));
  const settled = () => new Promise(r => setTimeout(r, 0));
  desk.open(used, "");
  assert.equal(desk.reading(), "wait");
  await settled();
  assert.equal(desk.reading(), "fail");
  up = true;
  desk.readAgain(used);
  list.threads(used);
  await settled();
  mock.restoreAll();
  assert.equal(desk.reading(), "ok");
  assert.deepEqual(names(list.threads(used)), ["Wendel Tarrow"]);
});

test("a real answer pressed again after a refusal carries the same key; another text carries another", async () => {
  const keys: string[] = [];
  mock.method(globalThis, "fetch", async (_: string, o: { body: string }) => {
    keys.push(JSON.parse(o.body).key);
    return keys.length === 1
      ? Response.json({ error: { message: "Paused." } }, { status: 409 })
      : Response.json({ ok: true, changes: [{ after: "live" }] });
  });
  assert.deepEqual(await postReply("t", "Hello"), { refused: "Paused." });
  assert.deepEqual(await postReply("t", "Hello"), { went: "live" });
  await postReply("t", "Hello");
  mock.restoreAll();
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[1], keys[2], "a text that went is a new send when it is written again");
});

test("what a reply means, as the messaging service read it, shows until it is answered; a word it adds later shows nothing", () => {
  const read = (more: object) =>
    storedThreads(
      part({ P: K.P }),
      part({ needs: [] }),
      { c: {} },
      [
        {
          kind: "thread",
          threadId: "t",
          person: { id: "sample-1" },
          waiting: true,
          meaning: "later",
          lastMessage: { at: "2026-01-02T10:00:00Z", direction: "in", text: "Not now (invented)" },
          ...more
        }
      ],
      0,
      {}
    )[0];
  assert.equal(meansOf(read({})), "Open later");
  assert.equal(meansOf(read({ sent: [{ at: "2026-01-02T11:00:00Z", text: "Thank you (invented)" }] })), "");
  assert.equal(meansOf(read({ meaning: null })), "");
  assert.equal(meansOf(read({ meaning: "a-new-word" })), "");
});
