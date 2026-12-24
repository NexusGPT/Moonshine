/* A place picked from the list (place-pick.ts marks the field data-o01pk-exact) is one value: "Ghent, Belgium" stays whole, in the
   Searches screen's criteria and in New search's confirm view alike; typed text is cut at each comma or semicolon. Invented places only.
   Run: node --test public/app/ui/place-values.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
function picker() {
  const win: { O01PLACES: string[]; O01PK?: { valuesOf(f: object): string[] } } = { O01PLACES: [] };
  const ctx = vm.createContext({
    window: win,
    document: {
      addEventListener() {},
      createElement: () => ({ setAttribute() {}, addEventListener() {}, style: {} }),
      body: { appendChild() {} }
    },
    addEventListener() {},
    setTimeout
  });
  vm.runInContext(scriptOf(path.join(HERE, "place-pick.ts")), ctx);
  assert.ok(win.O01PK);
  return win.O01PK;
}
const field = (value, exact) => ({ value, hasAttribute: n => exact && n === "data-o01pk-exact" });

test("a picked place is one value; typed text is cut at each comma or semicolon", () => {
  const PK = picker();
  assert.deepEqual(JSON.parse(JSON.stringify(PK.valuesOf(field("Ghent, Belgium", true)))), ["Ghent, Belgium"]);
  assert.deepEqual(JSON.parse(JSON.stringify(PK.valuesOf(field("Ghent, Lyon; Bonn ", false)))), [
    "Ghent",
    "Lyon",
    "Bonn"
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(PK.valuesOf(field("  ", false)))), []);
});

test("Enter on a field of the criteria reads the picker's values, so a picked place stays whole on every screen that draws them", () => {
  const rows = fs.readFileSync(path.join(HERE, "search/rows.tsx"), "utf8");
  assert.match(rows, /e\.key === "Enter" \? O01PK\.valuesOf\(e\.currentTarget\)/, "the rows of the criteria");
  for (const f of ["search/read-box.tsx", "searches/criteria.tsx", "searches/confirm.tsx"])
    assert.match(fs.readFileSync(path.join(HERE, f), "utf8"), /rows\.tsx"/, `${f} draws those rows`);
});
