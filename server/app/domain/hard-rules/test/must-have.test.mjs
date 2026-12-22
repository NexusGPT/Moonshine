// Done-when 2: a must-have excludes only when the profile states the opposite.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setAside } from "../set-aside.mjs";
import { mark } from "./fixtures.mjs";

/** @type {import("../must-have-contradicted.mjs").Criterion[]} */
const criteria = [
  { id: "c-master", priority: "must-have" },
  { id: "c-five-years", priority: "must-have" },
  { id: "c-infra", priority: "nice-to-have" }
];
const verdict = (/** @type {import("../must-have-contradicted.mjs").Mark[]} */ marks) =>
  setAside({
    person: { id: "p-1", experiences: [], marks },
    criteria,
    clients: [],
    broughtBack: []
  });

test('T2 a must-have marked "not met" sets the person aside with its reason', () => {
  const v = verdict([mark("c-master", "not met"), mark("c-five-years", "met"), mark("c-infra", "met")]);
  assert.equal(v.setAside, true);
  assert.equal(v.rule, "must-have-contradicted");
  assert.equal(v.reason, "A must-have is contradicted by the profile");
  const [hit] = v.hits;
  assert.ok(hit && "contradicted" in hit);
  assert.deepEqual(
    hit.contradicted.map(c => c.criterionId),
    ["c-master"]
  );
});

test('T2b "likely", "not stated" and "met" on every must-have never set a person aside', () => {
  for (const status of /** @type {const} */ (["likely", "not stated", "met"])) {
    const v = verdict([mark("c-master", status), mark("c-five-years", status), mark("c-infra", "met")]);
    assert.equal(v.setAside, false, `status ${status}`);
  }
});

test('T2c a nice-to-have marked "not met" never sets a person aside', () => {
  const v = verdict([mark("c-master", "met"), mark("c-five-years", "met"), mark("c-infra", "not met")]);
  assert.equal(v.setAside, false);
});
