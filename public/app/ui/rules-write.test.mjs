/* The rules the AI writes for criteria that have none (public/app/ui/rules-write.js). Invented data only.
   Run: node --test public/app/ui/rules-write.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ruleFrom, ruleWriter } from "./rules-write.js";

const part = (/** @type {string} */ key) => ({ kind: "read", key });

test("a rule is taken from a model's answer only: never from the sample's cases, an empty answer or a refusal", () => {
  const proposals = [{ formula: { parts: [part("a")], gate: "any" } }];
  assert.deepEqual(ruleFrom({ available: true, proposals }), {
    parts: [part("a")],
    gate: "any",
    mix: "avg",
    rules: []
  });
  assert.equal(ruleFrom({ available: true, sample: true, proposals }), null);
  assert.equal(ruleFrom({ available: false, proposals }), null);
  assert.equal(ruleFrom({ available: true, proposals: [{ formula: { parts: [] } }] }), null);
  assert.equal(ruleFrom(null), null);
});

test("two demands in one sentence both hold, and their parts keep keys of their own", () => {
  const r = ruleFrom({ proposals: [{ formula: { parts: [part("a")] } }, { formula: { parts: [part("a")] } }] });
  assert.deepEqual(r, { parts: [part("a_1"), part("a_2")], gate: "all", mix: "avg", rules: [] });
});

test("each criterion is asked for once, by its definition, and one that fails does not stop the next", async () => {
  /** @type {Array<{ text: string, kind: string }>} */
  const sent = [];
  /** @type {string[]} */
  const kept = [];
  const write = ruleWriter({
    todo: () => [
      { id: "n1", name: "breaks" },
      { id: "n2", name: "English", def: "Speaks fluent English", must: true },
      { id: "n3", name: " " }
    ],
    ask: async body => {
      sent.push(body);
      if (body.text === "breaks") throw new Error("no answer");
      return { proposals: [{ formula: { parts: [part("k")] } }] };
    },
    keep: id => kept.push(id)
  });
  await Promise.all([write(), write()]);
  await write();
  assert.deepEqual(sent, [
    { text: "breaks", kind: "nice" },
    { text: "Speaks fluent English", kind: "must" }
  ]);
  assert.deepEqual(kept, ["n2"]);
});
