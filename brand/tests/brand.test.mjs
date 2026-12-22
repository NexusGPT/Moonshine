/* The name mark and the brand of the settings (invented data only: the agency "Test Agency" and its plain logo are made up).
   - brand/moonshine.svg is the logo file; brand/mark-24.svg, brand/mark-16.svg and brand/lockup.svg are cut from it
     "The name mark": a black line #141414 and a yellow moon #F2B33D; the small form has no stroke under 2 px.
   - public/app/_kit/brand.js draws the same mark into the kit's [data-brand-mark], and applies the boot answer's name
     (page title), logo (the page icon) and colour (the kit's accent) to the page.
   - GET /api/v3/boot answers the name, logo and colour of the settings file (real router, real HTTP on port 0, no database).
   Run: node --test brand/tests/brand.test.mjs */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from "node:fs";
import os from "node:os";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { JSDOM, VirtualConsole } from "jsdom";
import { scriptOf } from "../../scripts/lib/module-as-script.mjs";
import { el } from "../../server/page-of.mjs";

/** The port a listening server holds. @param {import("node:net").Server} s */
const portOf = s => {
  const a = s.address();
  return typeof a === "object" && a ? a.port : 0;
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUB = path.join(ROOT, "public/app");
const INK = "#141414",
  MOON = "#F2B33D";
/** The value, once it is known to be there. @template T @param {T | null | undefined} v @returns {T} */
const must = v => {
  assert.ok(v);
  return v;
};
const read = f => readFileSync(path.join(ROOT, f), "utf8");
const attrs = (svg, name) => [...svg.matchAll(new RegExp(`\\b${name}="([^"]*)"`, "g"))].map(m => m[1]);
/** @typedef {{ brand: { name: string, logo: string | null, colour: string, accent: string | null }, words: { roles: { recruiter: string, lead: string }, stages: string[] } }} Boot */
/** @type {Boot} */
const APP = {
  brand: { name: "Test Agency", logo: null, colour: "#336699", accent: null },
  words: { roles: { recruiter: "Recruiter", lead: "Team lead" }, stages: ["A", "B", "C", "D", "E", "F"] }
};

/** @param {string} alt @param {Boot | null} [app] */
function render(alt, app = APP) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => errors.push(String(e.message || e).split("\n")[0]));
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
    "_data/data.js",
    "ui/words.js",
    "_kit/brand.js",
    "_kit/alts.js",
    "_kit/routes.js",
    "_kit/tip.js",
    "_kit/app.js"
  ])
    w.eval(scriptOf(path.join(PUB, f)));
  return { w, doc: w.document, errors };
}
const execGit = args =>
  spawnSync("git", ["-C", ROOT, ...args], { encoding: "utf8" })
    .stdout.split("\n")
    .filter(Boolean);
const settle = w => new Promise(r => w.setTimeout(r, 0));

test("brand/moonshine.svg is the logo file: the mark, then the word, in black", () => {
  const svg = read("brand/moonshine.svg");
  assert.match(svg, /viewBox="0 0 512 512"/);
  assert.deepEqual([...new Set(attrs(svg, "fill"))], ["#000"], "one colour");
  assert.equal((svg.match(/<(path|circle|rect)\b/g) || []).length, 11, "the mark and the ten shapes of the word");
});

test("brand/mark-24.svg and brand/mark-16.svg: the mark alone, the first shape of the logo file, in a square box", () => {
  const first = must(/<path d="([^"]+)"/.exec(read("brand/moonshine.svg")))[1];
  for (const n of [24, 16]) {
    const svg = read(`brand/mark-${n}.svg`);
    assert.match(svg, new RegExp(`^<svg [^>]*width="${n}" height="${n}"`));
    assert.equal(must(/<path d="([^"]+)"/.exec(svg))[1], first, "the same drawing as the logo file's mark");
    const [, , w, h] = must(/viewBox="([^"]+)"/.exec(svg))[1]
      .split(" ")
      .map(Number);
    assert.equal(w, h, "a square box");
    assert.deepEqual(attrs(svg, "fill"), ["#000"]);
  }
});

test("brand/lockup.svg: the logo file's shapes in a box cut to the drawing", () => {
  const shapes = s => s.match(/<(?:path|circle|rect)\b[^>]*\/>/g) || [];
  assert.deepEqual(shapes(read("brand/lockup.svg")), shapes(read("brand/moonshine.svg")));
  assert.match(read("brand/lockup.svg"), /viewBox="0 190 512 132"/);
});

test("brand.js draws the same two forms as the files", () => {
  const { w } = render("06");
  assert.equal(w.APPMARK.svg(24), read("brand/mark-24.svg").trim());
  assert.equal(w.APPMARK.svg(16), read("brand/mark-16.svg").trim());
  const shapes = t => t.match(/<(?:path|circle|rect)\b[^>]*\/>/g) || [];
  assert.deepEqual(
    shapes(w.APPMARK.lockup()),
    shapes(read("brand/lockup.svg")),
    "the whole logo of the page is the file's"
  );
});

test("no other picture sits in brand/: the logo file and its three forms only (no firm logo)", t => {
  // the list is the shipped product's; a renamed copy brings its own pictures into brand/
  if (!/^product:\s*\n\s+name:\s*Moonshine\s*$/m.test(read("moonshine.settings.yaml")))
    return t.skip("a renamed copy brings its own pictures");
  const pics = execGit(["ls-files", "--others", "--cached", "--exclude-standard", "brand"]).filter(f =>
    /\.(png|jpe?g|gif|svg|webp|ico)$/i.test(f)
  );
  assert.deepEqual(pics.sort(), ["brand/lockup.svg", "brand/mark-16.svg", "brand/mark-24.svg", "brand/moonshine.svg"]);
});

