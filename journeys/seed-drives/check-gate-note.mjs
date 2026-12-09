// A paid-search person who misses a must-have shows "fails a must-have" on the full profile; one who passes does not. Invented people, nostore=1.
import "./lib/env.mjs";
import path from "node:path";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const mk = (i, edu, roles) => ({ id: "fake" + i, name: "Invented Person " + i, title: "Contract manager", company: "Invented Works", location: "Ghent, Belgium", linkedin: "", years: roles.length ? 12 : 1, industry: "Rail", skills: ["FIDIC"], languages: ["Dutch", "French"], summary: "Invented about text", experience: roles, education: edu });
const FAKE = [mk(0, [{ school: "Invented University", degrees: ["masters"], majors: ["civil engineering"] }], [{ title: "Contract manager", company: "Invented Works", from: "2012", to: null, summary: "Contract and claim work on a metro line." }]), mk(1, [], [{ title: "Site assistant", company: "Invented Works", from: "2025", to: null, summary: "Site support." }])];
let bad = 0; const say = (ok, l, x) => { if (!ok) bad++; console.log(ok ? "OK " : "BAD", l, x === undefined ? "" : JSON.stringify(x)); };
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); pg.setDefaultTimeout(5000);
const errs = []; pg.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
await pg.goto(process.env.MOONSHINE_BASE + "/app/ui/index.html?view=o01-searches&nostore=1&state=confirm", { waitUntil: "load" }); await pg.waitForTimeout(900);
await pg.click("[data-c-run]"); await pg.waitForTimeout(500);
await pg.evaluate(f => window.O01PDL.apply({ source: "people-data-labs", live: true, total: 2, cap: 5, people: f }), FAKE); await pg.waitForTimeout(500);
if (await pg.locator("[data-out-group]:not(.on)").count()) { await pg.click("[data-out-group]"); await pg.waitForTimeout(400); }
const res = [];
for (let i = 0; i < 2; i++) { await pg.click(`.o01tb.ppl [data-sr-person] >> nth=${i} >> .who .t`); await pg.waitForTimeout(400); await pg.click("aside.o01sr-pp [data-sr-full]"); await pg.waitForTimeout(400);
  res.push(await pg.evaluate(() => { const b = document.querySelector("[data-sr-fullbox]"); return { name: (b.querySelector("h1,h2,.nm,b") || {}).textContent, gate: b.querySelectorAll("[data-sr-gate]").length, no: [...b.querySelectorAll("[data-crit-row]")].filter(e => /Must-have/.test(e.innerText) && /out of the list/i.test(e.innerText)).length }; }));
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); }
const withNote = res.filter(r => r.gate === 1), without = res.filter(r => r.gate === 0);
say(withNote.length === 1 && without.length === 1, "one of the two invented people shows the note, the other does not", res.map(r => ({ gate: r.gate, no: r.no })));
say(withNote.every(r => r.no >= 1) && without.every(r => r.no === 0), "the note shows exactly when a must-have reads No");
say(errs.length === 0, "no page error", errs.slice(0, 2));
await b.close(); console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all checks pass"); process.exit(bad ? 1 : 0);
