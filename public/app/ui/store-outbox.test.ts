/* The outbox of store.ts: a write made as the page leaves is kept in localStorage and crosses a reload; its entries end, are bounded,
   leave at sign-out, hold one copy, and only the answer of their own write removes them. No browser: each page is store.ts run in its
   own context, with stand-ins for localStorage, the start read, fetch and a server that gives documents back with the keys in the order
   jsonb uses. Invented people only.
   Run: node --test public/app/ui/store-outbox.test.ts   (STORE_FILE=<path> runs the same tests on another copy of store.ts) */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = scriptOf(process.env.STORE_FILE || path.join(HERE, "store.ts"));
const SHELL = fs.readFileSync(path.join(HERE, "shell.ts"), "utf8");
const KEY = "ui.invented",
  MIN = 60000;
const ADA = { userId: "u-invented-ada", email: "ada.lovelace@example.test" },
  BOB = { userId: "u-invented-bob", email: "bob.marsh@example.test" };

/* jsonb gives an object's keys back shorter first, then by their bytes */
const jsonb = x =>
  Array.isArray(x)
    ? x.map(jsonb)
    : x && typeof x === "object"
      ? Object.keys(x)
          .sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))
          .reduce((o, k) => ((o[k] = jsonb(x[k])), o), {})
      : x;

function storage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
    key: i => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    map: m
  };
}

type Doc = { items: { id: string; name: string }[]; t: string; n: number };
type Store = {
  get(k: string, d: Partial<Doc>): Doc;
  save(k: string): void;
  flush(): Promise<void>;
  clearOutbox(): void;
  storedItem(k: string, item: object): boolean;
};
type Ctx = { [k: string]: unknown; AppStore?: Store };
type Opts = { clock?: { now: number }; search?: string; me?: { userId: string | null; email: string } };
type Row = { value: { d: Doc }; at: string };
type Put = { key: string; body: { base?: string | null; value: { d: { t: string } } } };
type Held = { key: string; answer: () => void; fail: () => void };

type Server = {
  rows: Record<string, Row>;
  tick: number;
  puts: Put[];
  refuse: Record<string, number>;
  hold: boolean;
  held: Held[];
  set(key: string, value: unknown): void;
  apply(key: string, b: Put["body"]): [number, object];
  release(i?: number, drop?: boolean): void;
};

/* the server: rows { key: { value, at } }; refuse: key -> a status every PUT of it answers; hold: PUTs wait until released */
function server() {
  const S: Server = {
    rows: {},
    tick: 0,
    puts: [],
    refuse: {},
    hold: false,
    held: [],
    set(key, value) {
      S.rows[key] = { value: jsonb(JSON.parse(JSON.stringify(value))), at: "t" + ++S.tick };
    },
    apply(key, b) {
      if (S.refuse[key]) return [S.refuse[key], { error: { code: "refused" } }];
      const cur = S.rows[key];
      if ("base" in b && (cur ? cur.at : null) !== b.base)
        return [409, { error: { code: "conflict" }, current: cur || { value: null, at: null } }];
      S.set(key, b.value);
      return [200, { ok: true, key, at: S.rows[key].at }];
    },
    release(i = 0, drop = false) {
      const h = S.held.splice(i, 1)[0];
      if (drop) h.fail();
      else h.answer();
    }
  };
  return S;
}

const answer = ([status, body]) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => JSON.parse(JSON.stringify(body))
});
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
};