test("the kit with brand.js and the boot answer: the name, the mark, the title, the colour, the page icon", async () => {
  for (const [alt, where] of [
    ["06", ".side"],
    ["07", ".tnav"]
  ]) {
    const { w, doc, errors } = render(alt);
    await settle(w);
    assert.deepEqual(errors, []);
    assert.deepEqual(
      [...doc.querySelectorAll(`${where} [data-brand-name]`)].map(n => n.textContent),
      ["Test Agency"]
    );
    const marks = [...doc.querySelectorAll(`${where} [data-brand-mark]`)];
    assert.ok(marks.length >= 1, `a mark place in ${where}`);
    for (const m of marks)
      assert.ok(m.querySelector("svg") && m.innerHTML.includes("m110.5 223.8"), `the mark is drawn in ${where}`);
    assert.equal(doc.title, "Test Agency");
    assert.equal(
      doc.documentElement.style.getPropertyValue("--blue"),
      "#336699",
      "the settings colour is the kit's accent"
    );
    assert.equal(doc.documentElement.style.getPropertyValue("--brand"), "#336699");
    const icon = doc.querySelector("link[rel=icon]");
    assert.ok(icon && icon.getAttribute("href")?.startsWith("data:image/svg+xml"), "the page icon is the small mark");
    assert.ok(!doc.body.innerHTML.includes("Moonshine"), "no product-name literal is drawn");
  }
});

test("a logo in the boot answer: the kit shows it, no mark is drawn, and it is the page icon", async () => {
  const app = { ...APP, brand: { ...APP.brand, logo: "/brand/test-logo.svg", accent: "#224466" } };
  const { w, doc, errors } = render("06", app);
  await settle(w);
  assert.deepEqual(errors, []);
  assert.equal(el(doc, ".side img.logo").getAttribute("src"), "/brand/test-logo.svg");
  assert.equal(doc.querySelectorAll(".side [data-brand-mark] svg").length, 0);
  assert.equal(el(doc, "link[rel=icon]").getAttribute("href"), "/brand/test-logo.svg");
  assert.equal(doc.documentElement.style.getPropertyValue("--brand-accent"), "#224466");
});

test("with no boot answer and no server: the product's own name and its whole logo, the word in its own lettering", async () => {
  const { w, doc } = render("06", null);
  await settle(w);
  assert.equal(doc.title, "Moonshine");
  assert.ok(doc.querySelector(".side [data-brand-lockup] svg"), "the whole logo in the side bar");
  assert.equal(doc.querySelectorAll(".side [data-brand-name]").length, 0, "no typed name beside it");
});

test("brand/README.md tells a builder where the logo goes and to restart to apply", () => {
  const md = read("brand/README.md");
  assert.match(md, /restart to apply[^(\n]*\(pnpm run up\)/i);
  assert.match(md, /product\.logo|logo:/);
});

/* ---- the boot answer, from a settings file naming another name, logo and colour ---- */
const TMP = mkdtempSync(path.join(os.tmpdir(), "ms-brand-"));
const made = [];
after(() => {
  rmSync(TMP, { recursive: true, force: true });
  for (const f of made) rmSync(f, { force: true });
});

async function bootWith(product) {
  const fixture = read("server/connectors/fixtures/settings.yaml").replace(
    /^product:\n(  .*\n)+/m,
    `product:\n${Object.entries(product)
      .map(([k, v]) => `  ${k}: "${v}"\n`)
      .join("")}`
  );
  const file = path.join(TMP, `settings-${made.length}-${Date.now()}.yaml`);
  writeFileSync(file, `# Invented test settings (brand lane test).\n${fixture}`);
  process.env.MOONSHINE_SETTINGS = file;
  const { forgetSettings } = await import(path.join(ROOT, "server/settings/load.mjs"));
  forgetSettings();
  const { createAppRouter } = await import(path.join(ROOT, "server/app/router.mjs"));
  const router = await createAppRouter({ db: null, twin: false, roots: [path.join(ROOT, "server/app/routes/v3")] });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  const base = `http://127.0.0.1:${portOf(server)}`;
  try {
    const one = await (await fetch(`${base}/api/v3/boot/app`)).json();
    const res = await fetch(`${base}/api/v3/boot?with=app`);
    return { one, all: await res.json(), status: res.status };
  } finally {
    await new Promise(r => {
      server.closeAllConnections();
      server.close(r);
    });
    delete process.env.MOONSHINE_SETTINGS;
    forgetSettings();
  }
}

test("GET /api/v3/boot answers the name and the colours of the settings file", async () => {
  const b = await bootWith({ name: "Test Agency", colour: "#2f6f4e", accent: "#1d4a33" });
  assert.equal(b.status, 200);
  for (const app of [b.one, b.all.app])
    assert.deepEqual(app.brand, { name: "Test Agency", logo: null, colour: "#2f6f4e", accent: "#1d4a33" });
});

test("GET /api/v3/boot answers a logo file of the brand folder: brand/test-logo.svg", async () => {
  const logo = path.join(ROOT, "brand/test-logo.svg");
  if (!existsSync(logo)) {
    writeFileSync(
      logo,
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="12" fill="#2f6f4e"/></svg>\n'
    );
    made.push(logo);
  }
  const b = await bootWith({ name: "Test Agency", colour: "#2f6f4e", logo: "brand/test-logo.svg" });
  assert.equal(b.status, 200);
  assert.deepEqual(b.one.brand, { name: "Test Agency", logo: "/brand/test-logo.svg", colour: "#2f6f4e", accent: null });
});
