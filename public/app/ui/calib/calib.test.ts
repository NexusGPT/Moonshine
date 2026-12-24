/* The calibration: the formula refuses an answer it cannot read and keeps the session as it was, a saved list opens without the answers it
   refuses, and what was said of one person alone moves no weight by itself. Invented people only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCalibration } from "./calib.ts";
import { CalibError, createSession } from "./engine.ts";
import { createPair } from "./pair.ts";
import { createReview, propose } from "./review.ts";
import type { Review, Weights } from "./types.ts";

const criteria = [
  { id: "c1", name: "French", w0: 50 },
  { id: "c2", name: "Dutch", w0: 50 }
];
const person = (id: string, a: number, b: number) => ({ id, scores: { c1: a, c2: b }, musts: {} });
const people = [person("p1", 8, 2), person("p2", 3, 9), person("p3", 6, 6), person("p4", 5, 5), person("p5", 5, 5)];
const quiet = () => {};

test("bad inputs are refused with a CalibError code; the session keeps its answers", () => {
  const s = createSession(criteria, [], people);
  s.answer({ ids: ["p1", "p2"], best: "p1" });
  const before = JSON.stringify(s.state());
  for (const [answer, code] of [
    [{ ids: ["p1", "p-invented-none"], best: "p1" }, "unknown-person"],
    [{ ids: ["p3", "p4"], best: "p1" }, "not-in-set"],
    [{ ids: ["p2", "p1"], best: "p2" }, "pair-again"]
  ] as const)
    assert.throws(
      () => s.answer({ ...answer, ids: [...answer.ids] }),
      e => e instanceof CalibError && e.code === code,
      code
    );
  assert.equal(JSON.stringify(s.state()), before, "nothing of the session changed");
});

test("an answer on people with the same scores says so", () => {
  const said = createSession(criteria, [], people)
    .answer({ ids: ["p4", "p5"], best: "p4" })
    .flags.join(" ");
  assert.match(said, /same scores on every criterion/);
});

test("a saved list opens without the answer the formula refuses, and with the others", () => {
  const two = createPair(
    {
      people,
      criteria,
      musts: [],
      saved: [
        { a: "p1", b: "p2", k: "A", noReason: true },
        { a: "p2", b: "p1", k: "A", noReason: true },
        { a: "p3", b: "p4", k: "B", noReason: true }
      ]
    },
    quiet
  );
  assert.deepEqual(
    two.list.map(e => `${e.a}-${e.b}`),
    ["p1-p2", "p3-p4"]
  );
  assert.deepEqual(two.refused, [{ a: "p2", b: "p1", code: "pair-again" }]);
});

const no = { verdict: "no", reasons: ["French"] };
test("one answer, uncertainty, a tie and a mandatory reason cannot move the weights", () => {
  const other = { verdict: "yes", reasons: ["Dutch"] };
  for (const answers of [
    [no],
    [no, { ...no, verdict: "unsure" }],
    [no, no, other, other],
    [no, no].map(r => ({ ...r, reasons: ["Location"] }))
  ])
    assert.equal(propose(criteria, answers), null);
});
test("rounding a proposal preserves the total and leaves unused criteria out", () => {
  const split = [25, 0, 25, 25, 25].map((w0, id) => ({ id: String(id), name: id ? String(id) : "French", w0 })),
    result = propose(split, [no, no]);
  assert.ok(result);
  assert.equal(result.weights[0], 30);
  assert.equal(result.weights[1], 0);
  assert.equal(
    Object.values(result.weights).reduce((a, b) => a + b),
    100
  );
});

function session(ids: string[], reviews: Review[] = []) {
  const writes: { records: Review[]; weights: Weights | null }[] = [],
    one = createReview(
      {
        people: ids.map(id => ({ id, scores: {} })),
        criteria,
        musts: [],
        reviews,
        onReview: (records, weights) => writes.push({ records, weights })
      },
      quiet
    );
  return { one, writes };
}
test("two rejections survive a reorder and never imply a winner or an automatic edit", () => {
  const { one, writes } = session(["one", "two"]);
  for (const id of ["one", "two"]) {
    assert.equal(one.person()?.id, id);
    one.verdict("no");
    one.reason("French");
    one.save();
  }
  assert.equal(writes[1].weights, null);
  const again = session(["two", "one"], writes[1].records);
  assert.equal(again.one.seen().length, 2);
  again.one.apply();
  assert.deepEqual(again.writes[0].weights, { c1: 55, c2: 45 });
  assert.equal(criteria[0].w0, 50);
});
test("an unfinished review cannot be lost by undoing another decision, by the summary or by comparing two", () => {
  const calibration = createCalibration({ people, criteria, musts: [] }, quiet),
    { one } = calibration;
  one.verdict("no");
  one.save();
  one.verdict("unsure");
  for (const leave of [one.undo, () => one.show(true), calibration.compare]) {
    one.view.warn = false;
    leave();
    assert.equal(one.view.warn, true);
    assert.equal(one.now.verdict, "unsure");
    assert.equal(one.person()?.id, "p2");
    assert.equal(calibration.two(), null);
  }
  one.clear();
  one.show(true);
  assert.equal(one.view.summary, true);
});
test("undo gives back the verdict, the reasons and the note", () => {
  const { one, writes } = session(["one"]);
  one.verdict("yes");
  one.reason("French");
  one.note("Calm");
  one.save();
  one.undo();
  assert.deepEqual(writes.at(-1)?.records, []);
  assert.deepEqual([one.now.verdict, [...one.now.reasons], one.now.note], ["yes", ["French"], "Calm"]);
});
