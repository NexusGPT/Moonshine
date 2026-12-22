/* The calibration engine refuses an answer it cannot read with its own error (CalibError, a code and a plain sentence) and
   keeps the session as it was; people with the same scores get their own words; the calibration screen's replay of a saved
   list skips an answer the engine refuses and opens with the others. Invented people only.
   Run: node --test public/app/ui/calib-refusals.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page files are plain browser scripts: each runs in a context whose window receives what it defines */
const load = (win, file) => {
  const ctx = vm.createContext({ window: win, document: { addEventListener() {} }, setTimeout, clearTimeout, console });
  vm.runInContext(scriptOf(path.join(HERE, file)), ctx);
  return win;
};
const quiet = () => ({ addEventListener() {}, removeEventListener() {} });
/* values made inside a context carry its own prototypes: compare them as plain data */
const here = v => JSON.parse(JSON.stringify(v));
const Engine = load(quiet(), "calib-engine.js").CalibEngine;

const criteria = [
  { id: "c1", name: "Invented skill one", w0: 50 },
  { id: "c2", name: "Invented skill two", w0: 50 }
];
const person = (id, a, b) => ({ id, scores: { c1: a, c2: b }, musts: {} });
const people = [person("p1", 8, 2), person("p2", 3, 9), person("p3", 6, 6), person("p4", 5, 5), person("p5", 5, 5)];
const fresh = () => Engine.create({ criteria, musts: [], people, options: { seed: 1 } });
const refusal = fn => {
  try {
    fn();
  } catch (e) {
    return { name: e.name, code: e.code, isError: e instanceof Engine.CalibError, message: e.message };
  }
  return null;
};

test("four bad inputs are refused with a CalibError code; the session keeps its answers", () => {
  const s = fresh();
  s.answer({ ids: ["p1", "p2"], best: "p1" });
  const before = JSON.stringify(s.state());
  const got = {
    unknown: refusal(() => s.answer({ ids: ["p1", "p-invented-none"], best: "p1" })),
    notInSet: refusal(() => s.answer({ ids: ["p3", "p4"], best: "p1" })),
    badSize: refusal(() => s.nextSet(5)),
    pairAgain: refusal(() => s.answer({ ids: ["p2", "p1"], best: "p2" })),
    previewAgain: refusal(() => s.preview({ ids: ["p1", "p2"], best: "p2" }))
  };
  assert.deepEqual(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v && [v.name, v.code, v.isError]])), {
    unknown: ["CalibError", "unknown-person", true],
    notInSet: ["CalibError", "not-in-set", true],
    badSize: ["CalibError", "bad-size", true],
    pairAgain: ["CalibError", "pair-again", true],
    previewAgain: ["CalibError", "pair-again", true]
  });
  assert.ok(got.pairAgain);
  assert.match(got.pairAgain.message, /already compared in answer 1/);
  assert.equal(JSON.stringify(s.state()), before, "nothing of the session changed");
});

test("an answer on people with the same scores says so, not 'this answer agrees'", () => {
  const r = fresh().answer({ ids: ["p4", "p5"], best: "p4" });
  const said = Engine.words(r).join(" ");
  assert.match(said, /same scores on every criterion/);
  assert.doesNotMatch(said, /this answer agrees/);
});

test("the calibration screen's replay skips the answer the engine refuses and opens with the others", () => {
  const win = load(Object.assign(quiet(), { CalibEngine: Engine }), "calib-dock.js");
  const ctl = win.O01CALDOCK.create({
    people,
    criteria,
    musts: [],
    saved: [
      { a: "p1", b: "p2", k: "A", noReason: true },
      { a: "p2", b: "p1", k: "A", noReason: true },
      { a: "p3", b: "p4", k: "B", noReason: true }
    ]
  });
  assert.deepEqual(here(ctl.list().map(e => `${e.a}-${e.b}`)), ["p1-p2", "p3-p4"], "the accepted answers");
  assert.deepEqual(
    here(ctl.session.replayRefused),
    [{ a: "p2", b: "p1", code: "pair-again" }],
    "the refused one, counted"
  );
});
