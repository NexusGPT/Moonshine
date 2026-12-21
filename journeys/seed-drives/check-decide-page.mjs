// The decision model inside the product page, headless, saving off (so no paid search). Invented person only. Prints counts and values.
import "./lib/env.mjs";
import path from "node:path";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
let bad = 0;
const say = (ok, label, extra) => {
  if (!ok) bad++;
  console.log(ok ? "OK " : "BAD", label, extra === undefined ? "" : JSON.stringify(extra));
};
try {
  for (const view of ["o01-need", "o01-searches", "o01-profile", "o01-criteria", "o01-people"]) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = [];
    p.on("pageerror", e => errs.push(String(e.message).slice(0, 200)));
    await p.goto(`${process.env.MOONSHINE_BASE}/app/ui/index.html?view=${view}&nostore=1`, { waitUntil: "load" });
    await p.waitForTimeout(900);
    say(errs.length === 0, `${view}: loads with no page error`, errs.slice(0, 2));
    if (view === "o01-need") {
      const r = await p.evaluate(() => {
        const K = window.moonshine.APP,
          X = window.moonshine.O01X || window.moonshine.O01(K),
          M = X.model;
        const seed = K.P.map(q => q.score);
        const fake = {
          pdl: true,
          id: "pdl-x",
          name: "Invented Person",
          headline: "Contract Manager",
          location: "Brussels",
          summary: "Contract manager on metro works. Speaks French and Dutch.",
          skills: ["FIDIC", "Claims", "Negotiation"],
          languages: [{ name: "French" }, { name: "Dutch" }],
          education: [{ school: "Sample University", degrees: ["masters"], majors: ["civil engineering"] }],
          positions: [
            {
              title: "Contract Manager",
              company: "Sample Rail",
              from: 2019,
              to: null,
              description: "Contracts and claim settlement on a metro line, variation orders."
            },
            {
              title: "Contract Engineer",
              company: "Sample Works",
              from: 2014,
              to: 2019,
              description: "Contract administration on a railway tunnel."
            }
          ],
          evaluation: [],
          score: null
        };
        const lines = M.crit.map(c => {
          const x = M.read(fake, c);
          return { id: c.id, must: !!c.must, status: x.status, v: x.v, computed: !!x.computed, ev: x.ev.slice(0, 90) };
        });
        const bare = { ...fake, id: "pdl-y", languages: [], summary: "", evaluation: [], score: null };
        const nd = M.crit.map(c => {
          const x = M.read(bare, c);
          return { id: c.id, status: x.status, nodata: !!x.nodata, ev: x.ev.slice(0, 70) };
        });
        M.decide(fake);
        return {
          has: !!window.moonshine.AppDecide,
          seed,
          lines,
          nd,
          score: fake.score,
          gate: fake.gate,
          seedComputed: K.P.filter(q => M.crit.every(c => M.read(q, c).computed)).length,
          seedTotal: K.P.length
        };
      });
      console.log(JSON.stringify(r.lines));
      say(r.has, "the decision model is loaded in the page");
      say(
        r.lines.length === 5 && r.lines.every(l => l.computed),
        "a person of the paid search gets every criterion computed from the profile",
        r.lines.length
      );
      say(
        r.lines.filter(l => l.must).every(l => l.status === "met"),
        "both must-haves pass for a master with 12 years on contracts"
      );
      say(
        Number.isFinite(r.score) && r.score > 50 && r.gate === true,
        "the person gets a computed match score and passes the gate",
        { score: r.score, gate: r.gate }
      );
      console.log(JSON.stringify(r.nd.filter(l => l.nodata)));
      say(
        r.nd.filter(l => l.nodata).length === 1 &&
          r.nd.find(l => l.nodata).id === "c4" &&
          r.nd.find(l => l.nodata).status === "not_stated" &&
          /^Not stated/.test(r.nd.find(l => l.nodata).ev),
        "a profile with no languages and no About: the language criterion reads not stated, the others are unchanged",
        r.nd.filter(l => l.nodata).length
      );
      say(
        r.lines.every(l => !/^Not stated/.test(l.ev)),
        "a profile that gives languages is computed as before"
      );
      say(
        r.seedTotal > 0 && r.seedComputed === r.seedTotal,
        "every invented person is computed by the formula on every criterion (tester round 4: a formula edit must move the result)",
        [r.seedComputed, r.seedTotal]
      );
      console.log("seed scores", JSON.stringify(r.seed));
    }
    await p.close();
  }
} finally {
  await b.close();
}
console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all checks pass");
process.exit(bad ? 1 : 0);