/* page(S, ls, opts): store.ts started in a new context; opts.me the signed-in person, opts.now the clock, opts.search the address */
function page(S: Server, ls, opts: Opts = {}) {
  const listeners: Record<string, ((e: object) => void)[]> = {},
    clock = opts.clock || { now: Date.now() };
  class PageDate extends Date {
    static now() {
      return clock.now;
    }
  }
  const ctx: Ctx = {
    console,
    URLSearchParams,
    JSON,
    Math,
    Promise,
    localStorage: ls,
    Date: PageDate,
    location: { search: opts.search || "", reload() {}, replace() {} },
    document: { body: null, addEventListener() {}, getElementById: () => null, querySelector: () => null },
    setTimeout: (f, ms) => (ms === 0 ? setImmediate(f) : 0),
    clearTimeout() {},
    addEventListener: (t, f) => (listeners[t] = listeners[t] || []).push(f),
    XMLHttpRequest: class {
      url = "";
      status = 0;
      responseText = "";
      open(m, url) {
        this.url = url;
      }
      send() {
        if (!/\/api\/v3\/boot/.test(this.url)) {
          this.status = 404;
          return;
        }
        const docs = {},
          at = {};
        for (const [k, r] of Object.entries(S.rows)) {
          docs[k] = JSON.parse(JSON.stringify(r.value));
          at[k] = r.at;
        }
        this.status = 200;
        this.responseText = JSON.stringify({ status: 200, docs, at, me: opts.me || ADA });
      }
    },
    fetch: (url, o) => {
      const key = decodeURIComponent(String(url).split("/state/")[1].split("?")[0]),
        b = JSON.parse(o.body);
      S.puts.push({ key, body: b });
      if (!S.hold) return Promise.resolve(answer(S.apply(key, b)));
      return new Promise((res, rej) =>
        S.held.push({ key, answer: () => res(answer(S.apply(key, b))), fail: () => rej(new Error("cut")) })
      );
    }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  const A = ctx.AppStore;
  assert.ok(A);
  return {
    A,
    ctx,
    clock,
    fire: t => (listeners[t] || []).forEach(f => f({})),
    leave: () => (listeners.pagehide || []).forEach(f => f({})),
    back: () => (listeners.pageshow || []).forEach(f => f({}))
  };
}

const box = (ls, scope?) => {
  const s = ls.getItem("app-store.outbox" + (scope ? "." + scope : ""));
  return s ? JSON.parse(s) : {};
};
const plainOf = v => JSON.parse(JSON.stringify(v));
const doc = txt => ({ items: [{ id: "a1", name: txt }] });

/* a page that read KEY, changed it, and left while the write was cut: its entry is in the outbox */
async function leftWith(S, ls, txt, opts = {}) {
  const p = page(S, ls, opts);
  const d = p.A.get(KEY, { items: [] });
  d.items = doc(txt).items;
  p.A.save(KEY);
  S.hold = true;
  p.leave();
  await settle();
  S.held.splice(0).forEach(h => h.fail());
  S.hold = false;
  await settle();
  return p;
}

test("a change written as the page leaves is shown and sent at the next start", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  await leftWith(S, ls, "Ada Lovelace, invented note");
  assert.equal(Object.keys(box(ls)).length, 1);
  const p = page(S, ls);
  assert.deepEqual(plainOf(p.A.get(KEY, { items: [] })), doc("Ada Lovelace, invented note"));
  await p.A.flush();
  await settle();
  assert.deepEqual(plainOf(S.rows[KEY].value.d), doc("Ada Lovelace, invented note"));
  assert.deepEqual(box(ls), {}, "the answered write removed its entry");
});

test("an entry the server moved on from is merged with what another person saved", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  await leftWith(S, ls, "Ada Lovelace, invented note");
  S.set(KEY, { v: 1, d: { items: [...doc("Ada Lovelace").items, { id: "b1", name: "Bob Marsh" }] } });
  const p = page(S, ls);
  p.A.get(KEY, { items: [] });
  await p.A.flush();
  await settle();
  assert.deepEqual(
    S.rows[KEY].value.d.items.map(x => x.name),
    ["Ada Lovelace, invented note", "Bob Marsh"]
  );
  assert.deepEqual(box(ls), {});
});

test("a page that leaves with a write on its way never replaces what another person saved", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  const p = page(S, ls),
    d = p.A.get(KEY, { items: [] });
  S.set(KEY, { v: 1, d: { items: [...doc("Ada Lovelace").items, { id: "b1", name: "Bob Marsh" }] } });
  d.items.push({ id: "c1", name: "Invented one" });
  p.A.save(KEY);
  S.hold = true;
  p.A.flush();
  await settle(); /* a write on its way, based on the version before Bob's */
  d.items.push({ id: "c2", name: "Invented two" });
  p.A.save(KEY);
  p.leave();
  await settle();
  S.held
    .splice(1)
    .forEach(h => void h.answer()); /* the leaving write arrives; the page is gone before any answer is read */
  await settle();
  assert.deepEqual(
    S.rows[KEY].value.d.items.map(x => x.name),
    ["Ada Lovelace", "Bob Marsh"]
  );
  S.hold = false;
  const q = page(S, ls);
  q.A.get(KEY, { items: [] });
  await q.A.flush();
  await settle();
  assert.deepEqual(
    S.rows[KEY].value.d.items.map(x => x.name),
    ["Ada Lovelace", "Bob Marsh", "Invented one", "Invented two"],
    "the next start adds what the page had"
  );
});

