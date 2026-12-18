/* Invented needs, places and counts only. The place of a people search that names none, and the run's "why so few, why nobody":
   words.js reads the settings' default place from the boot answer; screen-searches.js builds the search's criteria (window.O01PDL.body)
   and says what the connector's checks left out (window.O01RUNWHY); screen-searches-crit.js draws the "default" chip.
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
const crit = (o = {}) => Object.entries(o).map(([id, inc]) => ({ id, inc, exc: [], range: null }));
const body = (w, c, at) => JSON.parse(JSON.stringify(w.O01PDL.body(c, null, at)));
const K = { esc: (s) => String(s).replace(/</g, "&lt;"), ic: (n) => `<i data-ic="${n}"></i>` };

test("no place set, no need place and no default place: the search sends no location (it looks everywhere)", () => {
  const w = page();
  assert.equal(w.APPSEARCH.defaultPlace, "");
  const b = body(w, crit({ titles: ["Planner"] })).criteria;
  assert.deepEqual(b.locations, []);
  assert.equal("loc" in b.fields, false);
  const n = body(page({ needs: [{ need: "Invented need" }], searches: [{ need: 0 }] }), crit({ titles: ["Planner"] }), 0).criteria;
  assert.deepEqual([n.locations, "loc" in n.fields], [[], false], "a need with no place adds none");
});

test("the need's own place, else the settings' default place; the search's own place and 'Search everywhere' win", () => {
  const needs = [{ need: "Invented planner", place: "Ghent" }, { need: "Invented bid manager" }], searches = [{ need: 0 }, { need: 1 }];
  const w = page({ defaultPlace: " Portugal ", needs, searches });
  assert.equal(w.APPSEARCH.defaultPlace, "Portugal");
  const of = (c, at) => { const b = body(w, c, at).criteria; return [b.locations, b.fields.loc ? b.fields.loc.inc : null]; };
  assert.deepEqual(of(crit({ titles: ["Planner"] }), 0), [["Ghent"], ["Ghent"]], "the need's place");
  assert.deepEqual(of(crit({ titles: ["Planner"] }), 1), [["Portugal"], ["Portugal"]], "a need with no place: the settings' default");
  assert.deepEqual(of(crit({ titles: ["Planner"] })), [["Portugal"], ["Portugal"]], "a search of no need: the settings' default");
  assert.deepEqual(of(crit({ titles: ["Planner"], loc: ["Lisbon"] }), 0), [["Lisbon"], ["Lisbon"]], "the search's own place");
  const none = JSON.parse(JSON.stringify(w.O01PDL.body([], null, 0)));
  assert.deepEqual(none.criteria.locations, ["Ghent"]);
  const everywhere = w.O01DFLTPLACE({ at: 0, noPlace: true, crit: [] });
  assert.equal(everywhere, null, "the recruiter chose Search everywhere");
});

test("the criteria line shows the 'default' chip only when a default place applies, with that place", () => {
  const X = { groups: [] }, S = (o) => ({ crit: crit({ titles: ["Planner"] }), ...o });
  const chip = (w, s) => w.O01SRL.line(K, X, s, {}).match(/data-cl="loc"[^>]*>.*?o01sk-dflt/s);
  const none = page();
  assert.equal(chip(none, S({})), null, "no default place: no chip");
  assert.doesNotMatch(none.O01SRL.line(K, X, S({}), {}), /Belgium|default/);
  const w = page({ defaultPlace: "Portugal", needs: [{ need: "Invented planner", place: "Ghent" }], searches: [{ need: 0 }] });
  assert.match(w.O01SRL.line(K, X, S({ at: 0 }), {}), /data-tip="Location: Ghent, by default: the need's place[^"]*"[^>]*>.*Ghent <small class="o01sk-dflt">default/s);
  assert.match(w.O01SRL.line(K, X, S({}), {}), /Portugal <small class="o01sk-dflt">default/);
  assert.equal(chip(w, S({ at: 0, noPlace: true })), null, "Search everywhere: no chip");
});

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
