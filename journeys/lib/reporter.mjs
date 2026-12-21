/* The runner's reporter. It prints one line per named step as it ends, and for each failing test:

     FAIL J3#4 runs git push
       journey J3, step 4 (journeys/specs/J3.spec.mjs:41)
       assertion: <the first line of the error: the message given to expect(), or the thrown text>

   A failure outside any named step prints "FAIL J3 (no named step)". At the end it prints the totals
   and writes JOURNEYS_RUN_DIR/results.json. The last line before the runner's own lines is
   "journeys: <passed> passed, <failed> failed, <skipped> did not run". */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { keyOfSpec } from "./ids.mjs";
import { REPO } from "./repo-copy.mjs";

const STEP = /^([A-Za-z][A-Za-z0-9-]*)#(\d+) (.*)$/s;
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g;
const clean = s => String(s ?? "").replace(ANSI, "");
const rel = f => (f ? path.relative(REPO, f) : "");

export default class JourneyReporter {
  constructor() {
    this.stepsFailed = new Map(); // test id -> first named step that failed
    this.rows = [];
    this.counts = { passed: 0, failed: 0, skipped: 0 };
  }

  printsToStdio() {
    return true;
  }

  onBegin(config, suite) {
    const files = new Set(suite.allTests().map(t => rel(t.location.file)));
    console.log(`journeys: ${suite.allTests().length} tests in ${files.size} files`);
  }

  onStepEnd(test, result, step) {
    const m = STEP.exec(step.title);
    if (!m) return;
    const failed = Boolean(step.error);
    if (failed && !this.stepsFailed.has(test.id))
      this.stepsFailed.set(test.id, {
        id: `${m[1]}#${m[2]}`,
        journey: m[1],
        number: Number(m[2]),
        words: m[3],
        error: step.error,
        location: step.location
      });
    console.log(`  ${failed ? "not ok" : "ok    "} ${m[1]}#${m[2]} ${m[3]} (${step.duration} ms)`);
  }

  onTestEnd(test, result) {
    const file = test.location.file;
    const journey = keyOfSpec(file);
    const row = { journey, file: rel(file), title: test.title, status: result.status, durationMs: result.duration };
    if (result.status === "skipped") {
      this.counts.skipped += 1;
    } else if (result.status === "passed" || result.status === test.expectedStatus) {
      this.counts.passed += 1;
    } else {
      this.counts.failed += 1;
      const s = this.stepsFailed.get(test.id);
      const err = s?.error ?? result.error ?? result.errors?.[0];
      const message = (
        clean(err?.message)
          .split("\n")
          .find(l => l.trim()) ?? "(no message)"
      ).replace(/^Error: /, "");
      const loc = s?.location ?? err?.location ?? test.location;
      const where = `${rel(loc.file)}:${loc.line}`;
      if (s) {
        console.log(`FAIL ${s.id} ${s.words}`);
        console.log(`  journey ${s.journey}, step ${s.number} (${where})`);
        Object.assign(row, { step: s.id, words: s.words });
      } else {
        console.log(`FAIL ${journey} (no named step): ${test.title}`);
        console.log(`  journey ${journey} (${where})`);
      }
      console.log(`  assertion: ${message}`);
      for (const l of clean(err?.message).split("\n")) {
        if (/^\s*(Expected|Received)\b/.test(l)) console.log(`    ${l.trim()}`);
      }
      if (result.status === "timedOut") console.log("  the test ran out of time");
      Object.assign(row, { assertion: message, where });
    }
    this.rows.push(row);
  }

  onStdOut(chunk) {
    process.stdout.write(`  | ${String(chunk).trimEnd().split("\n").join("\n  | ")}\n`);
  }

  onStdErr(chunk) {
    process.stdout.write(`  ! ${String(chunk).trimEnd().split("\n").join("\n  ! ")}\n`);
  }

  onError(error) {
    console.log(`journeys: runner error: ${clean(error.message).split("\n")[0]}`);
  }

  onEnd(result) {
    console.log(
      `journeys: ${this.counts.passed} passed, ${this.counts.failed} failed, ${this.counts.skipped} did not run (${result.status})`
    );
    const dir = process.env.JOURNEYS_RUN_DIR;
    if (dir)
      writeFileSync(
        path.join(dir, "results.json"),
        `${JSON.stringify({ counts: this.counts, status: result.status, tests: this.rows }, null, 2)}\n`
      );
  }
}
