import test from "node:test";
import assert from "node:assert/strict";
import { buildIndex } from "./index.mjs";
import { contextOf, factsOf, G1 } from "./facts.mjs";
import { featureMatrix, APP, loadModel, predictAll } from "./model.mjs";
import { matchNeed } from "./match.mjs";

/* The fixed case: invented people, need, actions and proposals. */
const CASE = {
  people: [
    {
      id: "candidate:1",
      t: "Planificateur de chantier",
      s: "Primavera, MS Project",
      o: "Planning de chantiers routiers",
      c: "Planificateur chez un invented builder. Primavera P6."
    },
    { id: "candidate:2", t: "Boulanger", s: "pain, four", o: "", c: "" },
    {
      id: "resource:3",
      t: "Project planner",
      s: "planning, scheduling",
      o: "prince2",
      c: "project-planner for invented works"
    },
    { id: "candidate:4", t: "", s: "", o: "planification de projets", c: "" },
    { id: "candidate:5", t: "Projectleider", s: "planning", o: "", c: "Projectleiders in invented teams" }
  ],
  created: {
    "candidate:1": "2023-01-01",
    "candidate:2": "2024-08-01",
    "resource:3": "2020-05-05",
    "candidate:4": "2022-02-02",
    "candidate:5": "2021-03-03"
  },
  actions: [
    { person: "candidate:1", at: "2024-05-01" },
    { person: "candidate:1", at: "2024-07-15" },
    { person: "resource:3", at: "2023-01-10" },
    { person: "candidate:4", at: "2024-07-01" }
  ],
  proposals: [
    { person: "candidate:1", need: "90", at: "2024-03-01", company: "7" },
    { person: "resource:3", need: "91", at: "2024-06-01", company: "8" },
    { person: "candidate:5", need: "500", at: "2024-06-15", company: "7" }
  ],
  need: {
    id: "500",
    at: "2024-07-20T00:00:00Z",
    company: "7",
    title: "Planificateur de chantier",
    text: "Nous cherchons un planificateur: Primavera, MS Project, planning de chantiers. Prince2 un atout.",
    spec: {
      output: {
        keywords: [
          { concept: "Planning", fr: ["planification"], nl: ["planning"], en: ["planner", "scheduling"] },
          { concept: "Tool", fr: [], nl: [], en: ["Primavera", "MS Project"] }
        ]
      }
    }
  }
};
const TOOL = [
  [
    0, 0, 0.858766, 1, 0.464032, 1.221107, 1, 0.15183, 0.542335, 1, 0.424105, 0.848211, 1.386294, 1.386294, 1.609438,
    2.079442, 0, 1, 6.340359, 2, 2, 1.791759, 1, 1, 4.955827, 1, 0
  ],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.693147, 1.098612, 0, 0, 0, 0, 0, 0, 0, 8.202756, 0, 0, 8.202756, 0, 0],
  [
    1, 0.536136, 0.338579, 1, 0.571668, 0.222267, 0, 0, 0.744319, 1, 0.512257, 0.323499, 1.098612, 1.098612, 0.693147,
    1.791759, 1, 1, 7.338238, 0, 0, 6.324359, 1, 1, 3.912023, 0, 1
  ],
  [0, 0, 0, 0, 0, 0, 1, 0.464032, 0, 0, 0, 0, 0, 0, 1.386294, 0, 0, 1, 6.802395, 1, 1, 2.995732, 0, 0, 8.202756, 0, 0],
  [
    0, 0, 0, 1, 0.289394, 0.289394, 0, 0, 0, 0, 0, 0, 0.693147, 0.693147, 0, 1.609438, 0, 1, 7.119636, 0, 0, 8.202756,
    0, 0, 8.202756, 0, 0
  ]
];
const ids = CASE.people.map(p => p.id),
  peopleF = ids.map(id => ({ id, created: CASE.created[id] }));
const world = (actions = CASE.actions, proposals = CASE.proposals) => {
  const I = buildIndex(CASE.people);
  return {
    I,
    ctx: contextOf(ids, peopleF, actions, proposals),
    withCv: new Set(CASE.people.map((p, i) => (p.c ? i : -1)).filter(i => i >= 0))
  };
};

