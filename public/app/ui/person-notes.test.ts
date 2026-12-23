/* Who wrote a note on a person. Invented people only. Run: node --test public/app/ui/person-notes.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { authorOf } from "./person-notes.ts";

const team = [
  { n: "Aline Dorsaert", i: "AD", me: true, email: "aline@firm.example" },
  { n: "Jodie Varn", i: "JV", email: "jodie@firm.example" }
];
const reader = { userId: "u1", email: "aline@firm.example", name: "Aline Dorsaert" };

test("a note carries the name of the person who wrote it, not the reader's", () => {
  const who = (by: Parameters<typeof authorOf>[0]) => {
    const m = authorOf(by, reader, team);
    return [m.n, !!m.me];
  };
  assert.deepEqual(who({ userId: "u1" }), ["Aline Dorsaert", true]);
  assert.deepEqual(who({ userId: "u2", email: "jodie@firm.example" }), ["Jodie Varn", false]);
  assert.deepEqual(who("Jodie Varn"), ["Jodie Varn", false]);
  assert.deepEqual(who({ userId: "u3", name: "Noor Example" }), ["Noor Example", false]);
  assert.deepEqual(who(null), ["A colleague", false], "a note with no writer is nobody's");
});
