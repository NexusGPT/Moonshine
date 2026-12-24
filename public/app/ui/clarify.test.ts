// Invented hiring brief. Exercise the browser module without a live reader.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import type { NewNeedCriterion } from "../../../src/screen-types.ts";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

type Follow = { text: string; answer: string };
type Pick = { list: object[]; reviews?: { id: string; verdict: string }[]; applied?: number; w0?: { a: number } };
type S = {
  jd: string;
  ai: string;
  aiSample: boolean;
  autoRead?: string;
  ac: NewNeedCriterion[];
  calls: NewNeedCriterion[];
  w: { [id: string]: number };
  pick?: Pick | null;
  extra?: string;
};
type Clarify = {
  rows(s: S): NewNeedCriterion[];
  decide(s: S, row: NewNeedCriterion | undefined, choice: string, normalize: () => void): void;
  card(k: { ic(): string; esc(s: string): string }, s: S): string;
  questions(previous: Follow[], incoming: unknown): Follow[];
};
let aiOff = false;
const win: { NeedClarification?: Clarify; notReady: () => boolean } = { notReady: () => aiOff };
vm.runInNewContext(scriptOf(new URL("./clarify.ts", import.meta.url)), { window: win });
assert.ok(win.NeedClarification);
const { rows, decide, card, questions } = win.NeedClarification;

test("only matching follow-ups retain their answers on a fresh reading", () => {
  const held = [
    { text: "Start date?", answer: "March" },
    { text: "Old?", answer: "No" }
  ];
  const next = questions(held, ["Start date?", "", null, "Remote?", "Remote?"]);
  assert.deepEqual(JSON.parse(JSON.stringify(next)), [
    { text: "Start date?", answer: "March" },
    { text: "Remote?", answer: "" }
  ]);
  assert.equal(questions(held, undefined).length, 0);
});
const criteriaList = (): NewNeedCriterion[] => [];
const state = (): S => ({
  jd: "French required. Dutch preferred. Available within 30 days. No degree required.",
  ai: "ok",
  aiSample: true,
  ac: criteriaList(),
  calls: criteriaList(),
  w: {}
});
const kit = { ic: () => "", esc: s => s.replaceAll("<", "&lt;").replaceAll('"', "&quot;") };

test("sample excerpts require a decision and never turn a waived degree into a must-have", () => {
  const s = state();
  assert.deepEqual(
    Array.from(rows(s), c => c.name),
    ["French required", "Dutch preferred", "Available within 30 days"]
  );
  assert.match(card(kit, s), /confirm this on the first call/);
  assert.equal(s.ac.length, 0);
  s.aiSample = false;
  assert.equal(rows(s).length, 0);
});

test("with no AI connected the lines of the text are offered at once, as nothing else will read it", () => {
  const s = { ...state(), ai: "", aiSample: false };
  assert.equal(rows(s).length, 0, "an AI is connected and has not read it yet");
  aiOff = true;
  assert.deepEqual(
    Array.from(rows(s), c => c.name),
    ["French required", "Dutch preferred", "Available within 30 days"]
  );
  assert.equal(s.ac.length, 0, "nothing is a criterion until the person chooses");
  aiOff = false;
  s.autoRead = s.jd;
  assert.equal(rows(s).length, 3, "one connected over the page takes nothing away before it is asked to read");
  s.ai = "ok";
  assert.equal(rows(s).length, 0);
});

test("an essential call question survives a draft reload outside the assessment", () => {
  const s = state();
  decide(s, rows(s)[2], "callMust", () => assert.fail("no weights changed"));
  const restored = JSON.parse(JSON.stringify(s));
  assert.equal(restored.calls[0].callMust, true);
  assert.equal(restored.ac.length, 0);
  assert.equal(rows(restored).length, 3);
  assert.match(card(kit, restored), /value="callMust" selected/);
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
  s.pick = { list: [{}] };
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
  const reviews = [
    { id: "1", verdict: "no" },
    { id: "2", verdict: "no" }
  ];
  s.pick = { list: [{ a: "1", b: "2" }], reviews, applied: 2, w0: { a: 50 } };
  decide(s, rows(s)[0], "important", () => {});
  assert.deepEqual(s.pick.reviews, reviews);
  assert.equal(s.pick.applied, 2);
  assert.equal(s.pick.list.length, 0);
  assert.equal(s.pick.w0, undefined);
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

test("neither typed input nor a pasted line can insert markup", () => {
  const s = state();
  s.extra = '"><img>';
  s.jd = "French required <img>";
  const html = card(kit, s);
  assert.doesNotMatch(html, /<img>/);
  assert.match(html, /&lt;img/);
});
