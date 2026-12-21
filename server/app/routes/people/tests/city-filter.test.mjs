/* The People read has no city filter of the chat assistant any more (rewritten by the rename lane, docs/RENAME-LOG.md).
   The seed's test checked that the list kept only the city the assistant had set in `screen_change`; the chat
   assistant and that table left (RENAME-MAP ruling on B29). This test fails if the read or its answer bring it back. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const read = rel => readFileSync(path.join(APP, rel), "utf8");

test("no People read names the table screen_change or the assistant's city filter", () => {
  for (const rel of [
    "usecases/people/sql.mjs",
    "usecases/people/sql-candidate.mjs",
    "usecases/people/read-statement.mjs",
    "usecases/people/read-people.mjs"
  ]) {
    const src = read(rel);
    assert.doesNotMatch(src, /screen_change/, `${rel} reads screen_change`);
    assert.doesNotMatch(src, /CITY_KEEP|APPLIED_CHANGE|appliedChange/, `${rel} keeps the assistant's city filter`);
  }
});

test("the contract of the People list has no appliedChange field", () => {
  assert.doesNotMatch(read("../../src/contracts/screens/api-people.mjs"), /appliedChange/);
});
