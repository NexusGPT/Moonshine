// Part A, against a RUNNING server: NEW_BASE serves the new code, OLD_BASE serves the code of before (ca6f9135); both in front of the same server and
// the same test scope of the store (?store=<scope>: the shared documents are never read or written).
//   1. a page of the new code stores need A;  2. a page of the code of before changes A and saves: the server answers 426, the stored needs are
//   unchanged (read back through the route), its badge says "Not saved yet";  3. a page of the new code changes A the same way: stored.
// Part B, a stand-in route in the page answers 426 to a page of the NEW code (the generation rose): one PUT only (none again within 12 s), the badge
// says "This tab runs an older Moonshine. Reload to keep working." with a Reload button. Played in the page: every AI, people-search, PDL and Unipile
// route (503); a request to another host is aborted and counted. Invented needs only. Last line "<ok>/<n> OK, <bad> BAD".
import "./lib/env.mjs";
import path from "node:path";
const NEW = process.env.NEW_BASE || "http://localhost:5510/app/ui/index.html", OLD = process.env.OLD_BASE || "http://localhost:5509/app/ui/index.html";
const SCOPE = process.env.SCOPE || ("ot" + Date.now().toString(36)).slice(0, 20);
const pw = await import("playwright"); const { chromium } = pw.default || pw;
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 240000);
const b = await chromium.launch({ headless: true });
let bad = 0, n = 0; const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(3) + " " + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))); };
const bag = { errs: [], outside: [], played: [] }, ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
async function page(o = {}) { const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on("pageerror", e => bag.errs.push(String(e.message).slice(0, 200))); p.puts = [];
  await p.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => { bag.outside.push(new URL(r.request().url()).hostname); r.abort(); });
  await p.route(u => /^\/api\/app\/v3\/(ai\/|people-search|pdl|unipile)/.test(new URL(u).pathname), r => { bag.played.push(new URL(r.request().url()).pathname); r.fulfill({ status: 503, contentType: "application/json", body: "{}" }); });
  if (o.refuse) await p.route(u => new URL(u).pathname === "/api/v3/state/x.needs", r => r.request().method() === "PUT" ? r.fulfill({ status: 426, contentType: "application/json", body: JSON.stringify({ error: { code: "upgrade-required", message: "stand-in: the generation rose" } }) }) : r.continue());
  p.on("response", r => { const u = new URL(r.url()); if (u.pathname === "/api/v3/state/x.needs" && r.request().method() === "PUT") p.puts.push(r.status()); });
  return p; }
const go = async (p, base) => { await p.goto(base + `?view=o01-needs&nopdl=1&chrome=0&store=${SCOPE}`, { waitUntil: "load" }); await p.waitForTimeout(1500); };
const read = p => p.evaluate(async s => { const r = await fetch(`/api/v3/state/x.needs?scope=${s}`); return r.ok ? ((await r.json()).value || {}).d || [] : { status: r.status }; }, SCOPE);
const badge = p => p.evaluate(() => { const e = document.getElementById("app-store-badge"); return e ? { text: e.innerText.replace(/\s+/g, " ").trim(), button: !!e.querySelector("button") && e.querySelector("button").innerText.trim() } : null; });
const setState = (p, st) => p.evaluate(st => { const X = window.O01X, n = X.needs.find(x => x && x.need === "Invented Older Tab Need"); if (!n) return false; n.state = st; X.save("needs"); return true; }, st);
try {
  /* Part A */
  const N = await page(); await go(N, NEW);
  await N.evaluate(async () => { const X = window.O01X, n = window.O01NEEDTPL.blank(X); Object.assign(n, { need: "Invented Older Tab Need", client: "Invented Client OT", state: "running", i: X.needs.length }); X.needs.push(n); X.save("needs"); await window.AppStore.flush(); });
  const s0 = await read(N), a0 = Array.isArray(s0) ? s0.find(x => x && x.need === "Invented Older Tab Need") : null;
  say(!!a0 && a0.state === "running", `setup: a page of the new code stored need A in the test scope "${SCOPE}"`, s0);
  const O = await page(); await go(O, OLD);
  const okO = await setState(O, "paused"); await O.waitForTimeout(2500);
  const s1 = await read(N), a1 = Array.isArray(s1) ? s1.find(x => x && x.need === "Invented Older Tab Need") : null, bO = await badge(O);
  say(okO && O.puts.length >= 1 && O.puts.every(s => s === 426), "a page of the code of before saves A: the server answers 426", { okO, puts: O.puts });
  say(!!a1 && a1.state === "running" && JSON.stringify(a1) === JSON.stringify(a0), "the stored needs are unchanged (read back through the route)", { before: a0, after: a1 });
  say(!!bO && /Not saved yet/.test(bO.text), "the older page shows its badge \"Not saved yet\"", bO);
  const N2 = await page(); await go(N2, NEW); const okN = await setState(N2, "paused"); await N2.evaluate(() => window.AppStore.flush()); await N2.waitForTimeout(500);
  const s2 = await read(N2), a2 = Array.isArray(s2) ? s2.find(x => x && x.need === "Invented Older Tab Need") : null;
  say(okN && !!a2 && a2.state === "paused" && N2.puts.every(s => s === 200), "a page of the new code saves the same change: stored", { puts: N2.puts, a2 });
  /* Part B */
  const R = await page({ refuse: true }); await go(R, NEW); await setState(R, "running"); await R.waitForTimeout(1500); await setState(R, "closed"); /* typed after the refusal */
  await R.waitForTimeout(12000); const bR = await badge(R);
  say(R.puts.length === 1 && R.puts[0] === 426, "a page of the new code that meets a 426 (stand-in) sends one PUT, none again within 12 s, nothing typed after it", R.puts);
  say(!!bR && /This tab runs an older Moonshine\. Reload to keep working\./.test(bR.text) && bR.button === "Reload", "its badge says \"This tab runs an older Moonshine. Reload to keep working.\" with a Reload button", bR);
} catch (e) { say(false, "the run stopped", String(e).split("\n")[0].slice(0, 300)); }
say(bag.errs.length === 0, "no page error", bag.errs.slice(0, 3));
say(bag.outside.length === 0, "no request left the machine", bag.outside.slice(0, 3));
console.log("scope " + SCOPE);
clearTimeout(kill); await b.close();
console.log(`${n - bad}/${n} OK, ${bad} BAD`); process.exit(bad ? 1 : 0);
