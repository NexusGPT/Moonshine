// node journeys/v3/drive-need-real-people.mjs
// A real need that holds people: its page draws, its People tab lists them, and no page error is thrown.
// so the need page threw "dayOf is not defined" for every real need with people. The sample data never reached that line.
// The store is answered inside the page from an invented store (fixtures/need-real-people-store.json: three invented needs,
// each with people); no server document is read or written; no outside address is reached.
// APP_BASE sets the page address (a real-mode front). Prints one line per step (OK / BAD) and exits 1 when one is BAD.
import "./lib/env.mjs";
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.APP_BASE || "http://localhost:5180/app/ui/index.html";
const pw = await import("playwright"); const { chromium } = pw.default || pw;
const docs = JSON.parse(fs.readFileSync(path.join(here, "fixtures/need-real-people-store.json"), "utf8"));
let bad = 0, n = 0; const say = (ok, name, got) => { n++; if (!ok) bad++; console.log(`${ok ? "OK " : "BAD"} NRP ${name}${ok ? "" : " -> " + JSON.stringify(got).slice(0, 400)}`); };
const b = await chromium.launch({ headless: true });
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }), pg = await ctx.newPage();
  const errs = []; pg.on("pageerror", e => errs.push(String(e.message).slice(0, 200)));
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await pg.route(u => new URL(u).pathname.startsWith("/api/"), async r => { const q = r.request(), p = new URL(q.url()).pathname, m = q.method(), J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
    if (p === "/api/v3/boot") return J(404, {}); if (p === "/api/v3/state" && m === "GET") return J(200, { docs, at: {}, me: { userId: "u-test", email: "test.inv@example.test" } });
    if (p.startsWith("/api/v3/state/") && m === "GET") { const k = decodeURIComponent(p.split("/").pop()); return k in docs ? J(200, { value: docs[k], at: "t0" }) : J(404, {}); }
    if (p.startsWith("/api/v3/state/") && m === "PUT") return J(200, { ok: true, at: "t1" });
    if (p.startsWith("/api/v3/crm")) return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
    if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [] }); return J(503, {}); });
  await pg.goto(`${BASE}?view=o01-need&real=1&nopdl=1&store=needrealpeople1`, { waitUntil: "load" }); await pg.waitForTimeout(2500);
  const needs = await pg.evaluate(() => (window.O01X && window.O01X.needs || []).map(x => ({ t: x.need, people: (x.people || []).length })));
  say(needs.length >= 3 && needs.every(x => x.people > 0), `${w}x${h} the invented store holds three real needs, each with people`, needs);
  for (const x of needs) {
    await pg.evaluate(t => { const X = window.O01X, i = X.needs.findIndex(q => q.need === t); X.ui.open = i; X.open = X.needs[i]; X.critReload(); window.APP.go("o01-needs"); window.APP.go("o01-need"); }, x.t).catch(e => errs.push("opening the need: " + String(e.message).split("\n")[0].slice(0, 160))); await pg.waitForTimeout(1200);
    await pg.click('#view [data-s-tab="people"]', { timeout: 4000 }).catch(() => {}); await pg.waitForTimeout(1200);
    const r = await pg.evaluate(() => ({ cur: document.body.dataset.cur, lines: document.querySelectorAll("#view .o01tr:not(.th)").length, head: ((document.querySelector("#view") || {}).innerText || "").replace(/\s+/g, " ").slice(0, 160) }));
    say(r.cur === "o01-need" && r.lines >= x.people, `${w}x${h} the page of a real need with ${x.people} people draws its People tab with a line for each`, r);
  }
  say(errs.length === 0, `${w}x${h} no page error on the pages of the three real needs`, errs);
  await ctx.close();
}
await b.close();
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`); process.exit(bad ? 1 : 0);
