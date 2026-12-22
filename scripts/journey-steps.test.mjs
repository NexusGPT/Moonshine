/* node --test scripts/journey-steps.test.mjs
   The journey steps file: its parse on an invented journey list, its fallback when the journey list is absent, and,
   where docs/JOURNEYS.md exists, that journeys/steps.json is up to date (skipped where it does not, as in a public copy). */

import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { JOURNEYS_MD, ROOT, headsOfText, readJourneySource, stepsFileOf, stepsOfText } from "./journey-steps.mjs";

const INVENTED = [
  "# Journeys (invented for this test)",
  "",
  "## J7: Plant an invented garden   (roles: gardener)",
  "",
  "| Step | Who | Where | When | From | Does | Other |",
  "|---|---|---|---|---|---|---|",
  "| J7.1 | gardener · opens | screen | first | nothing | clicks `Plant` ?Q3 | none |",
  "| J7.2 | gardener · waters | screen | then | a bed | waters the invented bed | none |",
  "| J7.3 | gardener · rests | screen | then | a bed |  | none |",
  "",
  "## J8: Pick invented apples   (roles: picker)",
  ""
].join("\n");

test("the words of each step come from the does column, without backticks and ?Q marks", () => {
  assert.deepEqual(stepsOfText(INVENTED), { "J7#1": "clicks Plant", "J7#2": "waters the invented bed" });
  assert.deepEqual(headsOfText(INVENTED), ["J7", "J8"]);
});

test("the file holds the heads and the steps", () => {
  const doc = JSON.parse(stepsFileOf(INVENTED));
  assert.deepEqual(doc.heads, ["J7", "J8"]);
  assert.equal(doc.steps["J7#2"], "waters the invented bed");
});

test("the source is the journey list when it exists, else the steps file, else nothing", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "journey-steps-"));
  try {
    const md = path.join(dir, "JOURNEYS.md");
    const json = path.join(dir, "steps.json");
    assert.equal(readJourneySource({ md, json }), null);
    writeFileSync(json, stepsFileOf(INVENTED));
    const fromJson = readJourneySource({ md, json });
    assert.ok(fromJson);
    assert.equal(fromJson.from, json);
    assert.equal(fromJson.steps["J7#1"], "clicks Plant");
    writeFileSync(md, INVENTED.replace("waters the invented bed", "rakes the invented bed"));
    const fromMd = readJourneySource({ md, json });
    assert.ok(fromMd);
    assert.equal(fromMd.from, md);
    assert.equal(fromMd.steps["J7#2"], "rakes the invented bed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("--check fails on a stale steps file and passes on a fresh one (an invented copy)", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "journey-steps-copy-"));
  try {
    mkdirSync(path.join(dir, "scripts"));
    mkdirSync(path.join(dir, "docs"));
    mkdirSync(path.join(dir, "journeys"));
    const script = path.join(dir, "scripts", "journey-steps.mjs");
    copyFileSync(path.join(ROOT, "scripts", "journey-steps.mjs"), script);
    writeFileSync(path.join(dir, "docs", "JOURNEYS.md"), INVENTED);
    writeFileSync(path.join(dir, "journeys", "steps.json"), "{}\n");
    const stale = spawnSync(process.execPath, [script, "--check"], { encoding: "utf8" });
    assert.equal(stale.status, 1, stale.stdout);
    assert.match(stale.stdout, /is stale/);
    const write = spawnSync(process.execPath, [script], { encoding: "utf8" });
    assert.equal(write.status, 0, write.stdout);
    const fresh = spawnSync(process.execPath, [script, "--check"], { encoding: "utf8" });
    assert.equal(fresh.status, 0, fresh.stdout);
    rmSync(path.join(dir, "docs", "JOURNEYS.md"));
    const none = spawnSync(process.execPath, [script, "--check"], { encoding: "utf8" });
    assert.equal(none.status, 0, none.stdout);
    assert.match(none.stdout, /no docs\/JOURNEYS\.md here/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("journeys/steps.json is up to date with docs/JOURNEYS.md", {
  skip: existsSync(JOURNEYS_MD) ? false : "no docs/JOURNEYS.md in this copy"
}, () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "journey-steps.mjs"), "--check"], {
    encoding: "utf8"
  });
  assert.equal(r.status, 0, r.stdout);
});

test("the passing list: each journey has its spec file, a range and step words", async () => {
  const { passingList } = await import("../journeys/run.mjs");
  const list = passingList();
  assert.ok(list.length > 0, "journeys/passing.json lists no journey");
  const source = readJourneySource();
  assert.ok(source);
  const ids = JSON.parse(readFileSync(path.join(ROOT, "journeys", "ids.json"), "utf8"));
  for (const j of list) {
    assert.ok(
      existsSync(path.join(ROOT, "journeys", "specs", `${j}.spec.mjs`)),
      `${j}: no journeys/specs/${j}.spec.mjs`
    );
    assert.ok(ids.ranges?.[j], `${j}: no range in journeys/ids.json`);
    assert.ok(source.heads.includes(j), `${j}: not a journey of ${path.relative(ROOT, source.from)}`);
  }
});

test("a journey that passed whole outside the list is named; a failed or listed one is not", async () => {
  const { passedOutsideList, passingList } = await import("../journeys/run.mjs");
  const results = {
    tests: [
      { journey: "J91", status: "passed" },
      { journey: "J92", status: "failed" },
      { journey: "J93", status: "passed" },
      { journey: "J93", status: "timedOut" },
      { journey: "J10", status: "passed" },
      { journey: "crm-door", status: "passed" }
    ]
  };
  assert.deepEqual(passedOutsideList(results, ["J10"]), ["J91"]);
  const dir = mkdtempSync(path.join(os.tmpdir(), "journeys-passing-"));
  try {
    const bad = path.join(dir, "passing.json");
    writeFileSync(bad, JSON.stringify({ journeys: ["J3", "three"] }));
    assert.throws(() => passingList(bad), /list of journey names/);
    assert.throws(() => passingList(path.join(dir, "absent.json")), /no journeys\/passing\.json/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the survey counts each step: held, failed, or not run (which does not hold either)", async () => {
  const { surveyOf, surveyLineOf } = await import("../journeys/run.mjs");
  const steps = { "J91#1": "plants", "J91#2": "waters", "J91#3": "picks", "J91#4": "rests", "J92#1": "opens" };
  const lines = [
    { journey: "J91", step: 1, hold: true },
    { journey: "J91", step: 2, hold: false, message: "invented failure" },
    { journey: "J91", step: 3, hold: true },
    { journey: "J93", step: 1, hold: true }
  ];
  const s = surveyOf(lines, steps, ["J91", "J92"]);
  assert.equal(s.hold, 2);
  assert.equal(s.all, 5);
  assert.equal(surveyLineOf(s.rows[0]), "J91: 2 of 4 steps hold; fail #2; did not run #4");
  assert.equal(surveyLineOf(s.rows[1]), "J92: 0 of 1 steps hold; did not run #1");
  assert.equal(s.rows[0].messages[2], "invented failure");
});
