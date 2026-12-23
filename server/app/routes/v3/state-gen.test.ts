/* PUT /api/v3/state/:key of a guarded key (x.needs and the
   keys that point at needs by place: x.searches, x.tasks, x.inbox, x.sequences, ui.needpage) with a base and no gen, or a gen below MIN_GEN, is
   refused 426 upgrade-required and writes nothing; with gen it writes as before; other keys and PUTs without base are unchanged.
   The handler runs against a stand-in database that records every statement (a refused save sends none).
   Run: node --test server/app/routes/v3/state-gen.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "./state.ts";

const PUT = M.routes.find(r => r.method === "PUT");
function dbOf() {
  const calls: string[] = [];
  return {
    calls,
    transaction(fn) {
      return fn(this);
    },
    query: async (sql, params) => {
      calls.push(String(sql).replace(/\s+/g, " ").trim().slice(0, 40));
      return /returning/.test(sql) ? { rows: [{ at: "t1" }] } : { rows: [] };
    }
  };
}
function ctxOf(db, key, body) {
  return {
    requestId: "test",
    twin: false,
    db,
    query: new URLSearchParams({ scope: "gen" }),
    params: { key },
    url: new URL("http://localhost/api/v3/state/" + key + "?scope=gen"),
    req: {
      method: "PUT",
      headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-test", "x-vibe-user-email": "tester@example.test" }
    },
    readJson: async () => body,
    json: (status, b) => {
      throw Object.assign(new Error("json " + status), { sent: { status, body: b } });
    },
    fail: (code, message) => {
      throw Object.assign(new Error(message), { code });
    }
  };
}
async function put(key, body) {
  const db = dbOf();
  assert.ok(PUT);
  try {
    const r = await PUT.handler(ctxOf(db, key, body));
    return { status: 200, r, writes: db.calls.filter(c => /^(insert|update)/.test(c)).length };
  } catch (e) {
    return {
      status: e.sent ? e.sent.status : e.code,
      body: e.sent ? e.sent.body : null,
      writes: db.calls.filter(c => /^(insert|update)/.test(c)).length
    };
  }
}
const V = { v: "1.1", d: [{ client: "Invented Client", need: "Invented need" }] };
/* x.sequences is kept in its own shape (state.ts putSequences): its value is { v, d: { list, enrolled, runs, tests } } */
const valueOf = key => (key === "x.sequences" ? { v: 1, d: { list: [], enrolled: {}, runs: {}, tests: [] } } : V);

for (const key of ["x.needs", "x.searches", "x.tasks", "x.inbox", "x.sequences", "ui.needpage"]) {
  test(`a page of the code of before (base, no gen) cannot save ${key}: 426 upgrade-required, nothing written`, async () => {
    for (const base of [null, "2026-12-08 10:00:00+01"]) {
      const r = await put(key, { value: V, base });
      assert.equal(r.status, 426, JSON.stringify(r));
      assert.equal(r.body.error.code, "upgrade-required");
      assert.equal(r.writes, 0);
    }
  });
  test(`an older generation (gen 0) cannot save ${key} either`, async () => {
    const r = await put(key, { value: V, base: null, gen: 0 });
    assert.equal(r.status, 426);
    assert.equal(r.writes, 0);
  });
  test(`a page of the new code (gen ${M.MIN_GEN}) saves ${key} as before`, async () => {
    const r = await put(key, { value: valueOf(key), base: null, gen: M.MIN_GEN });
    assert.equal(r.status, 200, JSON.stringify(r));
    assert.ok(r.r && "ok" in r.r);
    assert.equal(r.r.ok, true);
    assert.equal(r.writes, 1);
  });
}
test("a key that holds no pointer to a need (data) is saved by any page, as before", async () => {
  const r = await put("data", { value: { v: 2, d: {} }, base: null });
  assert.equal(r.status, 200);
  assert.equal(r.writes, 1);
});
test("a PUT with no base (a writer older than the two-writers change) keeps last-writer-wins, as before", async () => {
  const r = await put("x.needs", { value: V });
  assert.equal(r.status, 200);
  assert.equal(r.writes, 1);
});
test("refuseOld is the one rule: guarded keys only, base present, gen missing or below MIN_GEN", () => {
  assert.equal(M.refuseOld("x.needs", { base: null }), true);
  assert.equal(M.refuseOld("x.needs", { base: null, gen: M.MIN_GEN }), false);
  assert.equal(M.refuseOld("x.needs", {}), false);
  assert.equal(M.refuseOld("data", { base: null }), false);
  assert.equal(M.refuseOld("x.found.0", { base: null }), false);
});
