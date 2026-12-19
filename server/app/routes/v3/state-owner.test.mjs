/* PUT /api/v3/state/x.sequences keeps the sequences on the server (state.mjs keepSequences): each sequence's owner is the person who
   last changed what it sends, never the owner the page sent, and no save takes away or changes a record of the sequences job.
   The handler runs against a stand-in database that keeps app_state in memory, with its version check. Invented data only.
   Run: node --test server/app/routes/v3/state-owner.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "./state.mjs";

const PUT = M.routes.find((r) => r.method === "PUT");
function dbOf(docs) {
  const rows = new Map(Object.entries(docs).map(([k, value]) => [k, { value, at: "v0" }]));
  let n = 0;
  return {
    doc: (k) => rows.get(k)?.value,
    async query(sql, p = []) {
      const s = String(sql).replace(/\s+/g, " ").trim();
      if (/^select value(, updated_at::text as at)? from app_state where key = \$1/.test(s)) return { rows: rows.has(p[0]) ? [structuredClone(rows.get(p[0]))] : [] };
      if (/^update app_state set value = \$2::jsonb/.test(s)) {
        if (rows.get(p[0])?.at !== p[3]) return { rows: [] };
        rows.set(p[0], { value: JSON.parse(p[1]), at: `v${++n}` });
        return { rows: [{ at: `v${n}` }] };
      }
      if (/^insert into app_state .* do nothing/.test(s)) { if (rows.has(p[0])) return { rows: [] }; rows.set(p[0], { value: JSON.parse(p[1]), at: `v${++n}` }); return { rows: [{ at: `v${n}` }] }; }
      if (/^insert into app_state .* do update/.test(s)) { rows.set(p[0], { value: JSON.parse(p[1]), at: `v${++n}` }); return { rows: [{ at: `v${n}` }] }; }
      return { rows: [] };
    },
  };
}
const ctxOf = (db, user, body) => ({ requestId: "test", twin: false, db, query: new URLSearchParams(), params: { key: "x.sequences" }, url: new URL("http://localhost/api/v3/state/x.sequences"),
  req: { method: "PUT", headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": user, "x-vibe-user-email": `${user}@example.test` } }, readJson: async () => body,
  json: (status, b) => { throw Object.assign(new Error("json " + status), { sent: { status, body: b } }); }, fail: (code, message) => { throw Object.assign(new Error(message), { code }); } });
const doc = (list, runs = {}, enrolled = {}) => ({ v: 1, d: { list, enrolled, runs, tests: [] } });
const STEPS = [{ ch: "out", d: 0, b: "Hello {first}." }];
const owners = (db) => Object.fromEntries(db.doc("x.sequences").d.list.map((s) => [s.id, s.owner]));

test("member B saves a new sequence naming A as its owner: the stored owner is B", async () => {
  const db = dbOf({});
  await PUT.handler(ctxOf(db, "user-b", { value: doc([{ id: "s-new", owner: "user-a" }]), base: null, gen: M.MIN_GEN }));
  assert.deepEqual(owners(db), { "s-new": "user-b" });
});

test("member B writes another owner on A's sequence and on one with no owner, changing nothing they send: both stay as stored", async () => {
  const db = dbOf({ "x.sequences": doc([{ id: "s-a", owner: "user-a", steps: STEPS }, { id: "s-old", steps: STEPS }]) });
  await PUT.handler(ctxOf(db, "user-b", { value: doc([{ id: "s-a", owner: "user-b", steps: STEPS }, { id: "s-old", owner: "user-b", steps: STEPS }, { id: "s-b", steps: STEPS }]), base: "v0", gen: M.MIN_GEN }));
  assert.deepEqual(owners(db), { "s-a": "user-a", "s-old": null, "s-b": "user-b" });
});

test("member B changes what A's sequence sends (a text, its people): B becomes its owner; a sequence with no owner gets one only when it is changed", async () => {
  const db = dbOf({ "x.sequences": doc([{ id: "s-a", owner: "user-a", steps: STEPS }, { id: "s-p", owner: "user-a", steps: STEPS }, { id: "s-old", steps: STEPS }]) });
  const text = [{ ...STEPS[0], b: "Hello {first}, from B." }];
  await PUT.handler(ctxOf(db, "user-b", { value: doc([{ id: "s-a", steps: text }, { id: "s-p", steps: STEPS }, { id: "s-old", steps: text }], {}, { "s-p": ["p-1"] }), base: "v0", gen: M.MIN_GEN }));
  assert.deepEqual(owners(db), { "s-a": "user-b", "s-p": "user-b", "s-old": "user-b" });
});

test("a save of an older copy, without base, that drops or rewinds the job's records: every stored record stays", async () => {
  const sent = { ch: "out", at: "12:03", on: "2026-12-09T11:03:00.000Z", by: "timer", dry: false };
  const db = dbOf({ "x.sequences": doc([{ id: "s-a", owner: "user-a", steps: STEPS }], { "s-a": { "p-1": { steps: { 0: sent }, held: "the person replied", stopped: true } } }) });
  await PUT.handler(ctxOf(db, "user-a", { value: doc([{ id: "s-a", steps: STEPS }], { "s-a": { "p-1": { steps: { 0: { ...sent, dry: true } } }, "p-2": { steps: {}, stopped: true } } }) }));
  assert.deepEqual(db.doc("x.sequences").d.runs, { "s-a": { "p-1": { steps: { 0: sent }, held: "the person replied", stopped: true }, "p-2": { steps: {}, stopped: true } } });
});

test("a save on another version than the one stored still writes nothing: 409", async () => {
  const db = dbOf({ "x.sequences": doc([{ id: "s-a", owner: "user-a" }]) });
  await assert.rejects(() => PUT.handler(ctxOf(db, "user-b", { value: doc([{ id: "s-a", owner: "user-b" }]), base: "v-older", gen: M.MIN_GEN })), (e) => e.sent?.status === 409);
  assert.deepEqual(owners(db), { "s-a": "user-a" });
});

test("ids that reach an object's prototype (__proto__, constructor, prototype) are left alone: nothing pollutes, the other records merge", async () => {
  const stored = JSON.parse(`{"v":1,"d":{"list":[{"id":"s-a","owner":"user-a","steps":[]}],"enrolled":{},"tests":[],"runs":{
    "__proto__":{"p-x":{"held":"polluted"}},
    "s-a":{"__proto__":{"held":"polluted"},"constructor":{"held":"polluted"},"prototype":{"held":"polluted"},
      "p-1":{"steps":{"0":{"ch":"out","on":"2026-12-09T11:03:00.000Z","dry":false,"by":"timer","extra":"dropped"}},"held":"kept","polluted":"dropped"}}}}}`);
  const db = dbOf({ "x.sequences": stored });
  await PUT.handler(ctxOf(db, "user-a", { value: JSON.parse(`{"v":1,"d":{"list":[{"id":"__proto__","steps":[]},{"id":"s-a","steps":[]}],"enrolled":{},"runs":{},"tests":[]}}`), base: "v0", gen: M.MIN_GEN }));
  assert.equal(Object.prototype["p-x"], undefined);
  assert.equal(({}).held, undefined);
  assert.deepEqual(db.doc("x.sequences").d.runs["s-a"]["p-1"], { steps: { 0: { ch: "out", on: "2026-12-09T11:03:00.000Z", dry: false, by: "timer" } }, held: "kept" });
  assert.equal(Object.hasOwn(db.doc("x.sequences").d.runs["s-a"], "constructor"), false);
});
