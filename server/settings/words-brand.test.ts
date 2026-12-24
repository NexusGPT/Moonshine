/* The words and the brand of the settings in the screens: public/app/ui/words.ts and the kit (public/app/_kit/app.ts),
   rendered in jsdom with a boot answer naming the invented agency "Test Agency" and invented role and stage words. */

import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import { scriptOf } from "../../scripts/lib/module-as-script.ts";
import { el } from "../page-of.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUB = path.join(ROOT, "public/app");
const APP: {
  brand: { name: string; logo: null; colour: string; chart?: string };
  words: { roles: { recruiter: string; lead: string }; stages: string[] };
  connectors?: { [kind: string]: { label: string; state?: string } };
} = {
  brand: { name: "Test Agency", logo: null, colour: "#336699" },
  words: {
    roles: { recruiter: "Invented recruiter word", lead: "Invented lead word" },
    stages: ["Stage A", "Stage B", "Stage C", "Stage D", "Stage E", "Stage F"]
  }
};

function render(alt: string, app: typeof APP | null = APP) {
  const errors: string[] = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => errors.push(String(e.message || e)));
  const dom = new JSDOM(
    `<!doctype html><html><head><title>x</title></head><body data-alt="${alt}" data-view="o01-home"><div id="app"></div></body></html>`,
    {
      url: "http://127.0.0.1/app/ui/index.html",
      runScripts: "outside-only",
      virtualConsole: vc,
      pretendToBeVisual: true
    }
  );
  const w = dom.window;
  if (app) w.APPBOOT = { app };
  w.lucide = { createIcons() {} };
  for (const f of [
    "_data/data.ts",
    "ui/words.ts",
    "_kit/brand.ts",
    "_kit/alts.ts",
    "_kit/routes.ts",
    "_kit/tip.ts",
    "_kit/app.ts"
  ])
    w.eval(scriptOf(path.join(PUB, f)));
  return { w, doc: w.document, errors };
}

test("the side menu (layout 06) shows the product name of the boot answer", () => {
  const { doc, errors } = render("06");
  assert.deepEqual(errors, []);
  assert.deepEqual(
    [...doc.querySelectorAll(".side [data-brand-name]")].map(n => n.textContent),
    ["Test Agency"]
  );
  assert.ok(!doc.body.innerHTML.includes("Moonshine"), "no product-name literal is drawn");
});

test("the top bar (layout 07) shows the product name of the boot answer", () => {
  const { doc, errors } = render("07");
  assert.deepEqual(errors, []);
  assert.deepEqual(
    [...doc.querySelectorAll(".tnav [data-brand-name]")].map(n => n.textContent),
    ["Test Agency"]
  );
});

test("words.ts: the roles and the six stages of the boot answer; the brand", () => {
  const { w } = render("06");
  assert.equal(w.APPWORDS.role("recruiter"), "Invented recruiter word");
  assert.equal(w.APPWORDS.role("lead"), "Invented lead word");
  assert.deepEqual([...w.APPWORDS.stages], APP.words.stages);
  assert.equal(w.APPBRAND.name, "Test Agency");
  assert.equal(
    w.document.documentElement.style.getPropertyValue("--blue"),
    "#336699",
    "the brand colour is the kit's accent"
  );
  assert.equal(
    w.document.documentElement.style.getPropertyValue("--chart"),
    "#0078d7",
    "no chart colour: the charts' own blue"
  );
  w.APPWORDS.setRoles({ lead: "The Team screen's word" });
  assert.equal(w.APPWORDS.role("lead"), "The Team screen's word", "the Team screen's words win");
});

test("the signed-out side line names the recruiter role of the settings", () => {
  const { doc } = render("06");
  assert.match(el(doc, "[data-me-sub]").textContent, /^Invented recruiter word · /);
});

test("the chart colour of the boot answer is the charts' colour, apart from the brand colour", () => {
  const { w } = render("06", { ...APP, brand: { ...APP.brand, chart: "#2e8b57" } });
  assert.equal(w.document.documentElement.style.getPropertyValue("--chart"), "#2e8b57");
  assert.equal(w.document.documentElement.style.getPropertyValue("--blue"), "#336699");
});

test("a service is called by its name once it is connected; the sample one that stands in for nothing is not", () => {
  const named = (state?: string) =>
    render("06", { ...APP, connectors: { "people-search": { label: "Invented search", state } } }).w.APPSERVICE.search;
  assert.equal(named("none"), "the people search");
  for (const state of ["ready", "waiting", undefined]) assert.equal(named(state), "Invented search");
});

test("with no boot answer and no server, the product's own words: Moonshine, Recruiter, Team lead", () => {
  const { w } = render("06", null);
  assert.equal(w.APPBRAND.name, "Moonshine");
  assert.deepEqual({ ...w.APPWORDS.roles }, { recruiter: "Recruiter", lead: "Team lead" });
});
