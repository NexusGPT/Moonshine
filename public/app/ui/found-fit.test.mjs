/* The picture and the fit a people search gave, on the Searches screen. The kit's circle shows a person's https picture over their
   letters and drops it when it does not load (the letters stay); the screen's person carries the server person's picture and fit;
   the fit box draws the search's own number, reason and checks as text, named "Search fit", with the connector's label and no other
   name, never as the app's score. Invented people and placeholder addresses only.
   Run: node --test public/app/ui/found-fit.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import { el } from "../../../server/page-of.mjs";
import { scriptOf } from "../../../scripts/lib/module-as-script.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const PIC = "https://pics.example.com/invented-person.jpg";
/* the page's scripts in their order of index.html (app.js last), in a jsdom that runs a picture's own onerror */
function page(label) {
  const dom = new JSDOM(
    `<!doctype html><html><head></head><body data-alt="06" data-view="o01-home"><div id="app"></div></body></html>`,
    {
      url: "http://127.0.0.1/app/ui/index.html",
      runScripts: "dangerously",
      pretendToBeVisual: true,
      virtualConsole: new VirtualConsole()
    }
  );
  const w = dom.window;
  w.lucide = { createIcons() {} };
  if (label) w.APPBOOT = { app: { connectors: { "people-search": { label } } } };
  for (const f of [
    "public/app/_data/data.js",
    "public/app/ui/words.js",
    "public/app/_kit/alts.js",
    "public/app/_kit/routes.js",
    "public/app/_kit/tip.js",
    "public/app/ui/screen-searches-prof.js",
    "public/app/ui/screen-searches.js",
    "public/app/_kit/app.js"
  ])
    w.eval(scriptOf(path.join(ROOT, f)));
  return w;
}
const fitOf = (over = {}) => ({
  score: 82.6,
  reason: "Invented reason: plans <b>site</b> works.",
  checks: [
    { field: "requirement", label: "locations: Belgium", verdict: "met", evidence: "Ghent, Belgium" },
    { field: "preference", label: "seniority: senior", verdict: "not_shown", evidence: null },
    { field: "preference", label: "industries: construction", verdict: "not_met", evidence: "Invented industry" },
    { field: "preference", label: "skills: Go", verdict: "constructor", evidence: null }
  ],
  ...over
});

test("the kit's circle: an https picture over the letters, sent with no referrer; a picture that does not load is dropped and the letters stay", () => {
  const w = page(),
    box = w.document.createElement("div");
  box.innerHTML = w.APP.av({ initials: "IP", picture: PIC }, 40);
  const im = el(box, "img");
  assert.equal(im.getAttribute("src"), PIC);
  assert.equal(im.getAttribute("referrerpolicy"), "no-referrer");
  im.dispatchEvent(new w.Event("error"));
  assert.equal(box.querySelector("img"), null, "the picture that failed is gone");
  assert.equal(box.textContent, "IP", "the letters stay");
  box.innerHTML = w.APP.av({ initials: "IP" }, 40);
  assert.deepEqual([box.querySelector("img"), box.textContent], [null, "IP"], "no picture: the letters");
  box.innerHTML = w.APP.av({ initials: "IP", picture: 'https://pics.example.com/a"onload="x' }, 40);
  assert.equal(el(box, "img").getAttribute("onload"), null, "an address is written as text");
});

test("the screen's person of a server person keeps its https picture and the search's fit; a plain http picture is left out", () => {
  const w = page(),
    base = { id: "inv-1", name: "Invented Person", title: "Planner", experience: [] };
  const p = w.O01PDL.person({ ...base, picture: PIC, fit: fitOf() });
  assert.equal(p.picture, PIC);
  assert.equal(p.fit.score, 82.6);
  assert.equal(p.score, null, "the search's number is not the app's score");
  assert.equal(
    "picture" in w.O01PDL.person({ ...base, picture: "http://pics.example.com/invented-person.jpg" }),
    false
  );
  assert.equal("fit" in w.O01PDL.person(base), false);
});

test("the fit box: the search's own number as Search fit, its reason and one line per check, as text, with the connector's label and no other name", () => {
  const w = page("Invented Search"),
    K = w.APP,
    box = w.document.createElement("div");
  box.innerHTML = w.O01SRP.fit(K, { fit: fitOf() });
  assert.equal(el(box, "[data-search-fit-score]").textContent, "83");
  assert.match(box.textContent, /out of 100, from Invented Search/);
  assert.equal(
    el(box, "[data-search-fit-reason]").textContent,
    "Invented reason: plans <b>site</b> works.",
    "the reason is text"
  );
  assert.equal(box.querySelector("b b"), null);
  const lines = [...box.querySelectorAll("[data-search-fit-check]")].filter(l => l instanceof w.HTMLElement);
  assert.deepEqual(
    lines.map(l => [l.dataset.searchFitCheck, el(l, ".e").textContent, !!l.querySelector("small")]),
    [
      ["met", "locations: Belgium", false],
      ["not_shown", "seniority: senior", true],
      ["not_met", "industries: construction", true]
    ],
    "a verdict word the box does not know draws no line"
  );
  assert.equal(lines[2].dataset.tip, "Not met: Invented industry");
  assert.equal(w.O01SRP.fit(K, { fit: { score: null, reason: null, checks: [] } }), "", "nothing judged: no box");
  assert.equal(w.O01SRP.fit(K, {}), "");
  const plain = page(),
    pbox = plain.document.createElement("div");
  pbox.innerHTML = plain.O01SRP.fit(plain.APP, { fit: fitOf() });
  assert.match(pbox.textContent, /out of 100, from the people search/, "no connector label: the neutral words");
});
