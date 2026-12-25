/* Clearing the sample (clear-sample.ts) takes the sample's own records and nothing a person made. Invented data only.
   The database part makes and drops a scratch database on the server DATABASE_URL names; skipped when it is not set.
   Run: DATABASE_URL=... node --test server/app/usecases/setup/tests/clear-sample.test.ts */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { StoreDoc } from "../../../../../public/app/ui/store.ts";
import { merge } from "../../../../../public/app/ui/store-merge.ts";
import { sampleRows } from "../../../../../scripts/seed-sample.ts";
import { ROOT } from "../../../../settings/load.ts";
import { createDatabase, type Rows } from "../../../db/database.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { clearSample, type Found, holdsSample, withoutSample } from "../clear-sample.ts";

/** what the database hands back of a document */
const asJson = (o: object) => JSON.parse(JSON.stringify(o));
/** the seed's documents, without their envelopes */
const seeded = () =>
  asJson(
    Object.fromEntries(
      sampleRows().map(r => [r.key, r.value instanceof Object && "d" in r.value ? r.value.d : r.value])
    )
  );
const seededTasks = () => new Set<string>(seeded()["x.tasks"].map((t: { t: string; s: string }) => `${t.t}\n${t.s}`));
/** the seed's documents after a person worked beside them */
function lived() {
  const { "x.found.0": found, ...d } = seeded();
  d["x.needs"] = [
    { need: "Own before", i: 0, uid: "u1", seed: "" },
    { ...d["x.needs"][0], seed: "sample", i: 1 },
    { need: "Own after", i: 2, uid: "u2", seed: "", added: [{ id: "own-1" }, { id: "sample-3" }] }
  ];
  d["x.searches"] = [
    { name: "mine 0", need: 0 },
    ...d["x.searches"].map((s: object) => ({ ...s, need: 1 })),
    { name: "mine 2", need: 2 },
    { name: "of no need", need: null }
  ];
  d["x.tasks"].push({ t: "Call the client", s: "Own", need: "2" });
  for (const c of Object.values<{ need: number }>(d["x.inbox"].c)) if (c.need === 0) c.need = 1;
  d["x.inbox"].c.mine = { who: "id:own-1", need: 2, msgs: [] };
  d["x.sequences"].list[0].need = 1;
  d["x.sequences"].list.push({ id: "own", need: 2, people: 2 });
  d["x.sequences"].enrolled.own = ["own-1", "sample-2"];
  d["x.sequences"].runs.own = { "own-1": { steps: {} }, "sample-2": { steps: {} } };
  d.data.people.push({ id: "crm-7", name: "Own Person" });
  d["ui.person"].notes["crm-7"] = [{ t: "own note" }];
  found["own-1"] = { person: { name: "Ines Vandaal" } };
  d["ui.needpage"] = { fold: true, cal: { 0: "a", 1: "b", 2: "c", "uid:x": "d" } };
  d["x.ui"] = { open: 1, openKey: "x" };
  d["x.spec"]._add = [{ id: "n1", name: "Own criterion" }];
  d["x.model"].ids.push("n1");
  return { d, found: { "x.found.0": found } };
}

test("a task, a sequence and a conversation with a person of their own, put on the sample's need, stay without a need", () => {
  const { d, found } = lived();
  d["x.tasks"].push({ t: "Call them back", s: "Own", need: 1 });
  d["x.inbox"].c.theirs = { who: "id:own-1", need: 1, msgs: [{ by: "them", t: "Yes" }] };
  d["x.sequences"].list.push({ id: "seq-own", need: 1, people: 1 });
  d["x.sequences"].enrolled["seq-own"] = ["own-1"];
  const { docs: out } = asJson(withoutSample(d, found, { tasks: seededTasks() }));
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
      { id: "nt-a", who: "id:own-1", need: 1, ch: "li", mode: "real" },
      { id: "nt-b", who: "id:own-1", need: 2, ch: "li", mode: "real" },
      { id: "nt-c", who: "id:sample-3", need: 2, ch: "li", mode: "real" }
    ]
  });
  const { docs: out } = asJson(withoutSample(d, found, {}));
  assert.deepEqual(out["x.inbox"], {
    c: { "nt-a": { ...entry(1), need: null }, "nt-b": { ...entry(2), need: 1 } },
    made: [
      { id: "nt-a", who: "id:own-1", need: null, ch: "li", mode: "real" },
      { id: "nt-b", who: "id:own-1", need: 1, ch: "li", mode: "real" }
    ]
  });
});

