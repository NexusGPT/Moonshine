// Checks the decision model (public/app/ui/decide.js) on invented profiles. No browser, no network.
// node journeys/v3/check-decide.mjs            -> RESULT: all checks pass
// node journeys/v3/check-decide.mjs --break    -> runs with the AND of the logic forced to OR; the run must fail
import "./lib/env.mjs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
await import(pathToFileURL(path.join(here, "../../public/app/ui/decide.js")).href);
const D = globalThis.AppDecide;
const BREAK = process.argv.includes("--break");
let bad = 0;
const say = (ok, label, extra) => {
  if (!ok) bad++;
  console.log(ok ? "OK " : "BAD", label, extra === undefined ? "" : JSON.stringify(extra));
};
const G = (...w) => ({ words: w }),
  N = (...w) => ({ words: w, not: true }),
  ST = a => a.map(([at, s]) => ({ at, s }));
const fix = pt => (BREAK && pt.join === "and" ? { ...pt, join: "or" } : pt);
const AT = { now: "2026-12-09" }; // date pin: the two checks below that count a role still open were written on this date (2 and 15 years)

const maya = {
  name: "Maya Lindqvist",
  headline: "Senior Contract Manager",
  location: "Brussels",
  summary: "Contract manager on rail and metro works. FIDIC Red and Yellow books.",
  skills: ["FIDIC", "Claims", "Procurement"],
  languages: [{ name: "French" }, { name: "Dutch" }, { name: "English" }],
  education: [{ degree: "MSc", field: "Construction Law", school: "Norvale University" }],
  positions: [
    {
      title: "Senior Contract Manager",
      company: "Norvale Rail",
      from: 2020,
      to: null,
      description: "FIDIC contracts on railway signalling works. Claims with the client."
    },
    {
      title: "Procurement Lead",
      company: "Halden Infra",
      from: 2015,
      to: 2020,
      description: "Built the procurement function: tender process, supplier panel."
    },
    {
      title: "Buyer",
      company: "Kessel Works",
      from: 2011,
      to: 2015,
      description: "Purchasing of civil works packages."
    }
  ]
};
const jonas = {
  name: "Jonas Whitcombe",
  headline: "Junior Contract Analyst",
  location: "Namur",
  summary: "First role in contracts after an internship.",
  skills: ["Excel"],
  languages: ["English"],
  education: ["BSc Economics"],
  positions: [
    {
      title: "Junior Contract Analyst",
      company: "Norvale Rail",
      from: 2024,
      to: null,
      description: "Supports the contract team on a railway project."
    },
    {
      title: "Intern",
      company: "Norvale Rail",
      from: 2023,
      to: 2024,
      description: "Document control. Procurement files."
    }
  ]
};

// the logic: OR inside a group, AND between groups, NOT
const yearsProc = fix({
  kind: "calc",
  measure: "years",
  groups: [G("procurement", "purchasing", "buyer")],
  join: "and",
  steps: ST([
    [0, 0],
    [1, 3],
    [3, 6],
    [5, 8],
    [8, 10]
  ]),
  min: 3
});
let r = D.part(yearsProc, maya);
say(
  r.v === 9 && r.kept.length === 2 && r.pts === 10,
  "OR inside a group: 2 of 3 roles kept, 5 + 4 = 9 years, 9 years gives 10 points",
  { v: r.v, kept: r.kept, pts: r.pts }
);
const both = fix({
  kind: "calc",
  measure: "years",
  groups: [G("procurement", "purchasing"), G("tender")],
  join: "and",
  steps: ST([
    [0, 0],
    [3, 6]
  ])
});
r = D.part(both, maya);
say(
  r.v === 5 && r.kept.length === 1,
  "AND between groups: only the role with procurement AND tender is kept (5 years)",
  { v: r.v, kept: r.kept }
);
r = D.part({ ...both, join: "or" }, maya);
say(r.v === 9, "the same groups joined by OR keep 2 roles (9 years)", r.v);
const noIntern = fix({
  kind: "calc",
  measure: "years",
  groups: [G("procurement", "contract"), N("intern")],
  join: "and",
  steps: ST([
    [0, 0],
    [1, 5]
  ])
});
r = D.part(noIntern, jonas, AT);
say(r.v === 2 && r.kept.length === 1, "NOT: the intern role is left out, 2 years remain", { v: r.v, kept: r.kept });
r = D.part(
  { kind: "calc", measure: "flag", secs: ["lang"], groups: [G("french"), G("dutch")], join: "and", min: 1 },
  maya
);
const r2 = D.part(
  fix({ kind: "calc", measure: "flag", secs: ["lang"], groups: [G("french"), G("dutch")], join: "and", min: 1 }),
  jonas
);
say(
  r.pass === true && r2.pass === false,
  "true or false in one section: French AND Dutch passes for one person, fails for the other",
  [r.pass, r2.pass]
);
r = D.part(
  {
    kind: "calc",
    measure: "found",
    secs: [],
    groups: [G("FIDIC"), G("NEC"), G("arbitration")],
    steps: ST([
      [0, 0],
      [1, 6],
      [2, 10]
    ])
  },
  maya
);
say(
  r.v === 1 && r.pts === 6 && r.found.join() === "FIDIC",
  "count of groups found on the whole profile: 1 of 3 gives 6 points",
  { v: r.v, pts: r.pts, found: r.found }
);
r = D.part(
  {
    kind: "calc",
    measure: "total",
    steps: ST([
      [0, 0],
      [5, 6],
      [12, 10]
    ])
  },
  maya,
  AT
);
say(r.v === 15 && r.pts === 10, "total years: 2011 to 2026 = 15 years", r.v);
say(
  D.part(
    { kind: "calc", measure: "years", groups: [G("rail")], join: "and" },
    {
      positions: [
        { title: "Rail lead", from: 2018, to: 2022 },
        { title: "Rail adviser", from: 2020, to: 2024 }
      ]
    }
  ).v === 6,
  "two roles at the same time count once: 2018 to 2024 = 6 years"
);
say(
  D.part({ kind: "calc", measure: "level", min: 2 }, maya).pass &&
    !D.part({ kind: "calc", measure: "level", min: 2 }, jonas).pass,
  "seniority level: Senior passes at Senior or above, Junior fails"
);

