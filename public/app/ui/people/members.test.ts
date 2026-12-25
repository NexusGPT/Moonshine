/* What a person of the People page shows of their record in the CRM. Invented ids only.
   Run: node --test public/app/ui/people/members.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { start as startWords } from "../words.ts";

emptyPage();
startWords();
await import("./people.tsx");
const { recordNo } = await import("./members.ts");

test("a record is shown under the CRM's own number, whichever CRM came first", () => {
  for (const [id, no] of [
    ["candidate:12", "12"],
    ["candidate:s2-12", "12"],
    ["candidate:s12-003Ab", "003Ab"],
    ["candidate:roster-1", "roster-1"],
    [null, ""]
  ])
    assert.equal(recordNo(id), no);
});
