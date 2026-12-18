/* Invented counts and checks only. The run's "why so few, why nobody", whichever connector answers its checks: screen-searches.js reads a
   run answer's progress.filtered and progress.leftOutBy and says what each check left out (window.O01RUNWHY).
   Run: node --test public/app/ui/search-place.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const run = (ctx, f) => vm.runInContext(fs.readFileSync(path.join(HERE, f), "utf8"), ctx);
/* the three page files in a context whose window holds the few parts they read at a load; X: the store's needs and searches */
function page({ defaultPlace, needs = [], searches = [] } = {}) {
  const X = { needs, searches, groups: [] };
  const win = { APPBOOT: { app: { words: {}, brand: {}, ...(defaultPlace != null ? { search: { defaultPlace } } : {}) } }, O01: () => X, APP: { P: [] }, O01SRC: { groups: () => [] } };
  const ctx = vm.createContext({ window: win, document: { addEventListener() {}, querySelector: () => null }, location: { search: "" }, URLSearchParams,
    sessionStorage: { getItem: () => "", setItem() {} }, localStorage: { getItem: () => null, setItem() {} }, console, setTimeout, clearTimeout });
  for (const f of ["words.js", "screen-searches-crit.js", "screen-searches.js"]) run(ctx, f);
  return win;
}
const K = { esc: (s) => String(s).replace(/</g, "&lt;"), ic: (n) => `<i data-ic="${n}"></i>` };

test("a run whose connector answers its checks: the lines say what each check left out, and a run that kept nobody says why", () => {
  const w = page(), R = w.O01RUNWHY;
  const answer = { source: "inv-search", progress: { taken: 0, done: true, filtered: 17, leftOutBy: [{ label: "Locations: Ghent", notMet: 14, notShown: 3 }, { label: "Years of experience, at least: 5", notMet: 6, notShown: 0 }] }, notSearched: [] };
  const p = { ...answer.progress, ...R.run(answer) };
  assert.equal(p.src, "inv-search");
  assert.deepEqual(JSON.parse(JSON.stringify(p.lb)), answer.progress.leftOutBy);
  const z = R.zero(p);
  assert.equal(z.t, "zero");
  assert.equal(R.text(z), "No new person: the people search left out the people it found for your filters: Locations: Ghent (14 not met, 3 not shown on the profile); Years of experience, at least: 5 (6 not met).");
  const notes = R.notes(K, { at: 0, runP: p });
  assert.match(notes, /At least 17 left out by your filters/);
  assert.match(notes, /Locations: Ghent \(14 not met, 3 not shown on the profile\)/);
  assert.doesNotMatch(notes, /keywords and languages/, "the words of one connector's own checks are not another's");
  /* a connector that answers none of them: nothing changes (the screens as before) */
  assert.deepEqual(JSON.parse(JSON.stringify(R.run({ source: "inv-other", progress: { taken: 0, done: true } }))), {});
  assert.equal(R.zero({ taken: 0, done: true }), null);
});