// read by Moonshine: several sections, a computed filter, not read yet
const readPart = {
  kind: "read",
  key: "structure",
  secs: ["exp", "about"],
  only: true,
  ask: "Did the person structure a procurement function?",
  levels: ST([
    [0, 0],
    [5, 5],
    [10, 10]
  ]).map(x => ({ s: x.s, t: "level " + x.s }))
};
const crit = { id: "k", type: "nice", w: 30, mix: "avg", parts: [yearsProc, readPart], rules: [] };
let c = D.crit(crit, maya, { readings: { structure: 9 } });
say(
  c.score === 9.5 && c.expr === "(10 + 9) / 2 = 9.5" && c.parts[1].roles.length === 2,
  "computed and read add up: (10 + 9) / 2 = 9.5, Moonshine reads only the 2 kept roles",
  { score: c.score, expr: c.expr }
);
c = D.crit(crit, maya, {});
say(
  c.pending === true && c.parts[1].pending === true,
  "with no reading the part says not read yet and the criterion is pending"
);
const none = {
  name: "No match",
  positions: [{ title: "Site engineer", from: 2019, to: null, description: "Concrete works." }]
};
c = D.crit(crit, none, { readings: { structure: 8 } });
say(
  c.parts[1].skipped === true && c.score === 0,
  "the computed filter keeps no role: Moonshine reads nothing and the score is 0",
  { skipped: c.parts[1].skipped, score: c.score }
);
c = D.crit({ ...crit, mix: "min" }, maya, { readings: { structure: 4 } });
say(c.score === 4, "lowest of the parts: 4", c.score);
c = D.crit(
  {
    ...crit,
    mix: "w",
    parts: [
      { ...yearsProc, share: 25 },
      { ...readPart, share: 75 }
    ]
  },
  maya,
  { readings: { structure: 4 } }
);
say(c.score === 5.5, "weighted average 25% and 75%: 10 × 25% + 4 × 75% = 5.5", c.score);

// IF rules
c = D.crit({ ...crit, rules: [{ on: "total", cmp: "lt", n: 20, act: "cap", v: 6 }] }, maya, {
  readings: { structure: 9 }
});
say(c.score === 6 && c.fired.length === 1, "IF total years < 20 THEN at most 6: 9.5 becomes 6", {
  score: c.score,
  fired: c.fired
});
c = D.crit({ ...crit, rules: [{ on: 0, cmp: "lt", n: 1, act: "zero" }] }, maya, { readings: { structure: 9 } });
say(c.score === 9.5 && c.fired.length === 0, "an IF rule whose condition is false changes nothing");

// a need: the gate, then the points
const need = [
  {
    id: "m1",
    type: "must",
    parts: [
      fix({ kind: "calc", measure: "flag", secs: ["lang"], groups: [G("french"), G("dutch")], join: "and", min: 1 })
    ]
  },
  {
    id: "m2",
    type: "must",
    gate: "any",
    parts: [
      { kind: "calc", measure: "flag", secs: ["edu"], groups: [G("master", "msc")], join: "and", min: 1 },
      { kind: "calc", measure: "total", min: 8 }
    ]
  },
  { id: "n1", type: "nice", w: 30, parts: [yearsProc] },
  {
    id: "n2",
    type: "nice",
    w: 10,
    parts: [
      {
        kind: "calc",
        measure: "found",
        secs: [],
        groups: [G("FIDIC"), G("NEC")],
        steps: ST([
          [0, 0],
          [1, 6],
          [2, 10]
        ])
      }
    ]
  }
];
let m = D.match(need, maya, {});
say(m.gate.pass === true && m.score === 90, "the gate passes and the match is (10 × 30 + 6 × 10) / 40 = 9 of 10 = 90", {
  gate: m.gate,
  score: m.score
});
m = D.match(need, jonas, {});
say(
  m.gate.pass === false && m.gate.failed.join() === "m1,m2" && m.score === 0,
  "a person who fails a must-have leaves the list: score 0, both failed must-haves named",
  { gate: m.gate, score: m.score }
);
say(
  /procurement or purchasing or buyer/.test(D.sentence(yearsProc)) && /only the roles/.test(D.sentence(readPart)),
  "each part reads as one plain sentence"
);
console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all checks pass");
process.exit(bad ? 1 : 0);
