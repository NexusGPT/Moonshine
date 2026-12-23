// The run reader is driven with pages = 0 (no vendor call can happen): its rows come through loadRest, as
// Invented people only (the fixture row()); nothing leaves this machine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceRenidly, runState } from "./run.ts";
import { renidlyPlan, afterCheck } from "./plan.ts";
import { mapSearchRow, mapFullRecord } from "./map.ts";
import { row, record } from "./fixtures/fake-renidly.ts";
{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

const after = { groups: [["kubernetes"]], languages: ["English"], exclude: ["helpdesk"] };
/** A run whose rows wait in its rest document: advanceRenidly reads them with no call (pages 0). */
const runOn = async (rows, exclude: string[] = [], af = after) => {
  const run = {
    status: "running",
    max: 100,
    taken: 0,
    exclude,
    rq: runState({ queries: [{ params: { headline: "x" } }], after: af })
  };
  run.rq.rest = rows.length;
  run.rq.queries[0].exhausted = true;
  const got = await advanceRenidly(run, 0, {
    map: mapSearchRow,
    seen: new Set(),
    loadRest: async () => rows.slice(),
    saveRest: async () => {},
    save: async () => {}
  });
  return { run, got };
};

test("K7 a list line with an EMPTY language list is kept when a second language is asked (languages unknown, not a reason)", async () => {
  const p = mapSearchRow(row(1, { headline: "Kubernetes engineer", languages: [] }));
  assert.equal(afterCheck(p, after), "keep", "the empty language list dropped the person");
  const { got, run } = await runOn([p]);
  assert.deepEqual([got.map(x => x.id), run.rq.filtered], [["rn-inv-1"], 0]);
  /* a list that names languages and lacks the asked one is read: it still leaves the person out, counted by its rule */
  const q = mapSearchRow(row(2, { headline: "Kubernetes engineer", languages: [{ name: "Dutch", proficiency: "" }] }));
  assert.equal(afterCheck(q, after), "filtered");
});

test("K7 a keyword group sent to the vendor in the query is not checked again on the list line", async () => {
  const plan = renidlyPlan({
    titles: ["Cloud engineer"],
    skills: [],
    locations: [],
    companies: [],
    languages: [],
    industries: [],
    keywords: [],
    yearsMin: null,
    fields: {
      titles: { inc: ["Cloud engineer"], exc: [], range: null },
      key: { inc: ["kubernetes"], exc: [], range: null, groups: [["kubernetes"]] }
    }
  });
  assert.ok(
    plan.queries.some(q => q.params.summary === "kubernetes"),
    "the group rides in the query"
  );
  assert.deepEqual(plan.after.groups, [], "the group sent in the query is checked again after reading");
  const p = mapSearchRow(row(3, { headline: "Cloud engineer", summary: "Platforms" }));
  const { got } = await runOn([p], [], plan.after);
  assert.deepEqual(
    got.map(x => x.id),
    ["rn-inv-3"]
  );
});

test("K3 the run counts every line read, the people already held (excluded) and the people left out by the filter, by rule", async () => {
  const rows = [
    mapSearchRow(row(10, { headline: "Kubernetes engineer" })) /* kept */,
    mapSearchRow(row(11, { headline: "Kubernetes engineer" })) /* held: in exclude */,
    mapSearchRow(row(12, { headline: "Cloud engineer", summary: "Platforms" })) /* keywords */,
    mapSearchRow(row(13, { headline: "Kubernetes engineer", languages: [{ name: "Dutch" }] })) /* languages */,
    mapSearchRow(row(14, { headline: "Kubernetes helpdesk" })) /* a left-out word */,
    mapSearchRow(row(15, { headline: "Kubernetes engineer", languages: [] })) /* kept (K7) */
  ];
  const { run, got } = await runOn(rows, ["rn-inv-11"]);
  assert.deepEqual(
    got.map(x => x.id),
    ["rn-inv-10", "rn-inv-15"]
  );
  assert.deepEqual(
    [run.rq.excluded, run.rq.filtered, run.rq.filteredBy],
    [1, 3, { keywords: 1, languages: 1, words: 1 }]
  );
});

test("K7 a full record is checked in every field it holds: a word in a job's title matches, a missing language is named", async () => {
  const { fullMisses } = await import("./plan.ts");
  const af = { groups: [["kubernetes"]], languages: ["English"], exclude: [] };
  const rec = record(20, {
    headline: "Cloud engineer",
    summary: "Platforms",
    languages: [{ name: "Dutch" }],
    full_positions: [
      {
        is_current: true,
        title: "Kubernetes lead",
        organization_name: "Invented Robotics",
        start: { year: 2022, month: 1 }
      }
    ]
  });
  assert.deepEqual(fullMisses(mapFullRecord(rec), af), [{ rule: "languages", language: "English" }]);
  const rec2 = record(21, {
    headline: "Cloud engineer",
    summary: "Platforms",
    languages: [{ name: "English" }],
    full_positions: [],
    skills: []
  });
  assert.deepEqual(fullMisses(mapFullRecord(rec2), af), [{ rule: "keywords", words: ["kubernetes"] }]);
  assert.deepEqual(
    fullMisses(mapSearchRow(row(22, { headline: "x", languages: [] })), af),
    [],
    "a list line is never marked"
  );
});

test('F7 a full record with an EMPTY language list is unknown, never "not matching" for a language', async () => {
  const { fullMisses } = await import("./plan.ts");
  const af = { groups: [], languages: ["French"], exclude: [] };
  assert.deepEqual(fullMisses(mapFullRecord(record(30, { languages: [] })), af), [], "an empty list marked the person");
  assert.deepEqual(
    fullMisses(mapFullRecord(record(31, { languages: [{ name: "Dutch" }] })), af),
    [{ rule: "languages", language: "French" }],
    "a named list without French still misses"
  );
});
