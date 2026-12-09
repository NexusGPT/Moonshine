/* The name mark and the brand of the settings (invented data only: the agency "Test Agency" and its plain logo are made up).
   - brand/mark-24.svg (the full form, from 24 px) and brand/mark-16.svg (the small form) hold the colours of docs/DESIGN.md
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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUB = path.join(ROOT, "public/app");
const INK = "#141414", MOON = "#F2B33D";
const read = (f) => readFileSync(path.join(ROOT, f), "utf8");
const attrs = (svg, name) => [...svg.matchAll(new RegExp(`\\b${name}="([^"]*)"`, "g"))].map((m) => m[1]);
const APP = { brand: { name: "Test Agency", logo: null, colour: "#336699", accent: null }, words: { roles: { recruiter: "Recruiter", lead: "Team lead" }, stages: ["A", "B", "C", "D", "E", "F"] } };

function render(alt, app = APP) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(String(e.message || e).split("\n")[0]));
  const dom = new JSDOM(`<!doctype html><html><head><title>x</title></head><body data-alt="${alt}" data-view="o01-home"><div id="app"></div></body></html>`, { url: "http://127.0.0.1/app/ui/index.html", runScripts: "outside-only", virtualConsole: vc, pretendToBeVisual: true });
  const w = dom.window;
  if (app) w.APPBOOT = { app };
  w.lucide = { createIcons() {} };
  for (const f of ["_data/data.js", "ui/words.js", "_kit/brand.js", "_kit/alts.js", "_kit/routes.js", "_kit/tip.js", "_kit/app.js"]) w.eval(readFileSync(path.join(PUB, f), "utf8"));
  return { w, doc: w.document, errors };
}
const execGit = (args) => spawnSync("git", ["-C", ROOT, ...args], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
const settle = (w) =>new Promise((r) => w.setTimeout(r, 0));

test("brand/mark-24.svg: the full form, a black line and a yellow crescent, 24 px", () => {
  const svg = read("brand/mark-24.svg");
  assert.match(svg, /^<svg [^>]*viewBox="0 0 24 24"/);
  assert.match(svg, /width="24" height="24"/);
  assert.deepEqual([...new Set(attrs(svg, "stroke"))], [INK], "every line is #141414");
  assert.ok(attrs(svg, "fill").includes(MOON), "the moon is #F2B33D");
  assert.match(svg, /<mask /, "the moon is a crescent: a disc with a disc cut out");
});

test("brand/mark-16.svg: the small form, the jar filled, the moon a full disc, nothing under 2 px", () => {
  const svg = read("brand/mark-16.svg");
  assert.match(svg, /^<svg [^>]*viewBox="0 0 16 16"/);
  assert.ok(attrs(svg, "fill").includes(INK) && attrs(svg, "fill").includes(MOON), "a #141414 jar and a #F2B33D moon");
  for (const w of attrs(svg, "stroke-width")) assert.ok(Number(w) >= 2, `a stroke of ${w} px`);
  assert.equal(attrs(svg, "stroke").filter((s) => s !== "none").length, 0, "the small form is filled, not drawn in line");
  assert.doesNotMatch(svg, /<mask /, "the moon is a full disc");
  /* the jar body runs from x 3.75 to 12.25 and down to y 14.25: the dark ring around the moon is 2 px or more on every side */
  const [cx, cy, r] = ["cx", "cy", "r"].map((a) => Number(attrs(svg, a)[0]));
  assert.ok(cx - r - 3.75 >= 2 && 12.25 - (cx + r) >= 2 && 14.25 - (cy + r) >= 2, `the moon at ${cx},${cy} r ${r} leaves less than 2 px of jar`);
  assert.ok(2 * r >= 4, "the moon is at least 4 px across");
});

test("brand.js draws the same two forms as the files", () => {
  const { w } = render("06");
  assert.equal(w.APPMARK.svg(24), read("brand/mark-24.svg").trim());
  assert.equal(w.APPMARK.svg(16), read("brand/mark-16.svg").trim());
});

test("no other picture sits in brand/: the two forms only (no firm logo)", () => {
  const pics = execGit(["ls-files", "--others", "--cached", "--exclude-standard", "brand"]).filter((f) => /\.(png|jpe?g|gif|svg|webp|ico)$/i.test(f));
  assert.deepEqual(pics.sort(), ["brand/mark-16.svg", "brand/mark-24.svg"]);
});

