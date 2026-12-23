// No browser.
// The rule lives in ONE place: public/app/ui/data.ts (X.needOpen, X.openNeeds, X.needClosed). This check reads every .js file of
// public/app/ui and prints a fault as file:line when
//   (a) a file other than data.ts tests a need's closed state by itself (state === "closed", state !== "closed", a pattern with "closed" tested on a state);
//   (b) a file reads the needs list of the app (X.needs, XX.needs, data(K).needs, O01X.needs, c.X.needs) and never calls X.needOpen, X.openNeeds or
//       X.needClosed, unless ALLOW below names that file with its reason.
// Comments are not read. Exit 1 on a fault, 0 when there is none. UI=<folder> reads another copy of the screens.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const UI = process.env.UI || path.join(HERE, "../../public/app/ui");
/* one line per file: a file that reads the needs list only to find ONE need by its place or id, or to write (LOOKUP / WRITE of the rule of use) */
const ALLOW = {
  "data.ts": "the rule itself: it builds the list and defines needOpen, openNeeds, needClosed",
  "screen-searches.ts":
    "LOOKUP only: the need of a search by its place (742), its place for a key (745), the sample's need 0 (804)"
};
const TEST = [
  /\bstate\s*(===|!==|==|!=)\s*["'`]closed["'`]/,
  /["'`]closed["'`]\s*(===|!==|==|!=)\s*[\w$.\]\[)]*\bstate\b/,
  /\/[^/\n]*\bclosed\b[^/\n]*\/[gimsuy]*\.test\([^)\n]*\bstate\b/
];
const READ = /(?:\bX{1,2}|\bX0|\bdata\(\s*\w*\s*\)|\bO01X|\.X)\.needs\b/;
const RULE =
  /(?:\bX{1,2}|\bX0|\bdata\(\s*\w*\s*\)|\bO01X|\.X)\.(needOpen|openNeeds|needClosed)\b|\bO01NEEDSHUT\b/; /* the rule asked of the app's data (another object's openNeeds, a CRM count, is not the rule) */
const strip = src =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "))
    .split("\n")
    .map(l => (/^\s*\/\//.test(l) ? "" : l));
const files = fs
  .readdirSync(UI)
  .filter(f => f.endsWith(".ts") && !f.endsWith(".test.ts"))
  .sort();
const faults = [];
for (const f of files) {
  const L = strip(fs.readFileSync(path.join(UI, f), "utf8"));
  if (f !== "data.ts")
    L.forEach((l, i) => {
      if (TEST.some(r => r.test(l)))
        faults.push(`${f}:${i + 1} (a) tests the closed state by itself: ${l.trim().slice(0, 140)}`);
    });
  if (ALLOW[f]) continue;
  const reads = L.map((l, i) => (READ.test(l) ? i + 1 : 0)).filter(Boolean);
  if (reads.length && !L.some(l => RULE.test(l)))
    faults.push(
      `${f}:${reads[0]} (b) reads the needs list (${reads.length} lines: ${reads.join(", ")}) and never asks X.needOpen, X.openNeeds or X.needClosed`
    );
}
faults.forEach(x => console.log("FAULT " + x));
console.log(
  `read ${files.length} files of ${path.relative(process.cwd(), UI) || UI}; allowed by name: ${Object.keys(ALLOW).join(", ")}`
);
console.log(faults.length ? `RESULT ${faults.length} faults` : "RESULT no fault");
process.exit(faults.length ? 1 : 0);