test("what a person made stays, and still points at its own need once the sample's place is gone", () => {
  const all = lived(),
    before = JSON.stringify(all),
    { docs: out, found } = asJson(withoutSample(all.d, all.found, { tasks: seededTasks() }));
  assert.equal(JSON.stringify(all), before, "the documents read are not changed");
  assert.deepEqual(
    out["x.needs"].map((n: { need: string; i: number }) => [n.need, n.i]),
    [
      ["Own before", 0],
      ["Own after", 1]
    ]
  );
  assert.deepEqual(out["x.needs"][1].added, [{ id: "own-1" }]);
  assert.deepEqual(out["x.searches"], [
    { name: "mine 0", need: 0 },
    { name: "mine 2", need: 1 },
    { name: "of no need", need: null }
  ]);
  assert.deepEqual(out["x.tasks"], [{ t: "Call the client", s: "Own", need: 1 }]);
  assert.deepEqual(out["x.inbox"].c, { mine: { who: "id:own-1", need: 1, msgs: [] } });
  assert.deepEqual(out["x.sequences"].list, [{ id: "own", need: 1, people: 1 }]);
  assert.deepEqual(out["x.sequences"].enrolled, { own: ["own-1"] });
  assert.deepEqual(Object.keys(out["x.sequences"].runs.own), ["own-1"]);
  assert.deepEqual(out.data.people, [{ id: "crm-7", name: "Own Person" }]);
  assert.deepEqual(out["ui.person"].notes, { "crm-7": [{ t: "own note" }] });
  assert.deepEqual(Object.keys(found["x.found.0"]), ["own-1"]);
  assert.deepEqual(out["ui.needpage"].cal, { 0: "a", 1: "c", "uid:x": "d" });
  assert.deepEqual(out["x.ui"], { open: 0, openKey: "" });
  assert.deepEqual(out["x.spec"], { _add: [{ id: "n1", name: "Own criterion" }] });
  assert.deepEqual([out["x.model"].ids, out["x.model"].so, out["x.model"].w], [["n1"], [], {}]);
  assert.equal(holdsSample(out), false);
});

const ROSTER: { id: string; name: string }[] = JSON.parse(
  readFileSync(path.join(ROOT, "sample/roster.json"), "utf8")
).people;
const LINE = "candidate:roster-2";
/** An installation that started empty, whose recruiter searched the sample and put these in a need of their own. */
const worked = () => ({
  docs: {
    "x.needs": [
      {
        need: "Own need",
        i: 0,
        seed: "",
        people: ["id:roster-1", `bo:${LINE}`, "id:own-1"],
        added: [{ id: "roster-1", s: 0 }, { who: `bo:${LINE}` }, "own-1"],
        gone: ["id:roster-1"]
      }
    ],
    "x.searches": [
      { name: "ran on the sample", need: 0, run: { id: "run-s", taken: 3 }, found: 3, last: "2026-12-01T08:00:00Z" },
      { name: "ran on a real service", need: 0, run: { id: "run-r" }, found: 1 },
      { name: "on both", need: 0, run: { id: "run-s" }, pdlPeople: [{ id: "roster-1" }, { id: "li-7" }], found: 2 },
      { name: "in the CRM", need: null, blines: [{ id: LINE }, { id: "candidate:51001" }] }
    ],
    "x.inbox": { c: { a: { who: "id:roster-1" }, b: { who: `bo:${LINE}` }, own: { who: "id:own-1" } } },
    "x.sequences": {
      list: [{ id: "s1", need: 0, people: 3 }],
      enrolled: { s1: ["roster-1", LINE, "own-1"] },
      runs: { s1: { "roster-1": {}, "own-1": {} } }
    },
    data: {
      people: [
        { id: "roster-1", xf: 1, name: null },
        { id: LINE, name: "Corwin Halbeck", bo: { id: LINE } },
        { id: "own-1", xf: 1, name: null }
      ],
      need: null,
      criteria: [{ id: "c1" }]
    },
    "x.spec": { c1: { type: "Own" } },
    "ui.person": { notes: { "id:roster-1": [{ t: "x" }], [LINE]: [{ t: "x" }], "id:own-1": [{ t: "own note" }] } }
  },
  found: {
    "x.found.0": {
      "roster-1": { person: { name: ROSTER[0].name } },
      "own-1": { person: { name: "Ines Vandaal" } }
    }
  }
});

