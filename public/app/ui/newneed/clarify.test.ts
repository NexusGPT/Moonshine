// The card "What matters for this hire?" on an invented hiring brief.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAnew } from "../read-ahead.ts";
import { start as startStore, startAddresses } from "../store.ts";
import { chosen, decide, question, questions, rows } from "./clarify.ts";

/** what the start answer says of the AI: the page's store, on a fake server */
async function setAi(state: "none" | "ready") {
  const part = { status: 200, body: {} };
  const app = { connectors: { "ai-steps": { name: "folio", label: "Folio", state } }, skipped: [], admin: true };
  const put = {
    window: { addEventListener() {} },
    document: { addEventListener() {} },
    location: { search: "" },
    fetch: async () => Response.json({ status: 200, docs: {}, at: {}, crm: part, signin: part, app })
  };
  for (const [name, value] of Object.entries(put))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  await readAnew(startAddresses()[0]);
  startStore();
}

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
  autoRead: "",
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

test("with no AI connected the lines of the text are offered at once, as nothing else will read it", async () => {
  const s: Assessed = { ...state(), ai: null, aiSample: false };
  assert.equal(rows(s).length, 0, "an AI is connected and has not read it yet");
  await setAi("none");
  assert.deepEqual(
    rows(s).map(c => c.name),
    ["French required", "Dutch preferred", "Available within 30 days"]
  );
  assert.equal(s.ac.length, 0, "nothing is a criterion until the person chooses");
  await setAi("ready");
  s.autoRead = s.jd;
  assert.equal(rows(s).length, 3, "one connected over the page takes nothing away before it is asked to read");
  s.ai = "ok";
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
