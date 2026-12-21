// Checks the word rule R2 of the decision model (public/app/ui/decide.js) on a criterion part STAMPED { match: "r2" }.
// a plural "s" only on a word of 3 characters or fewer; a word ending "*" matches where a word starts; nothing is guessed from length.
// A part without the stamp keeps today's rule (journeys/v3/check-decide-short.mjs). No browser, no network. Invented texts only.
// node journeys/v3/check-decide-r2.mjs [engine.js]   -> last line "RESULT: all N stamped-rule checks pass", exit 0; exit 1 when one fails.
// The optional argument runs the checks on another copy of decide.js (red first: the copy of commit d6e3f44 must fail).
import "./lib/env.mjs";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
await import(
  pathToFileURL(process.argv[2] ? path.resolve(process.argv[2]) : path.join(here, "../../public/app/ui/decide.js")).href
);
const D = globalThis.AppDecide;
const R2 = "r2";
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
  ["Boekhouder", "boekhoud*", true],
  ["Planificateur", "planificat*", true],
  ["Javascript developer", "java*", true],
  ["M.B.A. graduate", "m.b.a", true],
  ["RA officer, Sample Pharma", "ra officer", true],
  ["Radio officer", "ra officer", false],
  ["SAP FICO consultant", "sap fico", true],
  ["HR business partner", "hr", true],
  ["Office manager Leeds", "=leed", false],
  ["LEED-certified project lead", "=leed", true],
  ["Skills: LEED AP BD+C", "=leed", true],
  ["Delft site engineer", "=delf", false],
  ["DELF certified", "=delf", true],
  ["PRs and events", "=pr", false],
  ["Javascript developer", "=java", false],
  ["Javascript developer", "java", false],
  ["Siemens service engineer", "siem", false],
  ["SIEM engineer", "siem", true],
  ["Capacity planner", "capa", false],
  ["CAPA coordinator", "capa", true],
  ["Perth site coordinator", "pert", false],
  ["PERT planner", "pert", true],
  ["Pegasus ground agent", "pega", false],
  ["LEED-certified project lead", "leed", true],
  ["UI/UX designer", "ui", true],
  ["Uitvoerder", "ui", false],
  ["Tile layer", "tile lay*", true],
  ["Tile layer", "tile lay", false],
  ["Boekhouder", "boekhoud", false],
  ["Delft site engineer", "delf*", true],
  ["Delft site engineer", "delf", false],
  ["Hotel revenue manager", "revenue manag*", true],
  ["Senior engineers", "engineer*", true],
  ["Found words drop the mark", "*", false],
  ["SIEMs administrator", "siem", false],
  ["Office manager Leeds", "leed", false],
  ["Senior engineers", "engineer", false]
];
let bad = 0,
  n = 0;
const say = (ok, label) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + label);
};
let todayFails = 0;
for (const [text, word, want] of CASES) {
  const got = D.has(text, word, R2);
  if (D.has(text, word) !== want) todayFails++;
  say(got === want, `${JSON.stringify(word)} in ${JSON.stringify(text)} -> ${got} (expected ${want})`);
}
// The same check through a whole criterion: the stamp sits on the part, so it travels with the part wherever the part is copied.
const tiler = {
  name: "Sample tiler",
  positions: [{ title: "Tile layer", company: "Example Build", from: 2016, to: 2024, description: "" }]
};
const part = (words, stamp) => ({
  kind: "calc",
  measure: "flag",
  secs: ["exp"],
  groups: [{ words }],
  min: 1,
  ...(stamp ? { match: R2 } : {})
});
const must = pt => ({ type: "must", parts: [pt] });
const stamped = D.crit(must(part(["tile lay*"], true)), tiler, {});
say(
  stamped.pass === true,
  `a stamped criterion with "tile lay*" passes "Tile layer" -> ${stamped.pass} (expected true)`
);
const plain = D.crit(must(part(["tile lay*"], false)), tiler, {});
say(
  plain.pass === false,
  `the same criterion without the stamp keeps today's rule ("*" is text) and fails "Tile layer" -> ${plain.pass} (expected false)`
);
const keeper = {
  name: "Sample keeper",
  positions: [{ title: "Boekhouder", company: "Example Office", from: 2016, to: 2024, description: "" }]
};
const old = D.crit(must(part(["boekhoud"], false)), keeper, {});
say(
  old.pass === true,
  `without the stamp "boekhoud" keeps today's word start and passes "Boekhouder" -> ${old.pass} (expected true)`
);
const oldR2 = D.crit(must(part(["boekhoud"], true)), keeper, {});
say(
  oldR2.pass === false,
  `with the stamp "boekhoud" is a whole word and fails "Boekhouder" -> ${oldR2.pass} (expected false)`
);
const strict = D.crit(must(part(["tile lay"], true)), tiler, {});
say(
  strict.pass === false,
  `with the stamp "tile lay" is a whole phrase and fails "Tile layer" -> ${strict.pass} (expected false)`
);
const other = D.crit(must({ ...part(["tile lay*"], false), match: "r9" }), tiler, {});
say(other.pass === false, `an unknown stamp value keeps today's rule -> ${other.pass} (expected false)`);
// G5: the words are shown as written, the "*" included (found list and the plain sentence); no added text.
say(
  stamped.parts[0].why === "found: tile lay*",
  `the found words show the stem as written -> ${JSON.stringify(stamped.parts[0].why)} (expected "found: tile lay*")`
);
const sent = D.sentence(part(["tile lay*", "tegelzetter"], true));
say(
  sent === "Checks in Experience: tile lay* or tegelzetter",
  `the sentence shows the stem as written -> ${JSON.stringify(sent)}`
);
const eq = D.sentence(part(["=leed"], true));
say(eq === "Checks in Experience: leed (whole word)", `a saved "=" word reads as today -> ${JSON.stringify(eq)}`);
// G3: the planner's 61 checks see the change. Measured on today's rule (d6e3f44): 17 fail, the 14 of the planner's red run on its R1 checks
// plus the three plural checks whose R2 answer is false ("siem" in "SIEMs", "leed" in "Leeds", "engineer" in "engineers").
say(todayFails === 17, `on today's rule ${todayFails} of ${CASES.length} word checks fail (expected 17)`);
console.log(bad ? `RESULT: ${bad} of ${n} stamped-rule checks fail` : `RESULT: all ${n} stamped-rule checks pass`);
process.exit(bad ? 1 : 0);