test("1: an entry the server refuses for good leaves (400, 403, 413, 426)", async () => {
  for (const status of [400, 403, 413, 426]) {
    const S = server(),
      ls = storage();
    S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
    await leftWith(S, ls, "Ada Lovelace, invented note");
    S.refuse[KEY] = status;
    const p = page(S, ls);
    p.A.get(KEY, { items: [] });
    p.A.flush();
    await settle();
    assert.deepEqual(box(ls), {}, "refused " + status + " at the resend");
    /* the write at pagehide refused for good: its entry leaves too */
    const S2 = server(),
      ls2 = storage();
    S2.set(KEY, { v: 1, d: doc("Ada Lovelace") });
    S2.refuse[KEY] = status;
    const q = page(S2, ls2);
    q.A.get(KEY, { items: [] }).items.push({ id: "a2", name: "Bob Marsh" });
    q.A.save(KEY);
    q.leave();
    await settle();
    assert.deepEqual(box(ls2), {}, "refused " + status + " at pagehide");
  }
});

test("1: an entry older than 15 minutes is not shown and leaves, any person's", async () => {
  const S = server(),
    ls = storage(),
    clock = { now: Date.now() };
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  await leftWith(S, ls, "Ada Lovelace, invented note", { clock });
  await leftWith(S, ls, "Bob Marsh, invented note", { clock, me: BOB, search: "" });
  clock.now += 16 * MIN;
  const p = page(S, ls, { clock });
  assert.deepEqual(plainOf(p.A.get(KEY, { items: [] })), doc("Ada Lovelace"));
  assert.deepEqual(box(ls), {});
});

test("2: at most 20 entries and 1,000,000 characters; the oldest leave first; a write too big for it still leaves", async () => {
  const S = server(),
    ls = storage(),
    clock = { now: Date.now() };
  for (let i = 0; i < 25; i++) S.set("ui.k" + i, { v: 1, d: { n: i } });
  const p = page(S, ls, { clock });
  S.hold = true;
  for (let i = 0; i < 25; i++) {
    clock.now += 1000;
    p.A.get("ui.k" + i, {}).n = i + 100;
    p.A.save("ui.k" + i);
    p.leave();
    await settle();
  }
  const b = box(ls);
  assert.equal(Object.keys(b).length, 20);
  assert.deepEqual(
    Object.keys(b).sort(),
    Array.from({ length: 20 }, (_, i) => "ui.k" + (i + 5)).sort(),
    "the five oldest left"
  );
  S.held.splice(0).forEach(h => h.fail());
  S.hold = false;
  await settle();

  const S2 = server(),
    ls2 = storage();
  S2.set("ui.big1", { v: 1, d: { t: "" } });
  S2.set("ui.big2", { v: 1, d: { t: "" } });
  S2.set("ui.huge", { v: 1, d: { t: "" } });
  const q = page(S2, ls2, { clock });
  S2.hold = true;
  clock.now += 1000;
  q.A.get("ui.big1", {}).t = "a".repeat(600000);
  q.A.save("ui.big1");
  q.leave();
  await settle();
  clock.now += 1000;
  q.A.get("ui.big2", {}).t = "b".repeat(600000);
  q.A.save("ui.big2");
  q.leave();
  await settle();
  assert.ok(ls2.getItem("app-store.outbox").length <= 1000000);
  assert.deepEqual(Object.keys(box(ls2)), ["ui.big2"], "the older big entry left");
  clock.now += 1000;
  q.A.get("ui.huge", {}).t = "c".repeat(1000001);
  q.A.save("ui.huge");
  q.leave();
  await settle();
  assert.ok(!("ui.huge" in box(ls2)), "an entry that does not fit is not kept");
  assert.ok(
    S2.puts.some(x => x.key === "ui.huge" && x.body.value.d.t.length === 1000001),
    "its write left all the same"
  );
  S2.held.splice(0).forEach(h => h.fail());
  S2.hold = false;
  await settle();
});

