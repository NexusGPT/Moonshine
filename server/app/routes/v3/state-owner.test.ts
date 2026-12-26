/* PUT /api/v3/state/x.sequences keeps the sequences on the server (state.ts keepSequences, putSequences): each sequence's owner is
   the person who last changed what it sends (its steps, rules, state or need; never its people), never the owner the page sent, and the runs are the sequences job's: a page can
   only stop a person. The stored version is read under a row lock, in the transaction of the write.
   The handler runs against a stand-in database that keeps app_state in memory, with its version check. Invented data only.
   Run: node --test server/app/routes/v3/state-owner.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "./state.ts";
import type { SequencesDoc } from "../../schedule/stored-docs.ts";

const PUT = M.routes.find(r => r.method === "PUT");
assert.ok(PUT);
type Doc = { v: number; d: SequencesDoc };
const isDoc = (x: unknown): x is Doc => typeof x === "object" && x !== null;
function dbOf(docs) {
  const rows = new Map(Object.entries(docs).map(([k, value]) => [k, { value, at: "v0" }]));
  let n = 0;
  let tx: string[] | null = null;
  const txs: string[][] = [];
  const db = {
    doc: (k: string) => {
      const value = rows.get(k)?.value;
      assert.ok(isDoc(value));
      return value;
    },
    txs,
    async transaction(fn) {
      tx = [];
      db.txs.push(tx);
      try {
        return await fn({ query: db.query });
      } finally {
        tx = null;
      }
    },
    async query(sql, p = []) {
      const s = String(sql).replace(/\s+/g, " ").trim();
      if (tx) tx.push(s);
      if (/^select value(, updated_at::text as at)? from app_state where key = \$1/.test(s))
        return { rows: rows.has(p[0]) ? [structuredClone(rows.get(p[0]))] : [] };
      if (/^update app_state set value = \$2::jsonb/.test(s)) {
        if (p.length > 3 && rows.get(p[0])?.at !== p[3]) return { rows: [] };
        rows.set(p[0], { value: JSON.parse(p[1]), at: `v${++n}` });
        return { rows: [{ at: `v${n}` }] };
      }
      if (/^insert into app_state .* do nothing/.test(s)) {
        if (rows.has(p[0])) return { rows: [] };
        rows.set(p[0], { value: JSON.parse(p[1]), at: `v${++n}` });
        return { rows: [{ at: `v${n}` }] };
      }
      if (/^insert into app_state .* do update/.test(s)) {
        rows.set(p[0], { value: JSON.parse(p[1]), at: `v${++n}` });
        return { rows: [{ at: `v${n}` }] };
      }
      return { rows: [] };
    }
  };
  return db;
}
const ctxOf = (db, user, body) => ({
  requestId: "test",
  twin: false,
  db,
  query: new URLSearchParams(),
  params: { key: "x.sequences" },
  url: new URL("http://localhost/api/v3/state/x.sequences"),
  req: {
    method: "PUT",
    headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": user, "x-vibe-user-email": `${user}@example.test` }
  },
  readJson: async () => body,
  json: (status, b) => {
    throw Object.assign(new Error("json " + status), { sent: { status, body: b } });
  },
  fail: (code, message) => {
    throw Object.assign(new Error(message), { code });
  }
});
const doc = (list, runs = {}, enrolled = {}) => ({ v: 1, d: { list, enrolled, runs, tests: [] } });
const STEPS = [{ ch: "out", d: 0, b: "Hello {first}." }];
const owners = db => Object.fromEntries(db.doc("x.sequences").d.list.map(s => [s.id, s.owner]));

test("member B saves a new sequence naming A as its owner: the stored owner is B", async () => {
  const db = dbOf({});
  await PUT.handler(
    ctxOf(db, "user-b", { value: doc([{ id: "s-new", owner: "user-a" }]), base: null, gen: M.MIN_GEN })
  );
  assert.deepEqual(owners(db), { "s-new": "user-b" });
});

test("member B writes another owner on A's sequence and on one with no owner, changing nothing they send: both stay as stored", async () => {
  const db = dbOf({
    "x.sequences": doc([
      { id: "s-a", owner: "user-a", steps: STEPS },
      { id: "s-old", steps: STEPS }
    ])
  });
  await PUT.handler(
    ctxOf(db, "user-b", {
      value: doc([
        { id: "s-a", owner: "user-b", steps: STEPS },
        { id: "s-old", owner: "user-b", steps: STEPS },
        { id: "s-b", steps: STEPS }
      ]),
      base: "v0",
      gen: M.MIN_GEN
    })
  );
  assert.deepEqual(owners(db), { "s-a": "user-a", "s-old": null, "s-b": "user-b" });
});

test("member B changes what A's sequence sends (a text): B becomes its owner; a sequence with no owner gets one only when it is changed", async () => {
  const db = dbOf({
    "x.sequences": doc([
      { id: "s-a", owner: "user-a", steps: STEPS },
      { id: "s-old", steps: STEPS }
    ])
  });
  const text = [{ ...STEPS[0], b: "Hello {first}, from B." }];
  await PUT.handler(
    ctxOf(db, "user-b", {
      value: doc([
        { id: "s-a", steps: text },
        { id: "s-old", steps: text }
      ]),
      base: "v0",
      gen: M.MIN_GEN
    })
  );
  assert.deepEqual(owners(db), { "s-a": "user-b", "s-old": "user-b" });
});

test("member B adds or takes out people of A's sequence (the page's count of them with it): A stays its owner, so its steps keep going from A's accounts", async () => {
  const db = dbOf({
    "x.sequences": doc(
      [
        { id: "s-p", owner: "user-a", state: "active", steps: STEPS, people: 1 },
        { id: "s-q", owner: "user-a", state: "active", steps: STEPS, people: 2 }
      ],
      {},
      { "s-p": ["p-1"], "s-q": ["p-1", "p-2"] }
    )
  });
  await PUT.handler(
    ctxOf(db, "user-b", {
      value: doc(
        [
          { id: "s-p", state: "active", steps: STEPS, people: 3 },
          { id: "s-q", state: "active", steps: STEPS, people: 1 }
        ],
        {},
        { "s-p": ["p-1", "p-2", "p-3"], "s-q": ["p-2"] }
      ),
      base: "v0",
      gen: M.MIN_GEN
    })
  );
  assert.deepEqual(owners(db), { "s-p": "user-a", "s-q": "user-a" });
});

test("member B changes a rule (approval) or the need of A's sequence: B becomes its owner; a pause, its name (no person written to reads it) or an older sent count is no change", async () => {
  const db = dbOf({
    "x.sequences": doc([
      { id: "s-r", owner: "user-a", steps: STEPS, rules: [true, true, true, false], sent: 4 },
      { id: "s-s", owner: "user-a", state: "active", steps: STEPS },
      { id: "s-d", owner: "user-a", needId: "n-1", steps: STEPS },
      { id: "s-n", owner: "user-a", name: "Planners", steps: STEPS },
      { id: "s-c", owner: "user-a", steps: STEPS, sent: 4 }
    ])
  });
  await PUT.handler(
    ctxOf(db, "user-b", {
      value: doc([
        { id: "s-r", steps: STEPS, rules: [true, true, true, true], sent: 4 },
        { id: "s-s", state: "paused", steps: STEPS },
        { id: "s-d", needId: "n-2", steps: STEPS },
        { id: "s-n", name: "Planners B", steps: STEPS },
        { sent: 1, steps: STEPS, id: "s-c" }
      ]),
      base: "v0",
      gen: M.MIN_GEN
    })
  );
  assert.deepEqual(owners(db), { "s-r": "user-b", "s-s": "user-a", "s-d": "user-b", "s-n": "user-a", "s-c": "user-a" });
});

test("member B pauses and resumes A's sequence: A stays its owner; B who starts A's draft becomes it; A who starts one again takes back the campaign it started", async () => {
  const save = async (stored: object, page: object, writer: string, runs = {}) => {
    const db = dbOf({ "x.sequences": doc([{ id: "s-a", steps: STEPS, ...stored }], runs) });
    await PUT.handler(
      ctxOf(db, writer, { value: doc([{ id: "s-a", steps: STEPS, ...page }]), base: "v0", gen: M.MIN_GEN })
    );
    return owners(db)["s-a"];
  };
  const mine = { owner: "user-a" },
    campaign = { "s-a": { "@campaign": { campaign: "cmp_1", owner: "user-a" } } };
  assert.equal(await save({ ...mine, state: "active" }, { state: "paused" }, "user-b"), "user-a");
  assert.equal(await save({ ...mine, state: "paused" }, { state: "active" }, "user-b"), "user-a");
  assert.equal(await save({ ...mine, state: "paused" }, { state: "archived" }, "user-b"), "user-a");
  assert.equal(await save({ ...mine, state: "draft" }, { state: "active" }, "user-b"), "user-b");
  assert.equal(await save({ owner: "user-b", state: "paused" }, { state: "active" }, "user-a", campaign), "user-a");
  assert.equal(await save({ owner: "user-b", state: "paused" }, { state: "active" }, "user-c", campaign), "user-b");
});

test("the runs are the job's: a page's runs are dropped, even an older copy saved without base; a page can only stop a person", async () => {
  const sent = {
    ch: "out",
    at: "12:03",
    on: "2026-12-09T11:03:00.000Z",
    by: "timer",
    dry: false,
    channel: "email",
    to: "inv1@example.test",
    account: "acc-ol-1"
  };
  const stored = {
    "s-a": {
      "p-1": { steps: { 0: sent }, held: "the person replied", stopped: "replied" },
      "p-3": {
        steps: {
          0: {
            ch: "out",
            at: "12:03",
            on: "2026-12-10T11:03:00.000Z",
            by: "timer",
            channel: "email",
            to: "inv3@example.test",
            account: "acc-ol-1"
          }
        }
      }
    }
  }; /* p-3: a claim whose answer is not written yet */
  const db = dbOf({ "x.sequences": doc([{ id: "s-a", owner: "user-a", steps: STEPS }], structuredClone(stored)) });
  const forged = {
    steps: { 0: { ...sent, to: "probe@example.test", account: "acc-other" }, 1: { ...sent } },
    accepted: true
  };
  await PUT.handler(
    ctxOf(db, "user-a", {
      value: doc([{ id: "s-a", steps: STEPS }], {
        "s-a": {
          "p-1": { steps: {}, stopped: true },
          "p-2": { steps: {}, stopped: true },
          "p-3": forged,
          "p-4": forged
        }
      })
    })
  );
  assert.deepEqual(
    db.doc("x.sequences").d.runs,
    { "s-a": { ...stored["s-a"], "p-2": { steps: {}, stopped: true } } },
    "the job's claim of p-3 stays; p-1 stays stopped on its reply; p-2 is stopped by the page; nothing forged"
  );
  assert.ok(
    db.txs.some(t => /for update/.test(t[0]) && t.some(x => /^update app_state/.test(x))),
    "read under a row lock, written in the same transaction"
  );
});

