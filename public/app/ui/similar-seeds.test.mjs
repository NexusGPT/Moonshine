/* Find similar from the Searches screen: the seeds and the people left out it sends (screen-searches.js window.O01SIM). The page marks a
   found person's id with "pdl-"; each connector knows only its own ids, so the route gets the id without that mark, and the people this
   search already holds are left out by those same ids. Invented people only.
   Run: node --test public/app/ui/similar-seeds.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.SIMILAR_SEEDS_FILE || path.join(HERE, "screen-searches.js");
function page() {
  const win = { APPBOOT: { app: { words: {}, brand: {} } }, O01: () => ({ needs: [], searches: [], groups: [] }), APP: { P: [] }, O01SRC: { groups: () => [] } };
  const ctx = vm.createContext({ window: win, document: { addEventListener() {}, querySelector: () => null }, location: { search: "" }, URLSearchParams,
    sessionStorage: { getItem: () => "", setItem() {} }, localStorage: { getItem: () => null, setItem() {} }, console, setTimeout, clearTimeout, fetch: async () => ({ ok: false }) });
  for (const f of [path.join(HERE, "words.js"), path.join(HERE, "screen-searches-crit.js"), FILE]) vm.runInContext(fs.readFileSync(f, "utf8"), ctx);
  return win;
}
const found = (id, handle) => ({ pdl: true, id: `pdl-${id}`, name: "Invented Person", linkedin: `https://www.linkedin.com/in/${handle}` });

test("a found person seeds Find similar with the people search's own id, never the page's pdl- mark", () => {
  const w = page(), K = { P: [found("per_0123456789abcdef01234567", "ines-vandaal-invented")] };
  assert.deepEqual(JSON.parse(JSON.stringify(w.O01SIM.seeds(K, { seeds: [{ t: "p", id: K.P[0].id }] }))),
    [{ id: "per_0123456789abcdef01234567", address: "https://www.linkedin.com/in/ines-vandaal-invented" }]);
});

test("the people this search already holds are left out, by the same ids", () => {
  const w = page(), S = { people: [found("per_aaaaaaaaaaaaaaaaaaaaaaaa", "a-invented"), found("per_bbbbbbbbbbbbbbbbbbbbbbbb", "b-invented"), { pdl: false, id: "crm-7" }, found("per_aaaaaaaaaaaaaaaaaaaaaaaa", "a-invented")] };
  assert.deepEqual(JSON.parse(JSON.stringify(w.O01SIM.exclude(S))), ["per_aaaaaaaaaaaaaaaaaaaaaaaa", "per_bbbbbbbbbbbbbbbbbbbbbbbb"]);
});

test("the cost estimate is asked with the run's own filter, so it refuses what the run refuses", () => {
  const w = page();
  assert.deepEqual(JSON.parse(JSON.stringify(w.O01SIM.filter({ parts: { loc: { inc: ["Ghent", "Belgium"] }, lang: { inc: ["Dutch"] } } }))), { countries: ["belgium"], towns: ["Ghent"], languages: ["Dutch"] });
  const src = fs.readFileSync(path.join(HERE, "screen.js"), "utf8"), cost = src.split("\n").find((l) => l.includes("const spCost = "));
  assert.ok(cost && cost.includes("window.O01SIM.filter(spSnap(K, s))"), "the estimate's body holds the filter");
});
