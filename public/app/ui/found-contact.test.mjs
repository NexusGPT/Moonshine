/* "Get contact details" of a person a search found (screen-searches-prof.js ctBox): offered only when the people search gives contact
   details, asked only on the click, then the e-mail and phone found, or "No email or phone found", or the server's refusal in its words.
   Invented people and placeholder addresses only.
   Run: node --test public/app/ui/found-contact.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import { scriptOf } from "../../../scripts/lib/module-as-script.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
/* the page's scripts in their order of index.html (app.js last); `contact`: the boot answer's app.search.contact */
function page(contact) {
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
  w.APPBOOT = {
    app: { connectors: { "people-search": { label: "Invented Search" } }, search: { defaultPlace: "", contact } }
  };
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
const person = () => ({
  pdl: true,
  id: "pdl-per_a1b2c3d4e5f6a7b8c9d0e1f2",
  name: "Ines Vandaal",
  linkedin: "https://www.linkedin.com/in/ines-vandaal-invented"
});
/** The box drawn in the page, a fetch that answers `answer` ([status, body]) and records what it was asked. */
function drawn(w, p, answer) {
  const asked = [];
  w.fetch = async (url, init) => {
    asked.push([url, JSON.parse(init.body)]);
    return { status: answer[0], json: async () => answer[1] };
  };
  const box = w.document.createElement("div");
  box.innerHTML = w.O01SRP.ctBox(w.APP, p, "run-invented-1");
  w.document.body.appendChild(box);
  return { box, asked };
}
const settle = () => new Promise(ok => setTimeout(ok, 20));

test("not offered when the people search gives no contact details: the contact lines only, no button", () => {
  const w = page(false);
  const html = w.O01SRP.ctBox(w.APP, person(), "run-invented-1");
  assert.ok(!html.includes("data-ct-ask"));
});

test("offered: one button, nothing asked before the click; the click asks the run's person once and draws what was found", async () => {
  const w = page(true),
    p = person();
  const { box, asked } = drawn(w, p, [
    200,
    {
      contact: { email: "ines.vandaal@example.com", phone: "+44 7700 900123", askedAt: "2026-12-21T10:00:00.000Z" },
      paid: true
    }
  ]);
  assert.match(box.textContent, /Get contact details/);
  assert.ok(!/No email or phone found/.test(box.textContent), 'not asked yet is not "nothing found"');
  assert.equal(asked.length, 0, "nothing is asked by drawing the box");
  box.querySelector("[data-ct-ask]").click();
  await settle();
  assert.deepEqual(asked, [
    ["/api/v3/people-search/contact", { runId: "run-invented-1", id: "per_a1b2c3d4e5f6a7b8c9d0e1f2" }]
  ]);
  const now = w.document.querySelector("[data-ct-box]");
  assert.match(now.textContent, /ines\.vandaal@example\.com/);
  assert.match(now.textContent, /\+44 7700 900123/);
  assert.equal(now.querySelector("[data-ct-ask]"), null, "asked once: no button again");
});

test('nothing found: "No email or phone found" and no button', async () => {
  const w = page(true);
  const { box } = drawn(w, person(), [
    200,
    { contact: { email: null, phone: null, askedAt: "2026-12-21T10:00:00.000Z" }, paid: true }
  ]);
  box.querySelector("[data-ct-ask]").click();
  await settle();
  const now = w.document.querySelector("[data-ct-box]");
  assert.match(now.textContent, /No email or phone found for this person/);
  assert.equal(now.querySelector("[data-ct-ask]"), null);
});

test("a refusal is said in the server's words, with Try again", async () => {
  const w = page(true);
  const words = "The people search has no credits left: add credits, then try again.";
  const { box } = drawn(w, person(), [400, { error: { code: "refused", message: words, field: null } }]);
  box.querySelector("[data-ct-ask]").click();
  await settle();
  const now = w.document.querySelector("[data-ct-box]");
  assert.equal(now.querySelector("[data-ct-fail]").textContent, words);
  assert.match(now.querySelector("[data-ct-ask]").textContent, /Try again/);
});

test("a person read again with the contact details kept for them shows them at once, with no button", () => {
  const w = page(true);
  const p = w.O01PDL.person({
    id: "per_a1b2c3d4e5f6a7b8c9d0e1f2",
    name: "Ines Vandaal",
    linkedin: "https://www.linkedin.com/in/ines-vandaal-invented",
    contactKept: { email: "ines.vandaal@example.com", phone: "+44 7700 900123", askedAt: "2026-12-21T10:00:00.000Z" }
  });
  const box = w.document.createElement("div");
  box.innerHTML = w.O01SRP.ctBox(w.APP, p, "run-invented-1");
  assert.match(box.textContent, /ines\.vandaal@example\.com/);
  assert.match(box.textContent, /\+44 7700 900123/);
  assert.equal(box.querySelector("[data-ct-ask]"), null, "asked before: no button");
});
