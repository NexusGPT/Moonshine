/* Clearing the sample (clear-sample.mjs) takes the sample's own records and nothing a person made. Invented data only.
   The database part makes and drops a scratch database on the server DATABASE_URL names; skipped when it is not set.
   Run: DATABASE_URL=... node --test server/app/usecases/setup/tests/clear-sample.test.mjs */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { sampleRows } from "../../../../../scripts/seed-sample.mjs";
import { ROOT } from "../../../../settings/load.mjs";
import { createDatabase } from "../../../db/database.mjs";
import { testDatabaseUrl } from "../../../db/test-server.mjs";
import { clearSample, holdsSample, withoutSample } from "../clear-sample.mjs";

/** what the database hands back of a document */
const asJson = (/** @type {object} */ o) => JSON.parse(JSON.stringify(o));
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
    ...d["x.searches"].map((/** @type {object} */ s) => ({ ...s, need: 1 })),
    { name: "mine 2", need: 2 },
    { name: "of no need", need: null }
  ];
  d["x.tasks"].push({ t: "Call the client", s: "Own", need: "2" });
  for (const c of Object.values(d["x.inbox"].c)) if (c.need === 0) c.need = 1;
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
  return { d, found: { "x.found.0": found } };
}

test("what a person made stays, and still points at its own need once the sample's place is gone", () => {
  const all = lived(),
    before = JSON.stringify(all),
    { docs: out, found } = asJson(
      withoutSample(
        all.d,
        all.found,
        new Set(seeded()["x.tasks"].map((/** @type {{ t: string, s: string }} */ t) => `${t.t}\n${t.s}`))
      )
    );
  assert.equal(JSON.stringify(all), before, "the documents read are not changed");
  assert.deepEqual(
    out["x.needs"].map((/** @type {{ need: string, i: number }} */ n) => [n.need, n.i]),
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
  assert.equal(holdsSample(out), false);
});

test("on Postgres: an untouched sample leaves no page document, a start never writes it again, a second clear changes nothing", {
  skip: process.env.DATABASE_URL ? false : "DATABASE_URL is not set"
}, async () => {
  const name = `ms_scratch_clear_sample_t${process.pid}`;
  const admin = createDatabase({ connectionString: testDatabaseUrl("postgres") });
  await admin.query(`create database ${name}`);
  const db = createDatabase({ connectionString: testDatabaseUrl(name) });
  try {
    const seed = () =>
      execFileSync(process.execPath, [path.join(ROOT, "scripts/seed-sample.mjs"), "--database", name], {
        encoding: "utf8"
      });
    seed();
    assert.ok((await clearSample(db, "u-inv")).cleared > 5);
    const { rows } = await db.query("select key, value from app_state where left(key, 1) <> '@' order by key");
    for (const r of rows) assert.doesNotMatch(JSON.stringify(r), /sample-\d|Brivane|Ysolde/);
    assert.deepEqual(await clearSample(db, "u-inv"), { cleared: 0 });
    assert.match(seed(), /wrote nothing/, "a start never writes the sample again");
  } finally {
    await db.close();
    await admin.query(`drop database if exists ${name}`);
    await admin.close();
  }
});
