// The card "What matters for this hire?" on an invented hiring brief.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chosen, decide, question, questions, rows } from "./clarify.ts";

type Assessed = Parameters<typeof rows>[0];
const state = (): Assessed => ({
  jd: "French required. Dutch preferred. Available within 30 days. No degree required.",
  ai: "ok",
  aiSample: true,
  ac: [],
  calls: [],
  w: {},
  pick: null,
  undo: null,
  dtouch: false,
  wby: null
});

test("only matching follow-ups retain their answers on a fresh reading", () => {
  const held = [
    { text: "Start date?", answer: "March" },
    { text: "Old?", answer: "No" }
  ];
  assert.deepEqual(questions(held, ["Start date?", "", null, "Remote?", "Remote?"]), [
    { text: "Start date?", answer: "March" },
    { text: "Remote?", answer: "" }
  ]);
  assert.equal(questions(held, undefined).length, 0);
});

test("sample excerpts require a decision and never turn a waived degree into a must-have", () => {
  const s = state();
  assert.deepEqual(
    rows(s).map(c => c.name),
    ["French required", "Dutch preferred", "Available within 30 days"]
  );
  assert.equal(question(s, rows(s)[2]), "Can you confirm this on the first call?");
  assert.equal(s.ac.length, 0);
  s.aiSample = false;
  assert.equal(rows(s).length, 0);
});

test("an essential call question survives a draft reload outside the assessment", () => {
  const s = state();
  decide(s, rows(s)[2], "callMust", () => assert.fail("no weights changed"));
  const restored: Assessed = JSON.parse(JSON.stringify(s));
  assert.equal(restored.calls[0].callMust, true);
  assert.equal(restored.ac.length, 0);
  assert.equal(rows(restored).length, 3);
  assert.equal(chosen(restored, restored.calls[0]), "callMust");
  decide(restored, restored.calls[0], "must", () => {});
  assert.equal(restored.calls.length, 0);
  assert.equal(restored.ac[0].must, true);
  assert.equal(Object.keys(restored.w).length, 0);
});

test("moving a scored criterion to the call removes its weight and invalidates earlier calibration", () => {
  const s = state();
  const criterion = { id: "a1", name: "Dutch preferred", quote: "Dutch preferred", drafted: true };
  s.ac.push(criterion);
  s.w.a1 = 100;
  s.pick = { list: [{ a: "1", b: "2", k: "A" }] };
  let changed = false;
  decide(s, criterion, "call", () => {
    changed = true;
  });
  assert.ok(changed);
  assert.equal(s.pick, null);
  assert.equal(s.w.a1, undefined);
  assert.equal(s.calls[0].quote, criterion.quote);
  assert.equal(s.ac.length, 0);
});

test("editing a priority keeps individual reviews and does not repeat an approved suggestion", () => {
  const s = state();
  const reviews = ["1", "2"].map(id => ({ id, label: "", verdict: "no", reasons: [], note: "" }));
  s.pick = { list: [{ a: "1", b: "2", k: "A" }], reviews, applied: 2, w0: { a: 50 } };
  decide(s, rows(s)[0], "important", () => {});
  assert.deepEqual(s.pick, { list: [], reviews, applied: 2 });
});

test("a new important criterion gets twice a nice-to-have's starting share before normalization", () => {
  const s = state();
  decide(s, rows(s)[1], "nice", () => {});
  decide(
    s,
    rows(s).find(c => c.name === "French required"),
    "important",
    () => {}
  );
  const [first, second] = s.ac;
  assert.equal(s.w[second.id], 2 * s.w[first.id]);
  assert.equal(rows(s).length, 3);
});
