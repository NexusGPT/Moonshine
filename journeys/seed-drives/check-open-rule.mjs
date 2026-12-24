// No browser.
// The rule lives in ONE place: public/app/ui/data.ts (X.needOpen, X.openNeeds, X.needClosed). This check reads every file of
// public/app/ui, its folders included, and prints a fault as file:line when a file other than data.ts tests a need's closed state by itself
// (state === "closed", state !== "closed", a pattern with "closed" tested on a state).
// Comments are not read. Exit 1 on a fault, 0 when there is none. UI=<folder> reads another copy of the screens.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const UI = process.env.UI || path.join(HERE, "../../public/app/ui");
const TEST = [
  /\bstate\s*(===|!==|==|!=)\s*["'`]closed["'`]/,
  /["'`]closed["'`]\s*(===|!==|==|!=)\s*[\w$.\]\[)]*\bstate\b/,
  /\/[^/\n]*\bclosed\b[^/\n]*\/[gimsuy]*\.test\([^)\n]*\bstate\b/
];
const strip = src =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "))
    .split("\n")
    .map(l => (/^\s*\/\//.test(l) ? "" : l));
const files = fs
  .readdirSync(UI, { recursive: true })
  .filter(f => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))
  .sort();
const faults = [];
for (const f of files) {
  const L = strip(fs.readFileSync(path.join(UI, f), "utf8"));
  if (f !== "data.ts")
    L.forEach((l, i) => {
      if (TEST.some(r => r.test(l)))
        faults.push(`${f}:${i + 1} tests the closed state by itself: ${l.trim().slice(0, 140)}`);
    });
}
faults.forEach(x => console.log("FAULT " + x));
console.log(`read ${files.length} files of ${path.relative(process.cwd(), UI) || UI}`);
console.log(faults.length ? `RESULT ${faults.length} faults` : "RESULT no fault");
process.exit(faults.length ? 1 : 0);
