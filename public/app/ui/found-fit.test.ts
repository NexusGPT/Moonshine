/* The picture and the fit a people search gave, on the Searches screen. The kit's circle shows a person's https picture over their
   letters and drops it when it does not load (the letters stay); the screen's person carries the server person's picture and fit;
   the search's own number, reason and checks are read for the page (searches/judged.ts), never as the app's score. Invented people and placeholder addresses only.
   Run: node --test public/app/ui/found-fit.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import { el } from "../../../server/page-of.ts";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import { fitOf } from "./searches/judged.ts";
import { pdlPerson, spanOf } from "./searches/person.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const PIC = "https://pics.example.com/invented-person.jpg";
/* the page's scripts in their order of index.html (app.ts last), in a jsdom that runs a picture's own onerror */
function page() {
  const dom = new JSDOM(`<!doctype html><html><head></head><body data-alt="06"><div id="app"></div></body></html>`, {
    url: "http://127.0.0.1/app/ui/index.html",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: new VirtualConsole()
  });
  const w = dom.window;
  w.lucide = { icons: {} };
  for (const f of [
    "public/app/ui/need-dates.ts",
    "public/app/_data/data.ts",
    "public/app/ui/words.ts",
    "public/app/_kit/team.ts",
    "public/app/_kit/tip.ts",
    "public/app/_kit/mark.ts",
    "public/app/_kit/app.ts"
  ])
    w.eval(scriptOf(path.join(ROOT, f)));
  return w;
}
/* the few parts of a page's object that a test needs */
const part = v => v;
const given = (over = {}) => ({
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
  const base = { id: "inv-1", name: "Invented Person", title: "Planner", experience: [] };
  const p = pdlPerson({ ...base, picture: PIC, fit: part(given()) }, 0);
  assert.equal(p.picture, PIC);
  assert.equal(p.fit?.score, 82.6);
  assert.equal(p.score, null, "the search's number is not the app's score");
  assert.equal("picture" in pdlPerson({ ...base, picture: "http://pics.example.com/invented-person.jpg" }, 0), false);
  assert.equal("fit" in pdlPerson(base, 0), false);
});

test("the search's own judgment: its number, its reason and one line for each check, all as text; a verdict it does not know is no line", () => {
  const f = fitOf({ fit: part(given()) });
  assert.equal(f?.score, 83);
  assert.equal(f?.reason, "Invented reason: plans <b>site</b> works.", "the reason is text");
  assert.deepEqual(
    f?.checks.map(c => [c.verdict, c.label, c.preferred, c.hint]),
    [
      ["met", "locations: Belgium", false, "Met: Ghent, Belgium"],
      ["not_shown", "seniority: senior", true, "Not mentioned"],
      ["not_met", "industries: construction", true, "Not met: Invented industry"]
    ]
  );
  assert.equal(
    fitOf(part({ fit: { score: null, reason: null, checks: [] } })),
    null,
    "nothing judged: nothing to draw"
  );
  assert.equal(fitOf({}), null);
});

test("a job the service says is over never stands as the current one: no 'now' without an end, and the job held today comes first", () => {
  const past = { title: "Planner", company: "Invented Works", from: "2015-03-01", to: null, current: false },
    today = { title: "Bid manager", company: "Invented Bids", from: "2020-01-01", to: null, current: true };
  const p = pdlPerson(
    { id: "p1", name: "Invented One", title: "Bid manager", company: "Invented Bids", experience: [past, today] },
    0
  );
  assert.deepEqual(
    (p.positions ?? []).map(j => [j.title, j.company, spanOf(j.from, j.to)]),
    [
      ["Bid manager", "Invented Bids", "2020 to now"],
      ["Planner", "Invented Works", "2015 to unknown"]
    ]
  );
});

test("a person with no job today is named by their headline, not by a job that is over", () => {
  const past = { title: "Planner", company: "Invented Works", from: "2015-03-01", to: "2019-01-01", current: false },
    x = { id: "p2", name: "Invented Two", headline: "Bid manager, open to work", experience: [past] };
  const p = pdlPerson(x, 0);
  assert.deepEqual([p.headline, p.current], ["Bid manager, open to work", "Bid manager, open to work"]);
  assert.deepEqual(
    (p.positions ?? []).map(j => [j.title, j.company]),
    [
      ["Bid manager, open to work", ""],
      ["Planner", "Invented Works"]
    ]
  );
  assert.equal(pdlPerson({ id: "p3", name: "Invented Three" }, 0).current, "Role not given");
});
