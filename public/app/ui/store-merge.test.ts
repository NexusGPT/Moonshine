/* Two members save the same sequences or conversations at once: both changes are kept (store-merge.ts). The people and texts are invented.
   Run: node --test public/app/ui/store-merge.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { StoreDoc } from "./store.ts";
import { afterOthers, merge } from "./store-merge.ts";

const step = (b: string) => ({ ch: "msg", d: 3, b });
const steps = (...texts: string[]) => texts.map(step);
/** What a page saves after a 409. */
const saved = (base: StoreDoc, mine: StoreDoc, theirs: StoreDoc) =>
  merge(base, afterOthers(base, structuredClone(mine), theirs), theirs);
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

test("what left with a need stays away from a page that was open: only its place had moved there", () => {
  const a = { t: "of the need that left", need: 0 },
    b = { t: "own", need: 1 };
  const page = [
    { ...a, need: null },
    { ...b, need: 0 }
  ];
  assert.deepEqual(saved([a, b], page, [{ ...b, need: 0 }]), [{ ...b, need: 0 }]);
  assert.deepEqual(saved([a], [{ ...a, need: null }], []), []);
  assert.deepEqual(saved({ c: { x: a, y: b } }, { c: { x: page[0], y: page[1] } }, { c: { y: page[1] } }), {
    c: { y: page[1] }
  });
  const list = (...items: object[]) => ({ list: items.map((x, i) => ({ id: `s${i}`, ...x })) });
  assert.deepEqual(saved(list(a), list({ ...a, need: null }), { list: [] }), { list: [] });
  /* a person wrote in it here meanwhile: it stays, as before */
  const answered = { ...a, need: null, replies: ["Hello"] };
  assert.deepEqual(saved({ c: { x: a } }, { c: { x: answered } }, { c: {} }), { c: { x: answered } });
  /* the need of a list of needs is its title: a title is never taken for a place */
  const renamed = [{ uid: "u1", need: "New title" }];
  assert.deepEqual(afterOthers([{ uid: "u1", need: "Old title" }], structuredClone(renamed), []), renamed);
});

test("the sample cleared elsewhere stays away from a page that was open, whatever the page wrote on its people; a real person's change stays", () => {
  const full = { id: "sample-1", name: "Ysolde Vantreck" },
    own = { id: "li-7", name: "Odile Brandacre" },
    marked = { ...own, stage: 2 };
  const as = (...people: object[]) => ({ people: people.map(p => ({ ...p })) });
  assert.deepEqual(saved(as(full, own), as({ id: "sample-1", xf: 1 }, marked), as()), as(marked));
  assert.deepEqual(
    saved({ "sample-1": { by: "a" }, "li-7": {} }, { "sample-1": { by: "b" }, "li-7": {}, "li-8": {} }, { "li-7": {} }),
    { "li-7": {}, "li-8": {} }
  );
  const talk = (who: string, unread: boolean) => ({ who, unread });
  assert.deepEqual(
    saved(
      { c: { a: talk("id:sample-1", true), b: talk("bo:candidate:roster-2", true), d: talk("id:li-7", true) } },
      { c: { a: talk("id:sample-1", false), b: talk("bo:candidate:roster-2", false), d: talk("id:li-7", false) } },
      { c: {} }
    ),
    { c: { d: talk("id:li-7", false) } }
  );
  /* nobody took them out: what a page changes on them is saved */
  const there = { "sample-1": { by: "a" } };
  assert.deepEqual(saved(there, { "sample-1": { by: "b" } }, there), { "sample-1": { by: "b" } });
});
