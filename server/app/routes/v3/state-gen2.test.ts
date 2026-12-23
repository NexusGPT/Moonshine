/* Generation 2 of the page's code. A page of generation 1 merges two kept lines of one found person into one when it saves "data" (the people
   and the found people's lines) and loses the second line's marks. So a save of "data" that names a generation below MIN_GEN is refused 426
   upgrade-required and writes nothing; the same save from generation 2 is written; a save that names no generation is read as before.
   The six keys guarded before refuse generation 1 too. store.js sends the route's MIN_GEN (the two change together).
   The handler runs against a stand-in database that records every statement (a refused save sends none), as state-gen.test.ts does.
   Run: node --test server/app/routes/v3/state-gen2.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as M from "./state.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUT = M.routes.find(r => r.method === "PUT");
function dbOf() {
  const calls: string[] = [];
  return {
    calls,
    transaction(fn) {
      return fn(this);
    },
    query: async sql => {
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
    query: new URLSearchParams({ scope: "gen2" }),
    params: { key },
    url: new URL("http://localhost/api/v3/state/" + key + "?scope=gen2"),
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
const DATA = {
  v: 2,
  d: {
    people: [
      { id: "invented-f1", pdl: true, xf: 1, o01st: { "1": 2 } },
      { id: "invented-f1", pdl: true, xf: 1, o01st: { "2": 3 } }
    ]
  }
};
const LIST = { v: "1.1", d: [{ client: "Invented Client", need: "Invented need" }] };

test("the route's MIN_GEN is 2 and store.js sends it (the two change together)", () => {
  assert.equal(M.MIN_GEN, 2);
  const m = fs
    .readFileSync(path.join(here, "..", "..", "..", "..", "public", "app", "ui", "store.js"), "utf8")
    .match(/const GEN = (\d+);/);
  assert.ok(m, "store.js holds const GEN");
  assert.equal(+m[1], M.MIN_GEN);
});
test('a page of generation 1 cannot save "data": 426 upgrade-required, nothing written', async () => {
  for (const base of [null, "2026-12-08 10:00:00+01"]) {
    const r = await put("data", { value: DATA, base, gen: 1 });
    assert.equal(r.status, 426, JSON.stringify(r));
    assert.equal(r.body.error.code, "upgrade-required");
    assert.equal(r.writes, 0);
  }
});
test('a page of generation 2 saves "data"; a save that names no generation is read as before', async () => {
  const r = await put("data", { value: DATA, base: null, gen: 2 });
  assert.equal(r.status, 200, JSON.stringify(r));
  assert.equal(r.writes, 1);
  const r2 = await put("data", { value: DATA, base: null });
  assert.equal(r2.status, 200, JSON.stringify(r2));
  assert.equal(r2.writes, 1);
});
for (const key of ["x.needs", "x.searches", "x.tasks", "x.inbox", "x.sequences", "ui.needpage"]) {
  test(`generation 1 cannot save ${key} either; generation 2 saves it`, async () => {
    const r = await put(key, { value: LIST, base: null, gen: 1 });
    assert.equal(r.status, 426, JSON.stringify(r));
    assert.equal(r.writes, 0);
    const r2 = await put(key, {
      value: key === "x.sequences" ? { v: 1, d: { list: [], enrolled: {}, runs: {}, tests: [] } } : LIST,
      base: null,
      gen: 2
    }); /* x.sequences: its own shape (state.ts putSequences) */
    assert.equal(r2.status, 200, JSON.stringify(r2));
    assert.equal(r2.writes, 1);
  });
}