test("the kit with brand.js and the boot answer: the name, the mark, the title, the colour, the page icon", async () => {
  for (const [alt, where] of [["06", ".side"], ["07", ".tnav"]]) {
    const { w, doc, errors } = render(alt);
    await settle(w);
    assert.deepEqual(errors, []);
    assert.deepEqual([...doc.querySelectorAll(`${where} [data-brand-name]`)].map((n) => n.textContent), ["Test Agency"]);
    const marks = [...doc.querySelectorAll(`${where} [data-brand-mark]`)];
    assert.ok(marks.length >= 1, `a mark place in ${where}`);
    for (const m of marks) assert.ok(m.querySelector("svg") && m.innerHTML.includes(MOON), `the mark is drawn in ${where}`);
    assert.equal(doc.title, "Test Agency");
    assert.equal(doc.documentElement.style.getPropertyValue("--blue"), "#336699", "the settings colour is the kit's accent");
    assert.equal(doc.documentElement.style.getPropertyValue("--brand"), "#336699");
    const icon = doc.querySelector("link[rel=icon]");
    assert.ok(icon && icon.getAttribute("href").startsWith("data:image/svg+xml"), "the page icon is the small mark");
    assert.ok(!doc.body.innerHTML.includes("Moonshine"), "no product-name literal is drawn");
  }
});

test("a logo in the boot answer: the kit shows it, no mark is drawn, and it is the page icon", async () => {
  const app = { ...APP, brand: { ...APP.brand, logo: "/brand/test-logo.svg", accent: "#224466" } };
  const { w, doc, errors } = render("06", app);
  await settle(w);
  assert.deepEqual(errors, []);
  assert.equal(doc.querySelector(".side img.logo").getAttribute("src"), "/brand/test-logo.svg");
  assert.equal(doc.querySelectorAll(".side [data-brand-mark] svg").length, 0);
  assert.equal(doc.querySelector("link[rel=icon]").getAttribute("href"), "/brand/test-logo.svg");
  assert.equal(doc.documentElement.style.getPropertyValue("--brand-accent"), "#224466");
});

test("with no boot answer and no server: the product's own name and the Jar", async () => {
  const { w, doc } = render("06", null);
  await settle(w);
  assert.equal(doc.title, "Moonshine");
  assert.ok(doc.querySelector(".side [data-brand-mark] svg"));
});

test("brand/README.md tells a builder where the logo goes and to restart to apply", () => {
  const md = read("brand/README.md");
  assert.match(md, /restart to apply[^(\n]*\(npm run up\)/i);
  assert.match(md, /product\.logo|logo:/);
});

/* ---- the boot answer, from a settings file naming another name, logo and colour ---- */
const TMP = mkdtempSync(path.join(os.tmpdir(), "ms-brand-"));
const made = [];
after(() => { rmSync(TMP, { recursive: true, force: true }); for (const f of made) rmSync(f, { force: true }); });

async function bootWith(product) {
  const fixture = read("server/connectors/fixtures/settings.yaml").replace(/^product:\n(  .*\n)+/m, `product:\n${Object.entries(product).map(([k, v]) => `  ${k}: "${v}"\n`).join("")}`);
  const file = path.join(TMP, `settings-${made.length}-${Date.now()}.yaml`);
  writeFileSync(file, `# Invented test settings (brand lane test).\n${fixture}`);
  process.env.MOONSHINE_SETTINGS = file;
  const { forgetSettings } = await import(path.join(ROOT, "server/settings/load.mjs"));
  forgetSettings();
  const { createAppRouter } = await import(path.join(ROOT, "server/app/router.mjs"));
  const router = await createAppRouter({ db: null, twin: false, roots: [path.join(ROOT, "server/app/routes/v3")] });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url, "http://127.0.0.1")));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const one = await (await fetch(`${base}/api/v3/boot/app`)).json();
    const res = await fetch(`${base}/api/v3/boot?with=app`);
    return { one, all: await res.json(), status: res.status };
  } finally {
    await new Promise((r) => { server.closeAllConnections(); server.close(r); });
    delete process.env.MOONSHINE_SETTINGS;
    forgetSettings();
  }
}

test("GET /api/v3/boot answers the name and the colours of the settings file", async () => {
  const b = await bootWith({ name: "Test Agency", colour: "#2f6f4e", accent: "#1d4a33" });
  assert.equal(b.status, 200);
  for (const app of [b.one, b.all.app]) assert.deepEqual(app.brand, { name: "Test Agency", logo: null, colour: "#2f6f4e", accent: "#1d4a33" });
});

test("GET /api/v3/boot answers a logo file of the brand folder: brand/test-logo.svg", async () => {
  const logo = path.join(ROOT, "brand/test-logo.svg");
  if (!existsSync(logo)) { writeFileSync(logo, '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="12" fill="#2f6f4e"/></svg>\n'); made.push(logo); }
  const b = await bootWith({ name: "Test Agency", colour: "#2f6f4e", logo: "brand/test-logo.svg" });
  assert.equal(b.status, 200);
  assert.deepEqual(b.one.brand, { name: "Test Agency", logo: "/brand/test-logo.svg", colour: "#2f6f4e", accent: null });
});