test("the fixed case: the module computes the tool's numbers", () => {
  const { I, ctx } = world(),
    X = featureMatrix(I, ctx, CASE.need);
  for (let i = 0; i < ids.length; i++)
    for (let j = 0; j < APP.length; j++)
      assert.ok(
        Math.abs(X[i * APP.length + j] - TOOL[i][j]) < 1e-5,
        `person ${i}, ${APP[j]}: ${X[i * APP.length + j]} against ${TOOL[i][j]}`
      );
});

test("dating: an action or a proposal on or after the need's date changes nothing; the need's own proposals never count", () => {
  const base = factsOf(world().ctx, CASE.need);
  const later = world(
    [
      ...CASE.actions,
      { person: "candidate:2", at: "2024-07-20T00:00:00Z" },
      { person: "candidate:4", at: "2024-08-01" }
    ],
    [
      ...CASE.proposals,
      { person: "candidate:2", need: "92", at: "2024-07-20T00:00:00Z", company: "7" },
      { person: "candidate:4", need: "93", at: "2024-09-01", company: "7" }
    ]
  );
  assert.deepEqual([...factsOf(later.ctx, CASE.need)], [...base]);
  const own = world(CASE.actions, [
    ...CASE.proposals,
    { person: "candidate:2", need: "500", at: "2024-01-01", company: "7" }
  ]);
  assert.deepEqual([...factsOf(own.ctx, CASE.need)], [...base], "a proposal to the need itself, even before its date");
  assert.equal(base[ids.indexOf("candidate:5") * G1.length + G1.indexOf("prop_before")], 0);
});

test("the filters: withCv keeps only people with a CV; exceptIds and kind leave people out; ranks follow the score", () => {
  const W = world(),
    M = loadModel();
  const all = matchNeed(W, M, CASE.need, { limit: 10 });
  assert.equal(all.total, 5);
  const s = predictAll(M, featureMatrix(W.I, W.ctx, CASE.need), 5),
    order = ids
      .map(/** @returns {[string, number]} */ (id, i) => [id, s[i]])
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(x => x[0]);
  assert.deepEqual(
    all.people.map(p => p.id),
    order
  );
  assert.deepEqual(
    all.people.map(p => p.rank),
    [1, 2, 3, 4, 5]
  );
  const cv = matchNeed(W, M, CASE.need, { withCv: true, limit: 10 });
  assert.deepEqual(cv.people.map(p => p.id).sort(), ["candidate:1", "candidate:5", "resource:3"]);
  assert.ok(cv.people.every(p => p.hasCv));
  const ex = matchNeed(W, M, CASE.need, { exceptIds: ["candidate:1", "resource:3"], limit: 10 });
  assert.equal(ex.total, 3);
  assert.ok(!ex.people.some(p => p.id === "candidate:1" || p.id === "resource:3"));
  assert.deepEqual(
    matchNeed(W, M, CASE.need, { kind: "consultant", limit: 10 }).people.map(p => p.id),
    ["resource:3"]
  );
  assert.equal(matchNeed(W, M, CASE.need, { limit: 2 }).people.length, 2);
});

test("the smaller way: joined neighbour words indexed only in the named fields (round 8 default: none)", async () => {
  const { postingsOf } = await import("./index.mjs"),
    { MATCH_DEFAULTS } = await import("./store.mjs");
  const people = [
    { id: "candidate:1", t: "", s: "", o: "", c: "project leider" },
    { id: "candidate:2", t: "project leider", s: "", o: "", c: "" }
  ];
  const whole = postingsOf(buildIndex(people), "projectleider");
  assert.ok(whole);
  assert.deepEqual([...whole.c.ids], [0]);
  const small = postingsOf(buildIndex(people, { joinedFields: ["t", "s"] }), "projectleider");
  assert.ok(small);
  assert.deepEqual([...small.c.ids], []);
  assert.deepEqual([...small.t.ids], [1]);
  const again = postingsOf(buildIndex(people, { joinedFields: ["t", "s"] }), "projectleider");
  assert.ok(again);
  assert.deepEqual([...again.t.ids], [1]);
  assert.deepEqual(
    [MATCH_DEFAULTS.cvChars, [...MATCH_DEFAULTS.joinedFields]],
    [0, []],
    "round 8: no CV text and no joined words by default"
  );
});
