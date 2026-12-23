/* Two members save the same sequences or conversations at once: both changes are kept (store-merge.ts). The people and texts are invented.
   Run: node --test public/app/ui/store-merge.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { merge } from "./store-merge.ts";

const step = (b: string) => ({ ch: "msg", d: 3, b });
const steps = (...texts: string[]) => texts.map(step);
/* both orders: whichever of the two saves last meets the other's */
const both = (base: ReturnType<typeof steps>, one: typeof base, other: typeof base, out: typeof base) => {
  assert.deepEqual(merge(base, one, other), out);
  assert.deepEqual(merge(base, other, one), out);
};

test("one removes a step while the other writes another: the text stays on its own step", () => {
  both(steps("a", "b", "c"), steps("a", "c"), steps("a", "b", "c, new text"), steps("a", "c, new text"));
  both(steps("a", "b", "c"), steps("b", "c"), steps("a", "b, new text", "c"), steps("b, new text", "c"));
});

test("one adds a step while the other writes one: both stay", () => {
  both(steps("a", "b"), steps("a", "b", "added"), steps("a, new text", "b"), steps("a, new text", "b", "added"));
});

test("a step one removed and the other changed stays, with the change", () => {
  both(steps("a", "b"), steps("a"), steps("a", "b, new text"), steps("a", "b, new text"));
});

test("two members add the first people of a sequence at once: everyone is in it, each once", () => {
  const add = (...ids: string[]) => ({ enrolled: { s1: ids } });
  assert.deepEqual(merge({ enrolled: {} }, add("ana", "bo"), add("bo", "cy")), add("bo", "cy", "ana"));
  assert.deepEqual(merge(add("ana"), add("ana", "bo", "cy"), add("ana", "bo", "dee")), add("ana", "bo", "dee", "cy"));
});

test("two members each take a person out: both are out", () => {
  assert.deepEqual(merge(["ana", "bo", "cy"], ["bo", "cy"], ["ana", "cy"]), ["cy"]);
});

test("two members answer a conversation nobody had touched: both answers are kept", () => {
  const answered = (t: string) => ({ c: { t1: { status: "answered", replies: [{ t }] } } });
  assert.deepEqual(merge({ c: {} }, answered("mine"), answered("theirs")), {
    c: { t1: { status: "answered", replies: [{ t: "theirs" }, { t: "mine" }] } }
  });
});
