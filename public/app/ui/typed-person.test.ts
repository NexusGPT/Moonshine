/* A person typed by hand on an installation that holds no other person: they are there again when the page loads. Invented data only.
   Run: node --test public/app/ui/typed-person.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";
import { start as startSampleData } from "../_data/data.ts";
import { O01MODE, start as startData } from "./data.ts";
import { shared } from "./shared.ts";
import { start as startStore } from "./store.ts";
import { start as startWords } from "./words.ts";

test("a person typed by hand stays when the page loads again, and the page's invented people leave", () => {
  const window = emptyPage();
  /* nobody's start read answers here: the page is on the agency's own data, and holds none */
  Object.assign(window, { XMLHttpRequest: undefined });
  startSampleData();
  startStore();
  startWords();
  startData();
  assert.equal(O01MODE.mode, "real");
  const people = shared.DATA?.people ?? [];
  assert.equal(people.length, 0, "no invented person");
  const typed = v => v;
  people.push(
    typed({ id: "app-mx1", name: "Maelis Quarrington", positions: [] }),
    typed({ id: "sample-2", name: "Invented" })
  );
  shared.O01?.(typed({ P: people, D: shared.DATA, H: {}, redraw() {} }));
  assert.deepEqual(
    people.map(p => p.id),
    ["app-mx1"]
  );
});
