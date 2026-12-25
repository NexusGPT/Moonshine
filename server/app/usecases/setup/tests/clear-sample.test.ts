/* Clearing the sample (clear-sample.ts) takes the sample's own records and nothing a person made. Invented data only.
   The database part makes and drops a scratch database on the server DATABASE_URL names; skipped when it is not set.
   Run: DATABASE_URL=... node --test server/app/usecases/setup/tests/clear-sample.test.ts */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { sampleRows } from "../../../../../scripts/seed-sample.ts";
import { ROOT } from "../../../../settings/load.ts";
import { createDatabase } from "../../../db/database.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { clearSample, holdsSample, withoutSample } from "../clear-sample.ts";

/** what the database hands back of a document */
const asJson = (o: object) => JSON.parse(JSON.stringify(o));
/** the seed's documents, without their envelopes */
const seeded = () =>
  asJson(
    Object.fromEntries(
      sampleRows().map(r => [r.key, r.value instanceof Object && "d" in r.value ? r.value.d : r.value])
    )
  );
/** the seed's documents after a person worked beside them */
function lived() {
  const { "x.found.0": found, ...d } = seeded();
  d["x.needs"] = [
    { need: "Own before", i: 0, uid: "u1", seed: "" },
    { ...d["x.needs"][0], seed: "sample", i: 1 },
    { need: "Own after", i: 2, uid: "u2", seed: "", added: [{ id: "roster-1" }, { id: "sample-3" }] }
  ];
  d["x.searches"] = [
    { name: "mine 0", need: 0 },
    ...d["x.searches"].map((s: object) => ({ ...s, need: 1 })),
    { name: "mine 2", need: 2 },
    { name: "of no need", need: null }
  ];
  d["x.tasks"].push({ t: "Call the client", s: "Own", need: "2" });
  for (const c of Object.values<{ need: number }>(d["x.inbox"].c)) if (c.need === 0) c.need = 1;
  d["x.inbox"].c.mine = { who: "id:roster-1", need: 2, msgs: [] };
  d["x.sequences"].list[0].need = 1;
  d["x.sequences"].list.push({ id: "own", need: 2, people: 2 });
  d["x.sequences"].enrolled.own = ["roster-1", "sample-2"];
  d["x.sequences"].runs.own = { "roster-1": { steps: {} }, "sample-2": { steps: {} } };
  d.data.people.push({ id: "crm-7", name: "Own Person" });
  d["ui.person"].notes["crm-7"] = [{ t: "own note" }];
  found["roster-1"] = { person: { name: "Ysolde Vantreck" } };
  d["ui.needpage"] = { fold: true, cal: { 0: "a", 1: "b", 2: "c", "uid:x": "d" } };
  d["x.ui"] = { open: 1, openKey: "x" };
  d["x.spec"]._add = [{ id: "n1", name: "Own criterion" }];
  d["x.model"].ids.push("n1");
  return { d, found: { "x.found.0": found } };
}

test("a task, a sequence and a conversation with a person of their own, put on the sample's need, stay without a need", () => {
  const { d, found } = lived();
  d["x.tasks"].push({ t: "Call them back", s: "Own", need: 1 });
  d["x.inbox"].c.theirs = { who: "id:roster-1", need: 1, msgs: [{ by: "them", t: "Yes" }] };
  d["x.sequences"].list.push({ id: "seq-own", need: 1, people: 1 });
  d["x.sequences"].enrolled["seq-own"] = ["roster-1"];
  const { docs: out } = asJson(
    withoutSample(d, found, new Set(seeded()["x.tasks"].map((t: { t: string; s: string }) => `${t.t}\n${t.s}`)))
  );
  assert.deepEqual(out["x.tasks"].at(-1), { t: "Call them back", s: "Own", need: null });
  assert.equal(out["x.inbox"].c.theirs.need, null);
  assert.equal(out["x.inbox"].c.theirs.msgs.length, 1);
  assert.deepEqual(out["x.sequences"].list.at(-1), { id: "seq-own", need: null, people: 1 });
});

