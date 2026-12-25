/* The head of the People page while the copy of the CRM is still being asked: it counts nobody and names no source.
   Invented figures only. Run: node --test public/app/ui/people/loading.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { shared } from "../shared.ts";
import { start as startWords } from "../words.ts";

emptyPage();
startWords();
Object.assign(shared, { O01: () => ({ real: true, needs: [] }) });
const { Totals } = await import("./people.tsx");
const { Top } = await import("../table/bar.tsx");
const { CP, remote } = await import("./copy.ts");
const { mode } = await import("./members.ts");
/** what a test needs of the app */
const part = v => v;
const K = part({ P: [], redraw() {} });

function head(status: object | null) {
  mode.copy = true;
  CP.st = part(status);
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(createElement(Totals, { K }));
  return page.textContent ?? "";
}

test("until the copy has answered, People gives no figure and does not say that nobody is there", () => {
  assert.equal(head(null), "People");
});

test("then it says how many there are and where they come from", () => {
  assert.equal(head({ counts: { candidate: 248, resource: 0 } }), "248 peopleSources: CRM 248");
  assert.equal(head({ counts: { candidate: 1, resource: 0 } }), "1 personSources: CRM 1");
});

test("nobody at all is said once it is known", () => {
  assert.equal(head({ counts: { candidate: 0, resource: 0 } }), "0 peopleNo source yet");
});

test("the views over the table and its count wait for their figures too", () => {
  const bar = (wait: boolean, n: number | null) => {
    const T = part({
      state: { saved: [{ id: "all", name: "All people" }], view: "all", tick: new Map(), menu: null },
      spec: { noun: ["person", "people"] },
      countOf: () => n
    });
    const now = part({ wait, found: n ?? 0, total: n ?? 0, C: [], all: [], changed: false });
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(createElement(Top, { K, T, now }));
    return [page.querySelector("[data-t-view]")?.textContent, page.querySelector("[aria-live]")?.textContent];
  };
  assert.deepEqual(bar(false, 248), ["All people 248", "248 people"]);
  assert.deepEqual(bar(true, null), ["All people", ""]);
  CP.views = null;
  assert.equal(remote.viewCount("all"), null);
});
