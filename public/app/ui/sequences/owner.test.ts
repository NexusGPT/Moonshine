/* Whose account a sequence sends from, as the page says it. Invented names. Run: node --test public/app/ui/sequences/owner.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ownerIn } from "./owner.ts";

test("a sequence reads as mine only when it sends from my account", () => {
  const me = { n: "Noor Example", i: "NE", me: true },
    team = (id: string) => (id === "u2" ? { n: "Ben Sample" } : undefined);
  assert.equal(ownerIn({}, me, "u1", team), me, "not saved yet");
  assert.equal(ownerIn({ owner: "u1" }, me, "u1", team), me);
  assert.deepEqual(ownerIn({ owner: "u2" }, me, "u1", team), { n: "Ben Sample", i: "BS", ind: [] });
  assert.equal(ownerIn({ owner: "gone" }, me, "u1", team).n, "A colleague");
});
