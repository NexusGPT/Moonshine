// resume or pasting linkedin profile) and configuring the "depth" of search (explaining it with a "i" that show as small graphic explaining depth) and the max
// number of profile to get"; 7 Dec 17:37: "we should be able to sepcify the number of profiles to search here (as many as the user wants)".
// One step per setting: three kinds of seed, N of 5, kept on the need, the six parts and their editor, depth and its pyramid, profiles at most, the cost line
// from the server's estimate, the foot sentence, Use this search keeping every setting on the need's search (reload, second opening), the closes.
// Two modes: sample (SAMPLE_BASE) and real (REAL_BASE, the store answered in the page from the invented fixture empty3-store-ideal.json). Every /api route is
// answered inside the page; the estimate route answers a number made from the request (never a real cost); the sentence service answers fixed invented
// fields for the invented resume. The resume is a text file made by this test. A request to another host is aborted and counted. Every address carries nopdl=1.
// SIZES=1440x900,1280x800  MODES=sample,real  SHOTS=<folder> (captures).
import "./lib/env.mjs";
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const pw = await import("playwright"); const { chromium } = pw.default || pw;
const SAMPLE = process.env.SAMPLE_BASE || "http://localhost:5305/app/ui/index.html", REALB = process.env.REAL_BASE || "http://localhost:5306/app/ui/index.html";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const MODES = (process.env.MODES || "sample,real").split(",");
const SHOTS = process.env.SHOTS || ""; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 600000);
const b = await chromium.launch({ headless: true });
let bad = 0, n = 0; const errs = [], outside = [];
const say = (ok, l, x) => { n++; if (!ok) bad++; console.log((ok ? "OK  " : "BAD ") + String(n).padStart(3) + " " + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))); };
const clone = v => JSON.parse(JSON.stringify(v));
const IDEAL = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "empty3-store-ideal.json"), "utf8")), ME = { userId: "u-test", email: "invented.reader@example.test" };
const RESUME = "INVENTED RESUME of an invented contract manager. Lives in Ghent. Speaks Dutch. FIDIC claims. Invented text made by the test.";
const LI = "https://www.linkedin.com/in/invented-seed-handle";
async function open(mode, size, keep) {
  const [w, h] = size, ctx = keep ? keep.ctx : await b.newContext({ viewport: { width: w, height: h } }), pg = keep ? keep.pg : await ctx.newPage(); pg.setDefaultTimeout(6000);
  const S = keep ? keep.S : { est: [], ac: 0, DOCS: clone(IDEAL), SDOCS: {} };
  if (!keep) S.DOCS["x.needs"].d[1].people = ["bo:bo-inv-1", "bo:bo-inv-2", "bo:bo-inv-3"]; /* real mode: the open need holds its invented people by identity (a place is read as nothing there) */
  if (!keep) {
    pg.on("pageerror", e => errs.push(mode + " " + String(e.message).slice(0, 200)));
    pg.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
    await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
    await pg.route(u => new URL(u).pathname.startsWith("/api/"), async r => {
      const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method(), J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) }).catch(() => {});
      let body = null; try { body = JSON.parse(q.postData() || "null"); } catch (e) { body = null; }
      if (p === "/api/v3/similar/estimate") { S.est.push(body); const mx = body && body.max, d = body && body.depth, sd = body && Array.isArray(body.seeds) ? body.seeds.length : 0;
        if (!(mx >= 1 && mx <= 500)) return J(400, { error: { code: "invalid", message: "max must be a whole number from 1 to 500", field: "max" } });
        return J(200, { likely: 7 * d + mx + sd, ceiling: 2 * mx + 10, available: false, reason: "Live paid calls are switched off on this server (test)", limits: { depthMin: 1, depthMax: 10, seedsMax: 5, peoplePerCall: 20, maxProfiles: 500 } }); }
      if (p === "/api/v3/autocomplete") { const t = String(body && body.text || ""); if (!/INVENTED RESUME/.test(t)) return J(200, { fields: [] }); S.ac++;
        return J(200, { fields: [{ field: "location", type: "Location", text: "Ghent" }, { field: "languages", type: "Languages", text: "Dutch" }, { field: "skills", type: "Skills", text: "FIDIC" }, { field: "skills", type: "Skills", text: "claims" }] }); }
      if (p.startsWith("/api/v3/state/") && m === "PUT") { const k = decodeURIComponent(p.slice("/api/v3/state/".length)); if (body && body.value) (mode === "sample" ? S.SDOCS : S.DOCS)[k] = body.value; return J(200, { ok: true, at: "t1" }); }
      if (mode === "sample" && p === "/api/v3/state" && m === "GET") return J(200, { docs: S.SDOCS, at: {}, me: ME }); /* the documents this page saved (none at start: the sample's seed data) */
      if (mode === "sample") return J(503, { error: { code: "unavailable", message: "sample test: no server" } });
      if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/state" && m === "GET") return J(200, { docs: S.DOCS, at: {}, me: ME });
      if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/crm" || p.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
      if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
    });
  }
  return { pg, ctx, S, base: mode === "sample" ? SAMPLE : REALB, q: "&nopdl=1" };
}
const W = "#view .o01sheet.w-similar";
const st = pg => pg.evaluate(W0 => { const q = s => document.querySelector(s), t = s => { const e = q(s); return e ? e.innerText.replace(/\s+/g, " ").trim() : null; }, all = s => [...document.querySelectorAll(s)];
  return { sheet: !!q(W0), cur: document.body.dataset.cur, seeds: all(W0 + " [data-sp-seed]").map(e => e.dataset.spSeed), cnt: t(W0 + " [data-sp-cnt]"), kept: all(W0 + " [data-sp-kept]").length,
    parts: all(W0 + " [data-sp-part]").map(e => ({ k: e.dataset.spPart, t: e.innerText.replace(/\s+/g, " ").trim(), off: e.classList.contains("o01sp-off"), on: e.getAttribute("aria-expanded") === "true" })),
    ed: all(W0 + " [data-sp-ed] [data-sp-v]").map(e => e.dataset.spV), edOff: t(W0 + " [data-sp-ed] [data-sp-offpart]"),
    depth: (q(W0 + " [data-sp-depth]") || {}).value, dmin: (q(W0 + " [data-sp-depth]") || { min: null }).min, dmax: (q(W0 + " [data-sp-depth]") || { max: null }).max, dnum: t(W0 + " [data-sp-dnum]"), dsent: t(W0 + " [data-sp-dsent]"),
    pyr: all(W0 + " [data-sp-pyr] circle.lv").length, pyrOn: all(W0 + " [data-sp-pyr] circle.lv.on").length, pyrLv: new Set(all(W0 + " [data-sp-pyr] circle.lv").map(c => c.dataset.k)).size,
    max: (q(W0 + " [data-sp-max]") || {}).value, maxOver: t(W0 + " [data-sp-maxover]"), cost: t(W0 + " [data-sp-cost]"), foot: t(W0 + " [data-sp-foot]"), use: t(W0 + " footer [data-s-run]"),
    read: !!q("#view [data-s-read]"), pq: (q(W0 + " [data-s-pq]") || {}).value, runmax: window.O01RUNMAX }; }, W);