test("2: an entry holds one copy of what must be sent", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  const p = page(S, ls);
  const d = p.A.get(KEY, { items: [] });
  d.items[0].name = "Invented one";
  p.A.save(KEY);
  S.hold = true;
  p.A.flush();
  await settle(); /* a write on its way */
  d.items[0].name = "Invented two";
  p.A.save(KEY);
  p.leave();
  await settle();
  const raw = ls.getItem("app-store.outbox");
  assert.equal(raw.split("Invented").length - 1, 1, "one copy of the document at rest: " + raw);
  assert.match(raw, /Invented two/);
  S.held.splice(0).forEach(h => h.fail());
  S.hold = false;
  await settle();
});

test("3: sign-out clears the person's entries in every scope, keeps another person's, and keeps no more", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  await leftWith(S, ls, "Ada Lovelace, invented note");
  await leftWith(S, ls, "Ada Lovelace, scoped note", { search: "?store=invented-a" });
  ls.setItem(
    "app-store.outbox.invented-b",
    JSON.stringify({
      [KEY]: { n: 1, tab: "x", t: Date.now(), who: "u:" + BOB.userId, base: null, value: { v: 1, d: {} } }
    })
  );
  const p = page(S, ls);
  assert.equal(typeof p.A.clearOutbox, "function");
  const d = p.A.get(KEY, { items: [] });
  p.A.clearOutbox();
  assert.deepEqual(box(ls), {});
  assert.deepEqual(box(ls, "invented-a"), {});
  assert.equal(Object.keys(box(ls, "invented-b")).length, 1, "another person's entry stays");
  d.items.push({ id: "a3", name: "Invented after sign-out" });
  p.A.save(KEY);
  S.hold = true;
  p.leave();
  await settle();
  assert.deepEqual(box(ls), {}, "no entry after sign-out");
  S.held.splice(0).forEach(h => h.fail());
  S.hold = false;
  /* the sign-out of the shell clears the outbox before the page leaves */
  const so = SHELL.slice(
    SHELL.indexOf("async function signOut"),
    SHELL.indexOf('document.addEventListener("click"', SHELL.indexOf("async function signOut"))
  );
  assert.ok(
    /clearOutbox\(\)[\s\S]*location\.replace/.test(so),
    "shell.ts signOut calls AppStore.clearOutbox before it leaves"
  );
});

test("4: the answer of an older write removes neither the entry nor the body of a newer write", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  const p = page(S, ls);
  const d = p.A.get(KEY, { items: [] });
  d.items[0].name = "Invented one";
  p.A.save(KEY);
  S.hold = true;
  p.A.flush();
  await settle(); /* write 1 on its way */
  d.items[0].name = "Invented two";
  p.A.save(KEY);
  p.leave();
  await settle(); /* write 2 starts as the page leaves */
  assert.equal(S.held.length, 2);
  S.release(0);
  await settle(); /* write 1 answers ok */
  assert.equal(box(ls)[KEY] && box(ls)[KEY].value.d.items[0].name, "Invented two", "the entry of write 2 stays");
  p.back();
  p.leave();
  await settle(); /* the page comes back and leaves again: write 2 is still on its way */
  assert.equal(
    box(ls)[KEY] && box(ls)[KEY].value.d.items[0].name,
    "Invented two",
    "write 2 is still known as on its way"
  );
  S.release(0);
  await settle();
  assert.ok(box(ls)[KEY], "write 2 met write 1's version and was refused: its entry stays");
  S.hold = false;
  await p.A.flush();
  await settle();
  assert.equal(S.rows[KEY].value.d.items[0].name, "Invented two");
  assert.deepEqual(box(ls), {}, "the write that follows removes it");
});

test("5: an entry whose write on its way landed is read against the database's own key order", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: { zeta: 1, items: doc("Ada Lovelace").items } });
  const p = page(S, ls);
  const d = p.A.get(KEY, { items: [] });
  d.items[0].name = "Invented one";
  p.A.save(KEY);
  S.hold = true;
  p.A.flush();
  await settle(); /* write 1 on its way */
  d.items[0].name = "Invented two";
  p.A.save(KEY);
  p.leave();
  await settle(); /* write 2 as the page leaves */
  S.release(0);
  S.release(0, true);
  S.hold = false;
  await settle(); /* write 1 lands, write 2 dies with the page */
  assert.deepEqual(Object.keys(S.rows[KEY].value), ["d", "v"], "the database gives d before v");
  const q = page(S, ls);
  assert.equal(q.A.get(KEY, { items: [] }).items[0].name, "Invented two");
  await q.A.flush();
  await settle();
  assert.equal(S.rows[KEY].value.d.items[0].name, "Invented two");
});

