// Checks how the decision model (public/app/ui/decide.js) matches SHORT words. No browser, no network. Invented texts only.
// ("pr" matches "PR", never "project"); a longer word keeps matching where a word starts ("boekhoud" finds "boekhouder").
// node journeys/v3/check-decide-short.mjs   -> last line "RESULT: all N short-word checks pass", exit 0; exit 1 when one fails
import "./lib/env.mjs";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
await import(pathToFileURL(path.join(here, "../../public/app/ui/decide.js")).href);
const D = globalThis.AppDecide;
const CASES = [
  ["Project manager", "pr", false],
  ["Product owner", "pr", false],
  ["PR consultant", "pr", true],
  ["Head of PR, Sample Agency", "pr", true],
  ["PRs and events", "pr", true],
  ["Rail engineer", "ra", false],
  ["Radio technician", "ra", false],
  ["RA manager", "ra", true],
  ["Qatar operations", "qa", false],
  ["QA lead", "qa", true],
  ["Italian restaurant", "it", false],
  ["IT support", "it", true],
  ["Sapling nursery", "sap", false],
  ["SAP consultant", "sap", true],
  ["SAP's own tools", "sap", true],
  ["Architect", "ar", false],
  ["AR specialist", "ar", true],
  ["APIs and KPIs", "api", true],
  ["KPIs for the board", "kpi", true],
  ["Apiary keeper", "api", false],
  ["C++ developer", "c++", true],
  ["C# and web services", "c#", true],
  ["q.a. engineer", "q.a", true],
  ["R&D lab", "r&d", true],
  ["Boekhouder", "boekhoud", true],
  ["Planificateur", "planificat", true],
  ["Javascript developer", "java", true],
  ["M.B.A. graduate", "m.b.a", true],
  ["RA officer, Sample Pharma", "ra officer", true],
  ["Radio officer", "ra officer", false],
  ["SAP FICO consultant", "sap fico", true],
  ["HR business partner", "hr", true],
  // A word written with "=" in front matches the whole word, exactly, no plural, any length (edit 5 of the criteria writer):
  ["Office manager Leeds", "=leed", false],
  ["LEED-certified project lead", "=leed", true],
  ["Skills: LEED AP BD+C", "=leed", true],
  ["Delft site engineer", "=delf", false],
  ["DELF certified", "=delf", true],
  ["PRs and events", "=pr", false],
  ["Javascript developer", "=java", false],
  ["Javascript developer", "java", true]
];
let bad = 0;
for (const [text, word, want] of CASES) {
  const got = D.has(text, word);
  if (got !== want) bad++;
  console.log(
    (got === want ? "OK  " : "BAD ") +
      JSON.stringify(word) +
      " in " +
      JSON.stringify(text) +
      " -> " +
      got +
      " (expected " +
      want +
      ")"
  );
}
console.log(
  bad
    ? `RESULT: ${bad} of ${CASES.length} short-word checks fail`
    : `RESULT: all ${CASES.length} short-word checks pass`
);
process.exit(bad ? 1 : 0);
