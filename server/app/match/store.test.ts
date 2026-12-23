// environment, the memory guard, one index and one build per process. No database: fake database objects answer the version statement.
import test from "node:test";
import assert from "node:assert/strict";
import { settingsFrom, memoryLimit, memoryCheck, indexFor, forgetIndex, heldIndexes, GUARD_SHARE } from "./store.ts";
import { loadModel, MODEL_FILE } from "./model.ts";
import fs from "node:fs";
import type { Rows } from "../db/database.ts";

const MB = 1048576;
const fakeDb = version => {
  function query<R>(text: string, params?: unknown[]): Promise<Rows<R>>;
  async function query(): Promise<{ rows: object[]; rowCount: number }> {
    return { rows: [{ copyVersion: db.version, running: false }], rowCount: 1 };
  }
  const db = { version, query };
  return db;
};
const quiet = () => {};

test("N1 the settings: no CV text and no joined words unless the environment names them", () => {
  assert.deepEqual(settingsFrom({}), { cvChars: 0, joinedFields: [] });
  assert.deepEqual(settingsFrom({ APP_MATCH_CV_CHARS: "1500", APP_MATCH_JOINED: "t, s" }), {
    cvChars: 1500,
    joinedFields: ["t", "s"]
  });
  assert.deepEqual(settingsFrom({ APP_MATCH_CV_CHARS: "x", APP_MATCH_JOINED: "q" }), { cvChars: 0, joinedFields: [] });
});

test("N1 a model learned with another index setting is loaded (the features are the same 27)", () => {
  const m = JSON.parse(fs.readFileSync(MODEL_FILE, "utf8"));
  m.settings = { ...(m.settings ?? {}), cvChars: 1500, joinedFields: ["t", "s"] };
  const f = new URL("./model.settings-test.json", import.meta.url);
  fs.writeFileSync(f, JSON.stringify(m));
  try {
    const M = loadModel(f);
    assert.equal(M.names.length, 27);
  } finally {
    fs.unlinkSync(f);
  }
});

test("N3 the memory guard: the cgroup limit when it can be read; no limit, no refusal; over 85 % refused", () => {
  assert.equal(
    memoryLimit(f => {
      if (f.endsWith("memory.max")) return "536870912\n";
      throw new Error("none");
    }),
    536870912
  );
  assert.equal(
    memoryLimit(f => {
      if (f.endsWith("memory.max")) return "max\n";
      throw new Error("none");
    }),
    null
  );
  assert.equal(
    memoryLimit(f => {
      if (f.endsWith("limit_in_bytes")) return "268435456";
      throw new Error("none");
    }),
    268435456
  );
  assert.equal(
    memoryLimit(() => {
      throw new Error("none");
    }),
    null
  );
  assert.equal(memoryCheck({ limit: null, rss: 900 * MB, gain: 150 * MB }).ok, true);
  assert.equal(
    memoryCheck({ limit: 512 * MB, rss: 300 * MB, gain: 150 * MB }).ok,
    false,
    "300 + 150 MB > 85 % of 512 MB"
  );
  assert.equal(memoryCheck({ limit: 512 * MB, rss: 200 * MB, gain: 150 * MB }).ok, true);
  assert.equal(GUARD_SHARE, 0.85);
});

test("N3 a refused guard builds nothing and logs one line with the numbers", async () => {
  forgetIndex();
  let builds = 0;
  const lines: string[] = [];
  const r = await indexFor(fakeDb("v1"), {
    build: async () => {
      builds++;
      return JSON.parse("{}");
    },
    guard: () => ({ ok: false, rss: 300 * MB, gain: 150 * MB, limit: 512 * MB }),
    log: l => lines.push(l)
  });
  assert.equal(r.refused, true);
  assert.equal(builds, 0);
  assert.deepEqual(lines, ["[app:match] index not built: rss MB 300, expected gain MB 150, limit MB 512, share 0.85"]);
});

test("N4 one build at a time per PROCESS: a second database asking while a build runs gets the building answer, no second build", async () => {
  forgetIndex();
  let builds = 0,
    release = () => {};
  const build = () => {
    builds++;
    return new Promise<Awaited<ReturnType<typeof import("./store.ts").buildMatchIndex>>>(res => {
      release = () => res(JSON.parse(`{"n":${builds}}`));
    });
  };
  const ok = () => ({ ok: true, rss: 0, gain: 0, limit: null });
  const a = await indexFor(fakeDb("v1"), { build, guard: ok }),
    b = await indexFor(fakeDb("v1"), { build, guard: ok });
  assert.ok(a.building && b.building);
  assert.equal(builds, 1);
  release();
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(heldIndexes(), { held: 1, building: false });
});

test("N4 a new version of the copy: the older index is dropped BEFORE the new build starts (never two indexes held)", async () => {
  forgetIndex();
  const db = fakeDb("v1"),
    ok = () => ({ ok: true, rss: 0, gain: 0, limit: null });
  let seenDuringBuild: ReturnType<typeof heldIndexes> | null = null;
  await indexFor(db, { build: async () => JSON.parse('{"v":1}'), guard: ok, wait: true });
  assert.deepEqual(heldIndexes(), { held: 1, building: false });
  db.version = "v2";
  const r = await indexFor(db, {
    build: async () => {
      seenDuringBuild = heldIndexes();
      return JSON.parse('{"v":2}');
    },
    guard: ok,
    wait: true
  });
  assert.deepEqual(
    seenDuringBuild,
    { held: 0, building: false },
    "while the new index is built, the old one is no longer held"
  );
  assert.deepEqual(r.ready, { v: 2 });
  assert.deepEqual((await indexFor(db, { guard: ok })).ready, { v: 2 });
});