test("who a sample search found, and whom the sample CRM listed, leave a need the team made; the need, its search and their people stay", () => {
  const { docs, found } = worked();
  assert.equal(holdsSample({}, found), true, "a person found by the sample alone is reason enough");
  assert.equal(holdsSample({ data: docs.data }, {}, [LINE]), true);
  const out = asJson(withoutSample(docs, found, { lines: [LINE], runs: new Set(["run-s"]) }));
  assert.deepEqual(out.docs["x.needs"], [
    { need: "Own need", i: 0, seed: "", people: ["id:own-1"], added: ["own-1"], gone: [] }
  ]);
  assert.deepEqual(out.docs["x.searches"], [
    { name: "ran on the sample", need: 0, found: 0, fresh: 0 },
    { name: "ran on a real service", need: 0, run: { id: "run-r" }, found: 1 },
    { name: "on both", need: 0, pdlPeople: [{ id: "li-7" }], found: 1, fresh: 0 },
    { name: "in the CRM", need: null, blines: [{ id: "candidate:51001" }] }
  ]);
  assert.deepEqual(out.docs["x.inbox"], { c: { own: { who: "id:own-1" } } });
  assert.deepEqual(out.docs["x.sequences"], {
    list: [{ id: "s1", need: 0, people: 1 }],
    enrolled: { s1: ["own-1"] },
    runs: { s1: { "own-1": {} } }
  });
  assert.deepEqual(out.docs.data.people, [{ id: "own-1", xf: 1, name: null }]);
  assert.deepEqual(out.docs.data.criteria, [{ id: "c1" }], "no seed was written here: the criteria are the team's");
  assert.deepEqual(out.docs["x.spec"], { c1: { type: "Own" } });
  assert.deepEqual(out.docs["ui.person"].notes, { "id:own-1": [{ t: "own note" }] });
  assert.deepEqual(out.found, { "x.found.0": { "own-1": { person: { name: "Ines Vandaal" } } } });
  assert.equal(holdsSample(out.docs, out.found, [LINE]), false);
});

test("a real person is never taken for a sample one", () => {
  const real: { [what: string]: { id: string; name?: string | null; bo?: { id: string }; sample?: boolean } } = {
    "an id of the sample search under another name": { id: "roster-1", name: "Ines Vandaal" },
    "that id with no name written down": { id: "roster-1", name: null },
    "an id the seed gave, under another name": { id: "sample-3", name: "Ines Vandaal" },
    "an id that only looks like the seed's": { id: "sample-11", name: "Ines Vandaal" },
    "the name of a sample person under an id of its own": { id: "li-77", name: ROSTER[0].name },
    "a field named sample": { id: "51001", name: "Ines Vandaal", sample: true },
    "someone of a CRM whose number looks like the sample's": {
      id: "candidate:roster-3",
      name: ROSTER[2].name,
      bo: { id: "candidate:roster-3" }
    },
    "someone a recruiter made one with a line of the sample": { id: "own-1", name: "Ines Vandaal", bo: { id: LINE } }
  };
  for (const [what, p] of Object.entries(real)) {
    const who = p.bo ? `bo:${p.bo.id}` : `id:${p.id}`;
    const docs = {
      "x.needs": [{ need: "Own need", i: 0, people: [who], added: [{ id: p.id }] }],
      "x.inbox": { c: { one: { who } } },
      data: { people: [p] },
      "ui.person": { notes: { [who]: [{ t: "own note" }] } }
    };
    const found: Found = p.name ? { "x.found.0": { [p.id]: { person: { name: p.name } } } } : {};
    assert.equal(holdsSample(docs, found, [LINE]), false, what);
    const out = asJson(withoutSample(docs, found, { lines: [LINE] }));
    assert.deepEqual(out.docs, asJson(docs), what);
    assert.deepEqual(out.found, asJson(found), what);
  }
  /* one id, two names, in two documents: in doubt they stay */
  const two = {
    "x.found.0": { "roster-1": { person: { name: ROSTER[0].name } } },
    "x.found.1": { "roster-1": { person: { name: "Ines Vandaal" } } }
  };
  assert.equal(holdsSample({}, two), false);
});

test("on Postgres, before the copy's tables are made: an untouched sample leaves its documents empty, a tab still open brings nothing back, a second clear changes nothing, and it can be added again", {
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
    const rows = async () => {
      const read: Rows<{ key: string; d: StoreDoc }> = await db.query(
        "select key, value -> 'd' as d from app_state where left(key, 1) <> '@' order by key"
      );
      return read.rows;
    };
    seed();
    const before = await rows();
    assert.ok((await clearSample(db, "u-inv")).cleared > 5);
    const left = await rows();
    assert.deepEqual(
      left.map(r => r.key),
      before.map(r => r.key),
      "each document is still there: a tab that saves its own over a missing one writes it whole"
    );
    for (const [i, { key, d }] of left.entries()) {
      assert.doesNotMatch(JSON.stringify(d), /sample-\d|Brivane|"c[1-5]"/, `${key} holds nothing of the sample`);
      assert.deepEqual(merge(before[i].d, structuredClone(before[i].d), d), d, `${key}, saved by a tab opened before`);
    }
    const others = await db.query("select key from app_state where left(key, 1) = '@'");
    assert.deepEqual(others.rows, [], "neither the mark nor the planted pair");
    assert.deepEqual(await clearSample(db, "u-inv"), { cleared: 0 });
    assert.match(seed(), /wrote \d+ documents/);
    assert.deepEqual(await rows(), before, "written whole again, over the empty documents");
  } finally {
    await db.close();
    await admin.query(`drop database if exists ${name}`);
    await admin.close();
  }
});
