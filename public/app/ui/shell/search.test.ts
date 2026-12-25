/* What the search box finds, and how the words found are cut out of a name. Run: node --test public/app/ui/shell/search.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cut } from "./search.ts";

test("the words found are cut out of the name as it is written, a sign of HTML or of a pattern included", () => {
  assert.deepEqual(cut("Contract & Claims Manager", "claims"), ["Contract & ", "Claims", " Manager"]);
  assert.deepEqual(cut("Contract & Claims Manager", "&"), ["Contract ", "&", " Claims Manager"]);
  /* "amp" stands in the text only once it is turned into HTML */
  assert.deepEqual(cut("Contract & Claims Manager", "amp"), ["Contract & Claims Manager"]);
  assert.deepEqual(cut("C++ (senior)", "C++ ("), ["", "C++ (", "senior)"]);
  assert.deepEqual(cut("Data data", "DATA"), ["", "Data", " ", "data", ""]);
  assert.deepEqual(cut("Data", ""), ["Data"]);
});
