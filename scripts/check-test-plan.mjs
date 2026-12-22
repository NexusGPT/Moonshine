// Recounts the journey test design against docs/JOURNEYS.md and docs/RISKS.md.
// Run from the repository's root: node scripts/check-test-plan.mjs [--matrix]
// Bar 1: per journey, the step ids of docs/JOURNEYS.md against the rows of docs/test-plan/*.md (same ids, same count).
// Bar 4: every P0 and P1 row of docs/RISKS.md is named in a row's risk cell, or listed under
//        "## No journey can see this" in docs/TEST-PLAN.md.
// Also: every row has 8 cells, none empty.
// Bar 5: for the steps listed in docs/TEST-PLAN.md under "## Steps amended and signed on 9 December 2026", the row's expect message equals
//        "J<n>: expected: <the visible result of the step in docs/JOURNEYS.md>" (rule T5).
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

const tree = process.cwd();
const wantMatrix = process.argv.includes("--matrix");
const rd = (/** @type {string} */ p) => readFileSync(path.join(tree, p), "utf8");

/** @type {Map<string, string[]>} */
const journeys = new Map(); // J7 -> [ "J7#1", ... ]
for (const line of rd("docs/JOURNEYS.md").split("\n")) {
  const m = /^\| (J\d+)\.(\d+) \|/.exec(line);
  if (!m) continue;
  const lastCell = (
    line
      .trim()
      .replace(/\|\s*$/, "")
      .split("|")
      .pop() ?? ""
  ).trim();
  const id = m[1] + "#" + m[2];
  if (lastCell !== id) console.log("NOTE: JOURNEYS.md row " + m[1] + "." + m[2] + " ends with test id " + lastCell);
  if (!journeys.has(m[1])) journeys.set(m[1], []);
  journeys.get(m[1])?.push(id);
}

const risks = [];
for (const line of rd("docs/RISKS.md").split("\n")) {
  const m = /^\| (M\d+) \| (P\d) \|/.exec(line);
  if (m) risks.push({ id: m[1], rank: m[2] });
}

const dir = path.join(tree, "docs", "test-plan");
const files = existsSync(dir)
  ? readdirSync(dir)
      .filter(f => f.endsWith(".md"))
      .sort()
  : [];
const rows = new Map(); // J7 -> [ids]
const riskByJourney = new Map(); // M1 -> Map(J -> [ids])
const problems = [];
let rowCount = 0;
for (const f of files) {
  for (const line of readFileSync(path.join(dir, f), "utf8").split("\n")) {
    const m = /^\| (J\d+)#(\d+) \|/.exec(line);
    if (!m) continue;
    rowCount += 1;
    const cells = line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|\s*$/, "")
      .split(" | ")
      .map(c => c.trim());
    if (cells.length !== 8) problems.push(f + ": " + m[1] + "#" + m[2] + " has " + cells.length + " cells, wants 8");
    cells.forEach((c, i) => {
      if (!c) problems.push(f + ": " + m[1] + "#" + m[2] + " cell " + (i + 1) + " is empty");
    });
    const j = m[1];
    if (!rows.has(j)) rows.set(j, []);
    rows.get(j).push(j + "#" + m[2]);
    for (const r of (cells[1] || "").match(/M\d+/g) || []) {
      if (!riskByJourney.has(r)) riskByJourney.set(r, new Map());
      const mj = riskByJourney.get(r);
      if (!mj.has(j)) mj.set(j, []);
      mj.get(j).push(j + "#" + m[2]);
    }
  }
}

const unseen = new Set();
if (existsSync(path.join(tree, "docs", "TEST-PLAN.md"))) {
  const tp = rd("docs/TEST-PLAN.md");
  const start = tp.indexOf("## No journey can see this");
  if (start >= 0) {
    const rest = tp.slice(start + 5);
    const end = rest.indexOf("\n## ");
    const sec = end >= 0 ? rest.slice(0, end) : rest;
    for (const line of sec.split("\n")) {
      const m = /^\| (M\d+) \|/.exec(line);
      if (m) unseen.add(m[1]);
    }
  }
}

console.log("Bar 1: steps in docs/JOURNEYS.md against rows, per journey");
let equal = 0;
let designed = 0;
let steps = 0;
const order = [...journeys.keys()].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
for (const j of order) {
  const want = journeys.get(j) ?? [];
  const got = rows.get(j) || [];
  steps += want.length;
  const same = want.length === got.length && want.every(x => got.includes(x)) && new Set(got).size === got.length;
  if (got.length) designed += 1;
  if (same) equal += 1;
  console.log(j + " steps " + want.length + " rows " + got.length + " " + (same ? "equal" : "DIFFER"));
}
for (const j of rows.keys()) if (!journeys.has(j)) problems.push("rows for unknown journey " + j);