test("a conversation started by hand with a person of their own stays, and still points at its need", () => {
  const { d, found } = lived();
  /* the entry of such a conversation names nobody: the list of those started here does */
  const entry = (need: number) => ({ need, replies: [{ t: "Hello" }], own: 0 });
  Object.assign(d["x.inbox"], {
    c: { "nt-a": entry(1), "nt-b": entry(2), "nt-c": entry(2) },
    made: [
      { id: "nt-a", who: "id:roster-1", need: 1, ch: "li", mode: "real" },
      { id: "nt-b", who: "id:roster-1", need: 2, ch: "li", mode: "real" },
      { id: "nt-c", who: "id:sample-3", need: 2, ch: "li", mode: "real" }
    ]
  });
  const { docs: out } = asJson(withoutSample(d, found, new Set()));
  assert.deepEqual(out["x.inbox"], {
    c: { "nt-a": { ...entry(1), need: null }, "nt-b": { ...entry(2), need: 1 } },
    made: [
      { id: "nt-a", who: "id:roster-1", need: null, ch: "li", mode: "real" },
      { id: "nt-b", who: "id:roster-1", need: 1, ch: "li", mode: "real" }
    ]
  });
});

test("what a person made stays, and still points at its own need once the sample's place is gone", () => {
  const all = lived(),
    before = JSON.stringify(all),
    { docs: out, found } = asJson(
      withoutSample(
        all.d,
        all.found,
        new Set(seeded()["x.tasks"].map((t: { t: string; s: string }) => `${t.t}\n${t.s}`))
      )
    );
  assert.equal(JSON.stringify(all), before, "the documents read are not changed");
  assert.deepEqual(
    out["x.needs"].map((n: { need: string; i: number }) => [n.need, n.i]),
    [
      ["Own before", 0],
      ["Own after", 1]
    ]
  );
  assert.deepEqual(out["x.needs"][1].added, [{ id: "roster-1" }]);
  assert.deepEqual(out["x.searches"], [
    { name: "mine 0", need: 0 },
    { name: "mine 2", need: 1 },
    { name: "of no need", need: null }
  ]);
  assert.deepEqual(out["x.tasks"], [{ t: "Call the client", s: "Own", need: 1 }]);
  assert.deepEqual(out["x.inbox"].c, { mine: { who: "id:roster-1", need: 1, msgs: [] } });
  assert.deepEqual(out["x.sequences"].list, [{ id: "own", need: 1, people: 1 }]);
  assert.deepEqual(out["x.sequences"].enrolled, { own: ["roster-1"] });
  assert.deepEqual(Object.keys(out["x.sequences"].runs.own), ["roster-1"]);
  assert.deepEqual(out.data.people, [{ id: "crm-7", name: "Own Person" }]);
  assert.deepEqual(out["ui.person"].notes, { "crm-7": [{ t: "own note" }] });
  assert.deepEqual(Object.keys(found["x.found.0"]), ["roster-1"]);
  assert.deepEqual(out["ui.needpage"].cal, { 0: "a", 1: "c", "uid:x": "d" });
  assert.deepEqual(out["x.ui"], { open: 0, openKey: "" });
  assert.deepEqual(out["x.spec"], { _add: [{ id: "n1", name: "Own criterion" }] });
  assert.deepEqual([out["x.model"].ids, out["x.model"].so, out["x.model"].w], [["n1"], [], {}]);
  assert.equal(holdsSample(out), false);
});

test("on Postgres, before the copy's tables are made: an untouched sample leaves no document, a second clear changes nothing, and it can be added again", {
  skip: process.env.DATABASE_URL ? false : "DATABASE_URL is not set"
}, async () => {
  const name = `ms_scratch_clear_sample_t${process.pid}`;
  const admin = createDatabase({ connectionString: testDatabaseUrl("postgres") });
  await admin.query(`create database ${name}`);
  const db = createDatabase({ connectionString: testDatabaseUrl(name) });
  try {
    const seed = () =>
      execFileSync(process.execPath, [path.join(ROOT, "scripts/seed-sample.ts"), "--database", name], {
        encoding: "utf8"
      });
    seed();
    assert.ok((await clearSample(db, "u-inv")).cleared > 5);
    assert.deepEqual((await db.query("select key from app_state")).rows, []);
    assert.deepEqual(await clearSample(db, "u-inv"), { cleared: 0 });
    assert.match(seed(), /wrote \d+ documents/);
  } finally {
    await db.close();
    await admin.query(`drop database if exists ${name}`);
    await admin.close();
  }
});
