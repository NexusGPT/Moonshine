#!/usr/bin/env node
// check-tags: every script and stylesheet that public/app/ui/index.html loads is a file on disk.
//   node scripts/codemod/check-tags.mjs [page]   (default public/app/ui/index.html)
// Reads <script src="..."> and <link ... href="..."> (stylesheets and preloads); outside addresses (http:, https:, data:, //)
// are left out. Prints one line per missing file, then "tags: N, missing M"; exit 1 when M > 0.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const page = join(REPO, process.argv[2] || "public/app/ui/index.html");
const html = readFileSync(page, "utf8").replace(/<!--[\s\S]*?-->/g, "");
const refs = [];
for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) refs.push(["script", m[1]]);
for (const m of html.matchAll(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi)) refs.push(["link", m[1]]);
let missing = 0,
  n = 0;
for (const [kind, ref] of refs) {
  if (/^(https?:|data:|\/\/|#)/i.test(ref)) continue;
  n++;
  const file = join(dirname(page), ref.split(/[?#]/)[0]);
  if (!existsSync(file) || !statSync(file).isFile()) {
    missing++;
    console.log(`missing ${kind}: ${ref}`);
  }
}
console.log(`tags: ${n}, missing ${missing}`);
process.exitCode = missing ? 1 : 0;
