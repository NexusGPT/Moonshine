/* PUT /api/v3/state/x.sequences binds each sequence's owner on the server (state.mjs bindOwners): never the owner the page sent.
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
      return { rows: [] };
    },
  };
}
const ctxOf = (db, user, body) => ({ requestId: "test", twin: false, db, query: new URLSearchParams(), params: { key: "x.sequences" }, url: new URL("http://localhost/api/v3/state/x.sequences"),
  req: { method: "PUT", headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": user, "x-vibe-user-email": `${user}@example.test` } }, readJson: async () => body,
  json: (status, b) => { throw Object.assign(new Error("json " + status), { sent: { status, body: b } }); }, fail: (code, message) => { throw Object.assign(new Error(message), { code }); } });
const doc = (list) => ({ v: 1, d: { list, enrolled: {}, runs: {}, tests: [] } });
const owners = (db) => Object.fromEntries(db.doc("x.sequences").d.list.map((s) => [s.id, s.owner]));

test("member B saves a new sequence naming A as its owner: the stored owner is B", async () => {
  const db = dbOf({});
  await PUT.handler(ctxOf(db, "user-b", { value: doc([{ id: "s-new", owner: "user-a" }]), base: null, gen: M.MIN_GEN }));
  assert.deepEqual(owners(db), { "s-new": "user-b" });
});

test("member B changes the owner of A's sequence: it stays A; a sequence stored with no owner gets B", async () => {
  const db = dbOf({ "x.sequences": doc([{ id: "s-a", owner: "user-a" }, { id: "s-old" }]) });
  await PUT.handler(ctxOf(db, "user-b", { value: doc([{ id: "s-a", owner: "user-b" }, { id: "s-old", owner: "user-a" }, { id: "s-b" }]), base: "v0", gen: M.MIN_GEN }));
  assert.deepEqual(owners(db), { "s-a": "user-a", "s-old": "user-b", "s-b": "user-b" });
});

test("a save on another version than the one stored still writes nothing: 409", async () => {
  const db = dbOf({ "x.sequences": doc([{ id: "s-a", owner: "user-a" }]) });
  await assert.rejects(() => PUT.handler(ctxOf(db, "user-b", { value: doc([{ id: "s-a", owner: "user-b" }]), base: "v-older", gen: M.MIN_GEN })), (e) => e.sent?.status === 409);
  assert.deepEqual(owners(db), { "s-a": "user-a" });
});