test("a save on another version than the one stored still writes nothing: 409", async () => {
  const db = dbOf({ "x.sequences": doc([{ id: "s-a", owner: "user-a" }]) });
  await assert.rejects(
    () =>
      PUT.handler(
        ctxOf(db, "user-b", { value: doc([{ id: "s-a", owner: "user-b" }]), base: "v-older", gen: M.MIN_GEN })
      ),
    (e: { sent?: { status?: number } }) => e.sent?.status === 409
  );
  assert.deepEqual(owners(db), { "s-a": "user-a" });
});

test("ids an object answers to through its prototype (__proto__, constructor, toString) are left alone: nothing pollutes", async () => {
  const db = dbOf({
    "x.sequences": doc([{ id: "s-a", owner: "user-a", steps: [] }], { "s-a": { "p-1": { steps: {} } } })
  });
  const page =
    JSON.parse(`{"v":1,"d":{"list":[{"id":"__proto__","steps":[]},{"id":"toString","steps":[]},{"id":"s-a","steps":[]}],"enrolled":{},"tests":[],"runs":{
    "__proto__":{"p-x":{"stopped":true}},"toString":{"p-x":{"stopped":true}},"s-a":{"__proto__":{"stopped":true},"constructor":{"stopped":true},"toString":{"stopped":true},"p-1":{"stopped":true}}}}}`);
  await PUT.handler(ctxOf(db, "user-a", { value: page, base: "v0", gen: M.MIN_GEN }));
  assert.equal(Object.prototype["p-x"], undefined);
  assert.equal("stopped" in Object.prototype, false);
  assert.equal(Object.prototype.toString["stopped"], undefined);
  assert.deepEqual(db.doc("x.sequences").d.runs, { "s-a": { "p-1": { steps: {}, stopped: true } } });
  assert.deepEqual(
    db.doc("x.sequences").d.list.map(s => [s.id, s.owner ?? null]),
    [
      ["__proto__", null],
      ["toString", null],
      ["s-a", "user-a"]
    ]
  );
});

test("a document not in the shape of x.sequences ({ v, d: { list, enrolled, runs, tests } }) is refused, so its runs can never be lost", async () => {
  const db = dbOf({
    "x.sequences": doc([{ id: "s-a", owner: "user-a", steps: STEPS }], {
      "s-a": { "p-1": { steps: { 0: { dry: false } } } }
    })
  });
  for (const value of [
    { v: 1, d: [] },
    { v: 1, d: { list: {} } },
    { v: 1, d: { list: [], runs: [] } },
    [],
    { list: [] }
  ]) {
    await assert.rejects(
      () => PUT.handler(ctxOf(db, "user-a", { value, base: "v0", gen: M.MIN_GEN })),
      (e: { code?: string }) => e.code === "invalid",
      JSON.stringify(value)
    );
  }
  assert.deepEqual(db.doc("x.sequences").d.runs, { "s-a": { "p-1": { steps: { 0: { dry: false } } } } });
});
