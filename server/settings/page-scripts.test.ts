/* The brand of the settings reaches the pages: every page that loads the kit loads public/app/_kit/brand.js
   right after ui/words.js (brand.js reads window.APPBRAND, which words.js sets) and before the kit's app.js.
   The Welcome page (public/app/welcome/) loads no kit file: it reads the brand itself (welcome.js). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUB = path.join(ROOT, "public/app");
/* a page's scripts in order; main.js stands for the app's modules, which it starts in the order of its imports */
const modulesOf = file =>
  [...readFileSync(file, "utf8").matchAll(/^import \* as \w+ from "([^"]+)";$/gm)].map(m => m[1].replace(/^\.\//, ""));
const scriptsOf = file =>
  [...readFileSync(file, "utf8").matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].flatMap(m =>
    m[1] === "main.js" ? modulesOf(path.join(path.dirname(file), "main.js")) : [m[1]]
  );
const pages = (dir: string, out: string[] = []) => {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (name === "_vendor") continue;
    if (statSync(p).isDirectory()) pages(p, out);
    else if (name.endsWith(".html")) out.push(p);
  }
  return out;
};
const loadsKit = srcs => srcs.some(s => s.includes("_kit/"));

test("the app's page loads ../_kit/brand.js right after words.js and before the kit's app.js", () => {
  const srcs = scriptsOf(path.join(PUB, "ui/index.html"));
  const w = srcs.indexOf("words.js");
  assert.ok(w >= 0, "index.html loads words.js");
  assert.equal(srcs[w + 1], "../_kit/brand.js");
  assert.equal(srcs.filter(s => s.endsWith("brand.js")).length, 1, "one brand.js line");
  assert.ok(srcs.indexOf("../_kit/brand.js") < srcs.indexOf("../_kit/app.js"));
});

test("every page that loads the kit loads brand.js after its words.js; the Welcome page loads no kit file", () => {
  const all = pages(PUB);
  assert.ok(all.length >= 2, `pages found: ${all.length}`);
  for (const file of all) {
    const srcs = scriptsOf(file),
      rel = path.relative(ROOT, file);
    if (!loadsKit(srcs)) continue;
    const w = srcs.findIndex(s => s.endsWith("words.js"));
    assert.ok(w >= 0 && srcs[w + 1]?.endsWith("_kit/brand.js"), `${rel}: brand.js right after words.js`);
  }
  assert.equal(loadsKit(scriptsOf(path.join(PUB, "welcome/index.html"))), false, "the Welcome page draws its own mark");
});