test("6: the tag names the person as the server does: an e-mail in another case is the same person", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  await leftWith(S, ls, "Ada Lovelace, invented note", { me: { userId: null, email: "Ada.Lovelace@Example.test" } });
  const p = page(S, ls, { me: { userId: null, email: "ada.lovelace@example.test" } });
  assert.equal(p.A.get(KEY, { items: [] }).items[0].name, "Ada Lovelace, invented note");
});

test("6: an e-mail is never read as an id: a person whose id is another's e-mail does not get that entry", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  await leftWith(S, ls, "Ada Lovelace, invented note", { me: { userId: null, email: "ada.lovelace@example.test" } });
  const p = page(S, ls, { me: { userId: "ada.lovelace@example.test", email: "bob.marsh@example.test" } });
  assert.equal(p.A.get(KEY, { items: [] }).items[0].name, "Ada Lovelace");
});

test("6: two tabs share the outbox: a write of one tab never removes the entry of the other", async () => {
  const S = server(),
    ls = storage();
  S.set(KEY, { v: 1, d: doc("Ada Lovelace") });
  S.set("ui.other", { v: 1, d: { n: 0 } });
  const b = page(S, ls); /* tab B, open */
  await leftWith(S, ls, "Ada Lovelace, invented note"); /* tab A leaves with an entry */
  assert.equal(Object.keys(box(ls)).length, 1);
  const e = box(ls)[KEY];
  b.A.get(KEY, { items: [] }).items.push({ id: "b1", name: "Bob Marsh" });
  b.A.save(KEY);
  await b.A.flush();
  await settle(); /* tab B's write of that key, answered ok */
  assert.deepEqual(box(ls)[KEY], e, "tab A's entry stays, for the next start to judge");
  const c = page(S, ls); /* the next start: the key moved on, both changes are kept */
  c.A.get(KEY, { items: [] });
  await c.A.flush();
  await settle();
  assert.deepEqual(
    S.rows[KEY].value.d.items.map(x => x.name),
    ["Ada Lovelace, invented note", "Bob Marsh"]
  );
  assert.deepEqual(box(ls), {});
});

/* x.searches names a need by its place in x.needs */
test("7: a search is written after the list of needs it points into", async () => {
  const S = server(),
    p = page(S, storage());
  p.A.get("x.searches", { n: 0 }).n = 1;
  p.A.save("x.searches");
  p.A.get("x.needs", { n: 0 }).n = 1;
  p.A.save("x.needs");
  S.hold = true;
  p.A.flush();
  await settle();
  p.A.flush();
  await settle();
  assert.deepEqual(
    S.puts.map(x => x.key),
    ["x.needs"]
  );
  S.release();
  S.hold = false;
  await settle();
  await p.A.flush();
  await settle();
  assert.deepEqual(
    S.puts.map(x => x.key),
    ["x.needs", "x.searches"]
  );
});

test("7: a list of needs left behind another person's: what the database gave is told from what the page added", async () => {
  const S = server(),
    ls = storage(),
    theirs = { id: "s1", name: "Search of Bob", need: 1 },
    own = { id: "s2", name: "Search of Ada", need: 1 };
  S.set("x.needs", { v: 1, d: doc("Need one") });
  S.set("x.searches", { v: 1, d: { items: [theirs] } });
  const p = page(S, ls);
  p.A.get("x.needs", { items: [] }).items.push({ id: "a2", name: "Need of Ada" });
  p.A.get("x.searches", { items: [] }).items.push(own);
  p.A.save("x.needs");
  p.A.save("x.searches");
  S.hold = true;
  p.leave();
  await settle();
  for (const h of S.held.splice(0)) h.fail();
  S.hold = false;
  await settle();
  S.set("x.needs", { v: 1, d: { items: [...doc("Need one").items, { id: "b2", name: "Need of Bob" }] } });
  const q = page(S, ls);
  q.A.get("x.needs", { items: [] });
  q.A.get("x.searches", { items: [] });
  assert.equal(q.A.storedItem("x.searches", theirs), true);
  assert.equal(q.A.storedItem("x.searches", own), false);
  await q.A.flush();
  await settle();
  assert.equal(S.rows["x.needs"].value.d.items.length, 3);
  assert.equal(q.A.storedItem("x.searches", theirs), false, "once the lists are one, every place is a stored one");
});