const until = async (pg, f, ms = 3000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await st(pg); if (f(v)) return v; await pg.waitForTimeout(60); } return v; };
const shot = async (pg, name) => { if (!SHOTS) return; await pg.waitForTimeout(450); await pg.screenshot({ path: path.join(SHOTS, name + ".png") }); };
const step = async (name, f) => { try { await f(); } catch (e) { say(false, name, String(e).slice(0, 260)); } };
const toNeed = async P => { await P.pg.goto(`${P.base}?view=o01-need&tab=searches${P.q}`, { waitUntil: "load" }); await P.pg.waitForSelector('[data-tp="searches"] [data-s-way="similar"]'); await P.pg.waitForTimeout(300); };
const openWin = async P => { await P.pg.click('[data-tp="searches"] [data-s-way="similar"]'); await P.pg.waitForSelector(W); await P.pg.waitForTimeout(250); };
const PARTS = ["Location", "Languages", "Keywords", "Job titles", "Industries", "Years"];

for (const mode of MODES) for (const size of SIZES) {
  const tag = `${mode} ${size.join("x")}:`; const P = await open(mode, size); const pg = P.pg;
  await step(`${tag} S7 the window opens over the need`, async () => { await toNeed(P); await openWin(P); const s = await st(pg); say(s.sheet && s.cur === "o01-need", `${tag} S7 Find similar opens over the need (no page change)`, s); });
  /* start from no seed: every seed removed by its cross */
  await step(`${tag} S1 cross`, async () => { let s = await st(pg); const n0 = s.seeds.length; for (let i = 0; i < 6 && (await pg.$(W + " [data-sp-unseed]")); i++) { await pg.click(W + " [data-sp-unseed]"); await pg.waitForTimeout(120); }
    s = await st(pg); say(n0 >= 0 && s.seeds.length === 0 && /^0 of 5$/.test(s.cnt || ""), `${tag} S1 each seed's cross removes it; the list says "0 of 5"`, { n0, s: { seeds: s.seeds, cnt: s.cnt } }); });
  await step(`${tag} S1 address`, async () => { await pg.fill(W + " [data-s-pq]", LI); await pg.press(W + " [data-s-pq]", "Enter"); const s = await until(pg, v => v.seeds.includes("li"));
    const row = await pg.evaluate(W0 => { const e = document.querySelector(W0 + ' [data-sp-seed="li"]'); return e ? e.innerText.replace(/\s+/g, " ") : ""; }, W);
    say(s.seeds.join() === "li" && /invented-seed-handle/.test(row) && !!(await pg.$(W + ' [data-sp-seed="li"] [data-sp-unseed]')) && s.cnt === "1 of 5", `${tag} S1 a pasted LinkedIn profile address is a seed, shown with its line and its cross; "1 of 5"`, { s: { seeds: s.seeds, cnt: s.cnt }, row }); });
  await step(`${tag} S1 find in our people`, async () => { await pg.click(W + " [data-sp-find]"); await pg.waitForSelector(W + " [data-sp-flist]"); const k = (await pg.$$(W + " [data-sp-fadd]")).length;
    if (k) { await pg.click(W + " [data-sp-fadd]"); } const s = await until(pg, v => v.seeds.includes("p"));
    say(k > 0 && s.seeds.filter(x => x === "p").length === 1 && s.cnt === "2 of 5", `${tag} S1 "Find in our people" lists the people of Moonshine; a plus makes one a seed; "2 of 5"`, { k, seeds: s.seeds, cnt: s.cnt }); });
  await step(`${tag} S1 resume`, async () => { await pg.setInputFiles(W + " [data-sp-file]", { name: "invented-resume.txt", mimeType: "text/plain", buffer: Buffer.from(RESUME) }); const s = await until(pg, v => v.seeds.includes("cv"));
    const row = await pg.evaluate(W0 => { const e = document.querySelector(W0 + ' [data-sp-seed="cv"]'); return e ? e.innerText.replace(/\s+/g, " ") : ""; }, W);
    say(s.seeds.includes("cv") && /invented-resume\.txt/.test(row) && s.cnt === "3 of 5" && P.S.ac >= 1, `${tag} S1 "Upload a resume" takes an invented text file as a seed, read by the sentence service; "3 of 5"`, { seeds: s.seeds, cnt: s.cnt, row, ac: P.S.ac }); });
  await step(`${tag} S1 kept on this need`, async () => { const s0 = await st(pg); const k = s0.kept; if (k) await pg.click(W + " [data-sp-kept]"); const s = await until(pg, v => v.seeds.length === s0.seeds.length + 1, 1500);
    say(k > 0 && s.seeds.length === s0.seeds.length + 1 && s.cnt === `${s.seeds.length} of 5`, `${tag} S1 "Kept on this need" offers the need's people with a plus; a plus adds one`, { k, before: s0.seeds, after: s.seeds, cnt: s.cnt }); });
  await step(`${tag} S1 five at most`, async () => { for (let i = 0; i < 4 && (await st(pg)).seeds.length < 5; i++) { await pg.fill(W + " [data-s-pq]", LI + "-" + i); await pg.press(W + " [data-s-pq]", "Enter"); await pg.waitForTimeout(150); } const s = await st(pg);
    const dis = await pg.evaluate(W0 => ["[data-s-pq]", "[data-sp-find]", "[data-s-cv]"].map(x => { const e = document.querySelector(W0 + " " + x); return !!e && e.disabled; }), W);
    say(s.seeds.length === 5 && s.cnt === "5 of 5" && dis.every(Boolean), `${tag} S1 at most five profiles to copy: at five the field, "Find in our people" and "Upload a resume" are off`, { seeds: s.seeds, cnt: s.cnt, dis });
    for (let i = 0; i < 5 && (await st(pg)).seeds.filter(x => x === "li").length > 1; i++) { const els = await pg.$$(W + ' [data-sp-seed="li"] [data-sp-unseed]'); await els[els.length - 1].click(); await pg.waitForTimeout(150); } });
  await step(`${tag} S2 six parts`, async () => { const s = await st(pg); const names = s.parts.map(p => PARTS.find(x => p.t.startsWith(x)) || p.t);
    const kw = s.parts.find(p => p.k === "key"), loc = s.parts.find(p => p.k === "loc");
    say(JSON.stringify(names) === JSON.stringify(PARTS) && kw && /Keywords\s*\d+/.test(kw.t) && loc && /Ghent|Belgium|\d/.test(loc.t), `${tag} S2 "What Moonshine takes from them" shows the six parts in the drawn order, each with its count or value (from the seeds)`, s.parts); });
  await step(`${tag} S2 editor`, async () => { await pg.click(W + ' [data-sp-part="key"]'); await pg.waitForSelector(W + " [data-sp-ed]"); let s = await st(pg); const v0 = s.ed.slice(), on = (s.parts.find(p => p.k === "key") || {}).on;
    const hasFidic = v0.includes("FIDIC"); if (v0.length) { await pg.click(W + ` [data-sp-ed] [data-sp-v="${v0[0]}"] [data-sp-vrm]`); await pg.waitForTimeout(150); } s = await st(pg); const v1 = s.ed.slice();
    await pg.click(W + " [data-sp-ed] [data-sp-vadd]"); await pg.fill(W + " [data-sp-ed] [data-sp-vin]", "Invented keyword"); await pg.press(W + " [data-sp-ed] [data-sp-vin]", "Enter"); await pg.waitForTimeout(150); s = await st(pg); const v2 = s.ed.slice(), chip = (s.parts.find(p => p.k === "key") || {}).t;
    say(on && hasFidic && v1.length === v0.length - 1 && v2.includes("Invented keyword") && v2.length === v1.length + 1 && new RegExp("Keywords\\s*" + v2.length).test(chip || "") && s.edOff === "Do not use keywords",
      `${tag} S2 a click on Keywords opens its values under the chips: one removed, one added, the count follows; "Do not use keywords" is there`, { on, v0, v1, v2, chip, edOff: s.edOff });
    await pg.click(W + " [data-sp-ed] [data-sp-offpart]"); await pg.waitForTimeout(150); s = await st(pg); const k = s.parts.find(p => p.k === "key");
    say(k && k.off && /not used/i.test(k.t), `${tag} S2 "Do not use keywords" switches the part off`, k);
    await pg.click(W + " [data-sp-ed] [data-sp-offpart]"); await pg.waitForTimeout(120); });
  await step(`${tag} S2 nothing invented`, async () => { const s = await st(pg); const ind = s.parts.find(p => p.k === "ind"); say(!!ind && (/not (read|in)/i.test(ind.t) || /\d/.test(ind.t)), `${tag} S2 a part the seeds do not give says so (or shows what the seeds give)`, ind); });
  await step(`${tag} S3 depth`, async () => { const s0 = await st(pg); await pg.fill(W + " [data-sp-depth]", "6"); await pg.waitForTimeout(150); const s = await st(pg);
    say(s0.dmin === "1" && s0.dmax === "10" && s.depth === "6" && /^6 of 10$/.test(s.dnum || "") && /people like those, 6 times/.test(s.dsent || ""), `${tag} S3 depth is a slider from 1 to 10 with its number and its sentence`, { dmin: s0.dmin, dmax: s0.dmax, depth: s.depth, dnum: s.dnum, dsent: s.dsent });
    await pg.click(W + " [data-sp-i]"); await pg.waitForSelector(W + " [data-sp-pyr]"); const p = await st(pg);
    say(p.pyrLv === 10 && p.pyr === 120 && p.pyrOn === 48, `${tag} S3 the "i" opens the small pyramid of ten levels, six of them lit`, { lv: p.pyrLv, dots: p.pyr, on: p.pyrOn }); await shot(pg, `${mode}-${size.join("x")}-pyramid`);
    await pg.click(W + " [data-sp-i]"); await pg.waitForTimeout(150); });
  await step(`${tag} S4 profiles at most`, async () => { await pg.fill(W + " [data-sp-max]", "250"); await pg.press(W + " [data-sp-max]", "Enter"); await pg.waitForTimeout(150); let s = await st(pg); const a = s.max;
    await pg.click(W + " [data-sp-plus]"); await pg.waitForTimeout(120); s = await st(pg); const b2 = s.max; await pg.click(W + " [data-sp-minus]"); await pg.click(W + " [data-sp-minus]"); await pg.waitForTimeout(120); s = await st(pg); const c = s.max;
    await pg.fill(W + " [data-sp-max]", "20,000"); await pg.press(W + " [data-sp-max]", "Enter"); await pg.waitForTimeout(150); s = await st(pg); const d = s.max, over = s.maxOver;
    await pg.fill(W + " [data-sp-max]", "abc"); await pg.press(W + " [data-sp-max]", "Enter"); await pg.waitForTimeout(150); s = await st(pg); const e = s.max;
    say(a === "250" && b2 === "260" && c === "240" && d === "10,000" && /10,000/.test(over || "") && e === "10,000" && s.runmax === 10000, `${tag} S4 profiles at most: typed, plus and minus, the limit of a search run (window.O01RUNMAX), a text keeps the last good number`, { a, b2, c, d, over, e });
    await pg.fill(W + " [data-sp-max]", "150"); await pg.press(W + " [data-sp-max]", "Enter"); await pg.waitForTimeout(150); });
  await step(`${tag} S5 cost`, async () => { const s = await until(pg, v => /credits/.test(v.cost || "") && /\b1[0-9]{2}\b/.test(v.cost || ""), 3000); const last = P.S.est[P.S.est.length - 1] || {};
    const want = 7 * 6 + 150 + ((last.seeds || []).length), wantC = 2 * 150 + 10;
    say(last.depth === 6 && last.max === 150 && (last.seeds || []).length >= 1 && new RegExp("\\b" + want + "\\b").test(s.cost || "") && new RegExp("\\b" + wantC + "\\b").test(s.cost || "") && !/412 credits/.test(s.cost || ""), `${tag} S5 the cost line says the server's estimate for these seeds, this depth and this maximum (never the drawing's sentence)`, { cost: s.cost, last, want, wantC });
    await pg.fill(W + " [data-sp-max]", "600"); await pg.press(W + " [data-sp-max]", "Enter"); const o = await until(pg, v => /500/.test(v.cost || ""), 3000);
    say(/500/.test(o.cost || ""), `${tag} S5 over the server's 500, the cost line says the server takes at most 500 profiles`, o.cost);
    await pg.fill(W + " [data-sp-max]", "150"); await pg.press(W + " [data-sp-max]", "Enter"); await pg.waitForTimeout(200); });
  await step(`${tag} S6 foot`, async () => { const s = await st(pg); const k = s.seeds.length;
    say(s.foot === `Up to 150 people, 6 deep, from ${k} profiles` && /Use this search/.test(s.use || ""), `${tag} S6 the foot says the search in one sentence, with Cancel and "Use this search"`, { foot: s.foot, use: s.use }); await shot(pg, `${mode}-${size.join("x")}-window`); });
  await step(`${tag} S7 Escape keeps`, async () => { const s0 = await st(pg); await pg.fill(W + " [data-s-pq]", "typed"); await pg.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
    const gone = !(await st(pg)).sheet; await openWin(P); const s = await st(pg);
    say(gone && s.seeds.join() === s0.seeds.join() && s.depth === "6" && s.max === "150" && s.pq === "typed", `${tag} S7 Escape closes; a second opening shows the seeds, the depth, the maximum and the typed text again`, { gone, before: s0.seeds, after: s.seeds, depth: s.depth, max: s.max, pq: s.pq });
    await pg.fill(W + " [data-s-pq]", ""); });
  await step(`${tag} S6 use this search`, async () => { const s0 = await st(pg); const kb = await pg.evaluate(W0 => (document.querySelector(W0 + " footer [data-s-run] .kbds") || {}).textContent || "", W);
    await pg.focus(W + " [data-sp-depth]"); await pg.keyboard.press("Control+Enter"); await pg.waitForTimeout(500); const viaKeys = !(await st(pg)).sheet;
    const r = await pg.evaluate(() => { const R = window.O01SEARCHFOR && window.O01SEARCHFOR.simOf ? window.O01SEARCHFOR.simOf() : null; return R; });
    say(viaKeys && /↵/.test(kb) && !!r && r.depth === 6 && r.max === 150 && Array.isArray(r.seeds) && r.seeds.length === s0.seeds.length && r.parts && r.parts.key && r.parts.key.inc.includes("Invented keyword"), `${tag} S6 "Use this search" (here by its keys, mod Enter) keeps the seeds, the parts, the depth and the maximum on the need's search`, { viaKeys, kb, r: r && { depth: r.depth, max: r.max, seeds: (r.seeds || []).length, key: r.parts && r.parts.key } });
    const go = await pg.$("#view [data-s-read] [data-s-go]"); let it = null; if (go) { await go.click(); await pg.waitForTimeout(700); it = await pg.evaluate(() => { const X = window.O01X, s = X.searches[X.searches.length - 1]; return s && { way: s.way, max: s.max, sim: s.sim || null }; }); }
    say(!!it && it.way === "similar" && it.max === 150 && it.sim && it.sim.depth === 6 && it.sim.seeds.length === s0.seeds.length, `${tag} S6 Run the search stores the search with its depth, seeds and maximum`, it); });
  await step(`${tag} S6 reload`, async () => { await pg.evaluate(() => window.AppStore.flush()); await toNeed(P); await openWin(P); const s = await st(pg);
    say(s.depth === "6" && s.max === "150" && s.seeds.length >= 3 && s.parts.length === 6, `${tag} S6 after a reload the window shows the depth, the maximum and the seeds again`, { depth: s.depth, max: s.max, seeds: s.seeds }); });
  await step(`${tag} S7 over New search`, async () => { await pg.goto(`${P.base}?view=o01-search&state=similar${P.q}`, { waitUntil: "load" }); await pg.waitForSelector(W); const s = await st(pg); await pg.click(W + " footer [data-s-close]"); await pg.waitForTimeout(300); const a = await st(pg);
    say(s.sheet && s.cur === "o01-search" && s.parts.length === 6 && !!s.dnum && !a.sheet && a.cur === "o01-search", `${tag} S7 the window opens over New search with the same settings, Cancel closes it to New search`, { s: { sheet: s.sheet, cur: s.cur, parts: s.parts.length, dnum: s.dnum }, after: { sheet: a.sheet, cur: a.cur } }); });
  await P.ctx.close();
}
say(errs.length === 0, "no page error", errs.slice(0, 3)); say(outside.length === 0, "no request left localhost", outside.slice(0, 3));
clearTimeout(kill); await b.close();
console.log(`RESULT ${bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK"}, ${errs.length} page errors`); process.exit(bad ? 1 : 0);
