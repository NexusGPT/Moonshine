/* The start of a search: how a Boolean is read.
   Run: node --test public/app/ui/search/search.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { balanced, parseB } from "./lists.ts";

test("a Boolean is read as groups joined by AND, any of the words in a group, and what is left out", () => {
  assert.deepEqual(parseB('("data engineer" OR ETL) AND Python NOT "account manager"'), [
    { not: false, terms: ["data engineer", "ETL"] },
    { not: false, terms: ["Python"] },
    { not: true, terms: ["account manager"] }
  ]);
  assert.deepEqual(parseB(""), []);
  assert.equal(balanced('("a" OR b)'), true);
  assert.equal(balanced('("a OR b)'), false);
});
