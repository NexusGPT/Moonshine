/* The name and the line of the person at the foot of the side bar. Run: node --test public/app/ui/shell/who.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";

const words = await import("../words.ts");
words.start();
const { who } = await import("./who.ts");
const K = Object.assign(Object.create(null), { H: { member: "Lena" }, T: { name: "Projects unit" } });

test("the sample names its own person, in the role word of the settings", () => {
  words.APPWORDS.setRoles({ recruiter: "Invented recruiter word" });
  assert.deepEqual(who(K, false), { name: "Lena", sub: "Invented recruiter word · Projects unit team" });
});

test("a real page never names a person of the sample", () => {
  assert.deepEqual(who(K, true), { name: "Signed-in person", sub: "No team yet" });
});
