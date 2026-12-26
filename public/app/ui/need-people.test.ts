/* Who is in a need (need-people.ts). Invented data only. Run: node --test public/app/ui/need-people.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { addedOf, memberPlaces, whoOf } from "./need-people.ts";

const ada = { id: "app-1" },
  linked = { id: "app-1", bo: { id: "77" } },
  ben = { id: "app-2" };

test("a person linked to the CRM after they were added stays in the need, with their status", () => {
  const n = { added: [{ who: "id:app-1", s: 2, at: "2026-12-01" }], i: 3 };
  assert.deepEqual(memberPlaces([ada, ben], n, true), [0]);
  assert.equal(whoOf(linked), "bo:77");
  assert.deepEqual(memberPlaces([linked, ben], n, true), [0]);
  assert.equal(addedOf(n, linked), n.added[0]);
  assert.equal(addedOf(n, ben), null);
});

test("a need's list, its adds and the ones taken out are read in every stored shape", () => {
  const people = [ada, ben, { id: "app-3", bo: { id: "9" } }, { id: "4" }];
  assert.deepEqual(
    memberPlaces(people, { people: ["bo:9", "id:app-1"], added: ["app-2", 4], i: 1 }, true),
    [0, 1, 2, 3]
  );
  assert.deepEqual(memberPlaces(people, { people: ["bo:9", "id:app-1"], gone: ["id:app-3"], i: 1 }, true), [0]);
  assert.deepEqual(
    memberPlaces(people, { people: [0, 1], i: 0 }, true),
    [],
    "a place names nobody in a real installation"
  );
  assert.deepEqual(memberPlaces(people, { people: [0, 1], gone: [1], i: 1 }, false), [0]);
  assert.deepEqual(memberPlaces(people, { i: 0 }, false), [0, 1, 2, 3]);
  assert.deepEqual(memberPlaces(people, { i: 2 }, false), []);
});

test("a person removed from the app leaves every need, and is back in them once restored", () => {
  const n = { added: ["app-1", "app-2"], i: 1 };
  assert.deepEqual(memberPlaces([ada, ben], n, true, { "app-1": { why: "Removed by you", at: "2026-12-01" } }), [1]);
  assert.deepEqual(memberPlaces([ada, ben], n, true, {}), [0, 1]);
});
