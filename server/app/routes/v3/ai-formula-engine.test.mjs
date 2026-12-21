// node --test ai-formula-engine.test.mjs : the server finds and loads the rule engine of the pages (public/app/ui/decide.js).
// The cut moved the page folder (public/<seed app>/app/ui -> public/app/ui); a wrong DECIDE_FILES path makes the formula
// check skip the run silently (validateFormula answers ran: false). This test fails in that case.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DECIDE_FILES, loadDecide, validateFormula } from "./_ai-formula.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

test("the first engine file is public/app/ui/decide.js and it is on disk", () => {
  assert.equal(path.relative(REPO, DECIDE_FILES[0]), path.join("public", "app", "ui", "decide.js"));
  assert.ok(existsSync(DECIDE_FILES[0]), `${DECIDE_FILES[0]} is not on disk`);
});

test("the engine loads and answers crit(); a formula is run by it (ran: true)", () => {
  const D = loadDecide();
  assert.ok(D, "loadDecide() found no engine");
  assert.equal(typeof D.crit, "function");
  const f = {
    type: "must",
    parts: [
      {
        kind: "calc",
        measure: "flag",
        secs: ["lang"],
        groups: [{ words: ["French"] }, { words: ["Dutch"] }],
        join: "and",
        min: 1
      }
    ]
  };
  const r = validateFormula(f, { kind: "must" });
  assert.equal(r.ok, true, r.fault);
  assert.equal(r.ran, true, "the formula was not run by the engine");
});

test("control: with no engine file, loadDecide answers null", () => {
  assert.equal(loadDecide([path.join(REPO, "no-such-folder", "decide.js")]), null);
});
