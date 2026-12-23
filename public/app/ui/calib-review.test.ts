import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { createReview, propose } from "./calib-review.ts";
import type { CalibReviewRecord } from "./calib-review.ts";
import { el } from "../../../server/page-of.ts";

const criteria = [
  { id: "a", name: "French", w0: 50 },
  { id: "b", name: "Dutch", w0: 50 }
];
const no = { verdict: "no", reasons: ["French"] };

test("one answer, uncertainty, a tie and a mandatory reason cannot move the weights", () => {
  const other = { verdict: "yes", reasons: ["Dutch"] };
  for (const answers of [
    [no],
    [no, { ...no, verdict: "unsure" }],
    [no, no, other, other],
    [no, no].map(r => ({ ...r, reasons: ["Location"] }))
  ]) {
    assert.equal(propose(criteria, answers), null);
  }
});

test("rounding a proposal preserves the total and leaves unused criteria out", () => {
  const split = [25, 0, 25, 25, 25].map((w0, id) => ({ id: String(id), name: id ? String(id) : "French", w0 }));
  const result = propose(split, [no, no]);
  assert.ok(result);
  assert.equal(result.weights[0], 30);
  assert.equal(result.weights[1], 0);
  assert.equal(
    Object.values(result.weights).reduce((a, b) => a + b),
    100
  );
});

function session(ids, reviews: CalibReviewRecord[] = []) {
  const dom = new JSDOM("<main></main>");
  const root = el(dom.window.document, "main");
  root.scrollIntoView = () => {};
  const writes: { records: CalibReviewRecord[]; weights: { [criterionId: string]: number } | null }[] = [];
  const ctl = createReview(
    {
      people: ids.map(id => ({ id, scores: {} })),
      criteria,
      musts: [],
      reviews,
      compare() {},
      renderProfile(el, person) {
        el.textContent = person.id;
        return undefined;
      },
      onReview(records, weights) {
        writes.push({ records, weights });
      }
    },
    text => String(text).replaceAll("<", "&lt;")
  );
  ctl.mount(root);
  const click = action => el(root, `[data-review="${action}"]`).click();
  return { root, click, writes };
}

test("two rejections survive a reorder and never imply a winner or an automatic edit", () => {
  const { root, click, writes } = session(["one", "two"]);
  for (const id of ["one", "two"]) {
    assert.equal(el(root, "[data-cd-col]").textContent, id);
    click("no");
    click("reason");
    const note = el(root, "textarea");
    const win = note.ownerDocument.defaultView;
    assert.ok(win && note instanceof win.HTMLTextAreaElement);
    note.value = `<img> ${id}`;
    note.dispatchEvent(new win.Event("input"));
    click("save");
  }
  assert.equal(writes.length, 2);
  assert.equal(writes[1].weights, null);
  assert.deepEqual(
    writes[1].records.map(r => [r.id, r.verdict]),
    [
      ["one", "no"],
      ["two", "no"]
    ]
  );
  const restored = session(["two", "one"], writes[1].records);
  assert.equal(restored.root.querySelectorAll(".crv-record").length, 2);
  assert.equal(restored.root.querySelector("img"), null);
  restored.click("apply");
  assert.deepEqual(restored.writes[0].weights, { a: 55, b: 45 });
  assert.equal(criteria[0].w0, 50);
});

test("an unfinished review cannot be lost by switching views or undoing another decision", () => {
  const { root, click, writes } = session(["one", "two"]);
  click("no");
  click("save");
  click("unsure");
  for (const action of ["undo", "summary", "compare"]) {
    click(action);
    assert.equal(el(root, "[data-review-warning]").hidden, false);
    assert.equal(el(root, "[data-cd-col]").textContent, "two");
    assert.equal(writes.length, 1);
  }
  click("clear");
  click("summary");
  assert.equal(root.querySelectorAll(".crv-record").length, 1);
});

test("one person is enough and undo restores the verdict and reasons", () => {
  const { root, click, writes } = session(["one"]);
  click("yes");
  click("reason");
  click("save");
  click("undo");
  assert.deepEqual(writes.at(-1)?.records, []);
  for (const action of ["yes", "reason"])
    assert.equal(el(root, `[data-review="${action}"]`).getAttribute("aria-pressed"), "true");
});