console.log("Bar 4: P0 and P1 risk rows placed");
const p01 = risks.filter(r => r.rank === "P0" || r.rank === "P1");
let placed = 0;
for (const r of risks) {
  const inRows = riskByJourney.get(r.id);
  const where = inRows ? [...inRows.keys()].join(", ") : "";
  const status =
    inRows && unseen.has(r.id)
      ? "rows + no-journey list"
      : inRows
        ? "rows"
        : unseen.has(r.id)
          ? "no-journey list"
          : "NOT PLACED";
  if ((r.rank === "P0" || r.rank === "P1") && status !== "NOT PLACED") placed += 1;
  console.log(r.id + " " + r.rank + " " + status + (where ? ": " + where : ""));
}
if (wantMatrix) {
  console.log("MATRIX");
  for (const r of risks) {
    const inRows = riskByJourney.get(r.id);
    const cells = inRows
      ? [...inRows.entries()]
          .sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)))
          .map(([, ids]) => ids.join(" "))
          .join(" · ")
      : "none";
    console.log("| " + r.id + " | " + r.rank + " | " + cells + " | " + (unseen.has(r.id) ? "yes" : "no") + " |");
  }
}
// Bar 5 (rule T5): for each step listed under "## Steps amended and signed on 9 December 2026" in docs/TEST-PLAN.md,
// the row's expect message (the quoted text after the last " · " of its fifth cell) is "J<n>: expected: <visible result>",
// the visible result cell of that step in docs/JOURNEYS.md.
console.log("Bar 5: the expect message of each signed step's row against its journey step's visible result");
const visible = new Map();
for (const line of rd("docs/JOURNEYS.md").split("\n")) {
  const m = /^\| (J\d+)\.(\d+) \|/.exec(line);
  if (m)
    visible.set(
      m[1] + "#" + m[2],
      line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|\s*$/, "")
        .split(" | ")
        .map(c => c.trim())[8]
    );
}
const messages = new Map();
for (const f of files) {
  for (const line of readFileSync(path.join(dir, f), "utf8").split("\n")) {
    const m = /^\| (J\d+#\d+) \|/.exec(line);
    if (!m) continue;
    const works =
      line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|\s*$/, "")
        .split(" | ")
        .map(c => c.trim())[4] || "";
    const i = works.lastIndexOf(' · "');
    messages.set(m[1], i >= 0 ? works.slice(i + 4).replace(/"\s*$/, "") : null);
  }
}
const SIGNED_HEAD = "## Steps amended and signed on 9 December 2026";
const tpText = existsSync(path.join(tree, "docs", "TEST-PLAN.md")) ? rd("docs/TEST-PLAN.md") : "";
const signedAt = tpText.indexOf(SIGNED_HEAD);
/** @type {string[]} */
let signedIds = [];
if (signedAt < 0)
  problems.push('docs/TEST-PLAN.md has no section "' + SIGNED_HEAD.slice(3) + '": the signed steps are not listed');
else {
  const rest = tpText.slice(signedAt + SIGNED_HEAD.length);
  const end = rest.indexOf("\n## ");
  signedIds = [...new Set((end >= 0 ? rest.slice(0, end) : rest).match(/J\d+#\d+/g) || [])];
}
let msgSame = 0;
for (const id of signedIds) {
  const want = visible.has(id) ? id.split("#")[0] + ": expected: " + visible.get(id) : null;
  const got = messages.has(id) ? messages.get(id) : undefined;
  if (want === null) {
    problems.push("signed step " + id + " is not a step of docs/JOURNEYS.md");
    continue;
  }
  if (got === undefined) {
    problems.push("signed step " + id + " has no row");
    continue;
  }
  if (got === want) {
    msgSame += 1;
    continue;
  }
  problems.push(
    "signed step " +
      id +
      ": the row's expect message differs from the journey's visible result: row \"" +
      got +
      '", journey "' +
      want +
      '"'
  );
}
console.log(
  "signed steps listed " +
    signedIds.length +
    "; row message equals the visible result " +
    msgSame +
    " of " +
    signedIds.length
);
for (const p of problems) console.log("PROBLEM " + p);
console.log(
  "RESULT: journeys equal " +
    equal +
    " of " +
    journeys.size +
    "; journeys designed " +
    designed +
    " of " +
    journeys.size +
    "; steps " +
    steps +
    ", rows " +
    rowCount +
    "; P0 and P1 risk rows placed " +
    placed +
    " of " +
    p01.length +
    "; row problems " +
    problems.length
);
