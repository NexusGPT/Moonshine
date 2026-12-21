// Nothing of the list may show through the full profile. Sample person and an invented paid-search person, nostore=1 (no call). Prints class names only.
import "./lib/env.mjs";
import path from "node:path";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const APP = process.env.MOONSHINE_BASE + "/app/ui/index.html?view=o01-searches&nostore=1";
const FAKE = ["Ada Fictive", "Bram Placeholder"].map((n, i) => ({
  id: "fake" + i,
  name: n,
  title: "Contract manager",
  company: "Invented Works " + (i + 1),
  location: "Ghent, Belgium",
  linkedin: "",
  years: 9 + i,
  industry: "Rail",
  skills: ["FIDIC"],
  languages: ["Dutch"],
  summary: "Invented about text",
  experience: [
    { title: "Contract manager", company: "Invented Works", from: "2019-03", to: null, summary: "Invented role text" },
    { title: "Claims engineer", company: "Invented Rail Co", from: "2014", to: "2019", summary: "" }
  ],
  education: []
}));
let bad = 0;
const probe = () =>
  pg.evaluate(() => {
    const box = document.querySelector("[data-sr-fullbox]");
    if (!box) return { box: false };
    const out = {};
    let n = 0,
      through = 0;
    for (let x = 20; x < innerWidth; x += 40)
      for (let y = 20; y < innerHeight; y += 30) {
        n++;
        const e = document.elementFromPoint(x, y);
        if (e && !box.contains(e)) {
          through++;
          const k = (e.closest("[class]") || e).className.toString().split(" ").slice(0, 2).join(".");
          out[k] = (out[k] || 0) + 1;
        }
      }
    const chain = [];
    for (let a = box.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (
        cs.transform !== "none" ||
        cs.filter !== "none" ||
        cs.contain !== "none" ||
        cs.willChange !== "auto" ||
        cs.zIndex !== "auto" ||
        cs.position === "fixed" ||
        cs.isolation === "isolate"
      )
        chain.push(
          (a.className.toString().split(" ")[0] || a.tagName) +
            ":" +
            [
              cs.position,
              "z" + cs.zIndex,
              cs.transform !== "none" ? "transform" : "",
              cs.contain !== "none" ? "contain" : "",
              cs.willChange !== "auto" ? "will-change" : ""
            ]
              .filter(Boolean)
              .join(",")
        );
    }
    return { box: true, points: n, through, who: out, chain };
  });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
pg.setDefaultTimeout(5000);
for (const who of ["sample", "paid"]) {
  if (who === "sample") {
    await pg.goto(APP + "&state=person", { waitUntil: "load" });
    await pg.waitForTimeout(900);
  } else {
    await pg.goto(APP + "&state=confirm", { waitUntil: "load" });
    await pg.waitForTimeout(900);
    await pg.click("[data-c-run]");
    await pg.waitForTimeout(500);
    await pg.evaluate(
      f => window.moonshine.O01PDL.apply({ source: "people-data-labs", live: true, total: 12, cap: 5, people: f }),
      FAKE
    );
    await pg.waitForTimeout(500);
    await pg.click(".o01tb.ppl [data-sr-person] >> nth=0 >> .who .t");
    await pg.waitForTimeout(400);
  }
  await pg.click("aside.o01sr-pp [data-sr-full]");
  await pg.waitForTimeout(700);
  const r = await probe();
  const ok = r.box && r.through === 0;
  if (!ok) bad++;
  console.log(ok ? "OK " : "BAD", who + ": nothing of the list shows through the full profile", JSON.stringify(r));
  if (process.argv[2]) await pg.screenshot({ path: path.join(process.argv[2], "through-" + who + ".png") });
}
await b.close();
console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all checks pass");
process.exit(bad ? 1 : 0);
