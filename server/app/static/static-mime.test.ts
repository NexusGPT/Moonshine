/* The type the server gives each static file it ships (server/static-mime.ts, used by server/server.ts).
   Why: a browser refuses to load a script MODULE whose type is not a script type. The local tools serve .mjs as a script, so no click test saw it.
   This test walks public/ and fails when a shipped file has an extension with no type, or a script module is not a script.
   Run: node --test server/app/static/static-mime.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MIME, typeOf, FALLBACK_TYPE } from "../../static-mime.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const PUB = path.join(ROOT, "public");
const walk = d =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(PUB).filter(f => !/(^|\/)\.[^/]+$|\.tsx?$/.test(f));

test("every extension shipped under public/ has a type", () => {
  const exts = [...new Set<string>(files.map(f => path.extname(f).toLowerCase()).filter(Boolean))].sort();
  assert.ok(exts.length >= 5, "public/ holds at least the page, scripts, styles, pictures and a font");
  const missing = exts.filter(e => !MIME[e]);
  assert.deepEqual(missing, [], "extensions shipped with no type: " + missing.join(", "));
});

test("a script module (.mjs) is served as a script, and so is every file of the PDF reader", () => {
  assert.equal(typeOf("/x/pdf.min.mjs"), "text/javascript");
  const pdf = files.filter(f => /_vendor\/pdfjs\/.*\.mjs$/.test(f));
  assert.ok(pdf.length >= 2, "the PDF reader ships its library and its worker");
  for (const f of pdf) assert.equal(typeOf(f), "text/javascript", path.relative(ROOT, f));
});

test("the types the page already relied on are unchanged, and an unknown extension falls back", () => {
  assert.equal(typeOf("a.html"), "text/html");
  assert.equal(typeOf("a.js"), "text/javascript");
  assert.equal(typeOf("a.css"), "text/css");
  assert.equal(typeOf("a.svg"), "image/svg+xml");
  assert.equal(typeOf("a.json"), "application/json");
  assert.equal(typeOf("a.png"), "image/png");
  assert.equal(typeOf("a.webp"), "image/webp");
  assert.equal(typeOf("a.ico"), "image/x-icon");
  assert.equal(typeOf("a.woff2"), "font/woff2");
  assert.equal(typeOf("A.MJS"), "text/javascript", "the extension is read in any letter case");
  assert.equal(typeOf("a.unknownext"), FALLBACK_TYPE);
  assert.equal(typeOf("LICENSE"), FALLBACK_TYPE);
});

test("a photograph (.jpg, .jpeg) is served as image/jpeg, and so is every .jpg under public/", () => {
  assert.equal(typeOf("a.jpg"), "image/jpeg");
  assert.equal(typeOf("A.JPEG"), "image/jpeg");
  for (const f of files.filter(x => /\.jpe?g$/i.test(x))) assert.equal(typeOf(f), "image/jpeg", path.relative(ROOT, f));
});
