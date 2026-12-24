/* The fields of the manual search on an installation with its own data. Every value here is invented. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { emptyFields } from "./search-fields.ts";

test("the fields hold no value; the suggestions are the sample agency's alone", () => {
  const field = {
    id: "titles",
    sec: "main",
    l: "Job titles",
    ic: "briefcase",
    opt: ["Current title"]
  };
  const written = [
    { ...field, sug: ["Welder"], inc: ["Baker"], exc: ["Cook"] },
    { ...field, id: "years", kind: "range", inc: ["5 to 15 years"], exc: [], range: [5, 15] },
    { ...field, id: "bool", kind: "bool", inc: ["bread"], exc: [], expr: "bread OR cake", pin: ["bread"] }
  ];
  const before = JSON.stringify(written);
  assert.deepEqual(emptyFields(written, true)[0], { ...field, sug: ["Welder"], inc: [], exc: [], range: null });
  assert.deepEqual(emptyFields(written, false), [
    { ...field, inc: [], exc: [], range: null },
    { ...field, id: "years", kind: "range", inc: [], exc: [], range: null },
    { ...field, id: "bool", kind: "bool", inc: [], exc: [], range: null }
  ]);
  assert.equal(JSON.stringify(written), before, "the sample's own fields are left as they are written");
});

test("the page takes them empty on an installation that serves real people", () => {
  const page = readFileSync(new URL("./data.ts", import.meta.url), "utf8");
  assert.match(page, /groups: keep\("groups", REAL \? emptyFields\(groups\) : groups\)/);
});
