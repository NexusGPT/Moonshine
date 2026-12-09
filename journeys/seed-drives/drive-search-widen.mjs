// node drive-search-widen.mjs   Widen a search and Find similar (board 18a). Invented people only. No real call: the people-search route is
// answered by this test inside the page, every request that leaves localhost is aborted and counted, every address carries nopdl=1 or nostore=1.
// The page is told that the route is faked (window.__appPdlFake); without it a widen click asks nothing.
// W1 the Widen row · W2 one click, one request · W3 one list, no doubles, found-by labels · W4 totals, "+N new", "0 new" · W5 Find similar
// W6 kept with the search (reload) · W7 scores as the first search, sample mark, nothing invented. W8 is the three older journeys, run apart.
import "./lib/env.mjs";
import path from "node:path";
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const SHOTS = process.env.WD_SHOTS || "";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => { console.log("HARD TIMEOUT"); process.exit(3); }, 240000);
let bad = 0; const res = {}; const say = (id, ok, l, x) => { if (!ok) bad++; res[id] = res[id] === false ? false : !!ok; console.log((ok ? "OK  " : "BAD ") + id + " " + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 400))); };

/* invented people, in the shape the server's mapPerson gives */
const P = (id, name, title, company, school, city, extra = {}) => ({ id, name, title, company, companyWebsite: company.toLowerCase().replace(/\W+/g, "") + ".test", location: city + ", Belgium",
  linkedin: "linkedin.com/in/" + id, years: 6, industry: "food and beverages", seniority: "senior", skills: ["Negotiation", "Supplier audits", "Category planning"], languages: ["French", "Dutch"],
  experience: [{ title, company, from: "2019", to: "", summary: "Invented role." }], education: [{ school, degree: "Master", field: "Economics", from: "2010", to: "2014" }],
  place: { locality: city, region: "Flanders", country: "Belgium" }, ...extra });
const FIRST = [P("inv-a1", "Invented Buyer One", "Category buyer", "Veldmark Foods", "Hogeschool Lindewaal", "Ghent"), P("inv-a2", "Invented Buyer Two", "Purchaser", "Noorderhaven Retail", "Ardenvale University", "Aalst"),
  P("inv-a3", "Invented Buyer Three", "Buyer", "Brasvelde Drinks", "Hogeschool Lindewaal", "Lokeren"), P("inv-a4", "Invented Buyer Four", "Purchaser", "Kortevaal Logistics", "Ardenvale University", "Ghent"),
  P("inv-a5", "Invented Buyer Five", "Procurement officer", "Veldmark Foods", "Ardenvale University", "Ghent")];
/* a widen answer: one double by service id (inv-a1), one double by LinkedIn link (inv-a2 under another id), three new */
const WIDEN = { people: [P("inv-a1", "Invented Buyer One", "Category buyer", "Veldmark Foods", "Hogeschool Lindewaal", "Ghent"), P("inv-zz", "Invented Buyer Two", "Purchaser", "Noorderhaven Retail", "Ardenvale University", "Aalst", { linkedin: "https://www.linkedin.com/in/inv-a2/" }),
  P("inv-b1", "Invented Widen One", "Buyer", "Veldmark Foods", "Ardenvale University", "Ghent"), P("inv-b2", "Invented Widen Two", "Buyer", "Veldmark Foods", "Ardenvale University", "Deinze"), P("inv-b3", "Invented Widen Three", "Purchaser", "Veldmark Foods", "Ardenvale University", "Eeklo")], total: 40, notSearched: [] };
const NONEW = { people: [P("inv-a3", "Invented Buyer Three", "Buyer", "Brasvelde Drinks", "Hogeschool Lindewaal", "Lokeren")], total: 1, notSearched: [] };
const SIM = { people: [P("inv-c1", "Invented Similar One", "Purchaser", "Zandhove Dairy", "Ardenvale University", "Ghent"), P("inv-c2", "Invented Similar Two", "Purchaser", "Zandhove Dairy", "Ardenvale University", "Ghent")], total: 2, notSearched: [] };

async function open(query, opts = {}) {
  const vp = opts.vp || { width: 1440, height: 900 };
  const pg = await b.newPage({ viewport: vp }); pg.setDefaultTimeout(6000);
  const out = { outside: [], errs: [], asks: [], pg };
  if (!opts.noFake) await pg.addInitScript(() => { window.__appPdlFake = true; });
  pg.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) out.outside.push(r.url()); });
  pg.on("pageerror", e => out.errs.push(String(e.message).slice(0, 160)));
  await pg.route(u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname), r => r.abort());
  await pg.route(u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname), r => r.abort()); /* search-all: every other people-search address refused */
  await pg.route(u => /^\/api\/app\/v3\/people-search(\/run)?$/.test(new URL(u).pathname), async r => { const isRun = /\/run$/.test(new URL(r.request().url()).pathname);
    let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    out.asks.push(body); const w = body.widen || {};
    const ans = w.kind === "similar" ? SIM : w.kind === "place" ? NONEW : WIDEN;
    await new Promise(z => setTimeout(z, opts.delay || 900));
    const one = { source: "people-data-labs", live: true, cap: null, exactOnly: false, ...ans, widenSupported: true, widen: { kind: w.kind, value: w.value } };
    /* search-all: a widen is a run of every match; the run route answers in the run's shape, one page, done */
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(isRun ? { runId: "run-fake-wd01", status: "done", progress: { taken: ans.people.length, total: ans.total, done: true, pages: 1 }, people: ans.people, from: 0 } : one) });
  });
  if (opts.db) {
    const db = opts.db; let ver = 0;
    await pg.route(u => new URL(u).pathname === "/api/v3/boot", r => r.fulfill({ status: 404, body: "" })); 
    await pg.route(u => { const p = new URL(u).pathname; return p === "/api/v3/state" || p.startsWith("/api/v3/state/"); }, async r => {
      const p = new URL(r.request().url()).pathname, m = r.request().method();
      if (m === "GET" && p === "/api/v3/state") { const skip = (new URL(r.request().url()).searchParams.get("skip") || "").split(",").filter(Boolean); const keys = Object.keys(db).filter(k => !skip.some(x => k.startsWith(x)));
        return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ docs: Object.fromEntries(keys.map(k => [k, db[k]])), at: Object.fromEntries(keys.map(k => [k, "t0"])), me: { userId: "u-test", email: "member@example.test" } }) }); }
      const key = decodeURIComponent(p.slice("/api/v3/state/".length));
      if (m === "GET") return db[key] ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ key, value: db[key], at: "t0" }) }) : r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
      if (m === "PUT") { const bd = JSON.parse(r.request().postData() || "{}"); db[key] = bd.value; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, key, at: "t" + (++ver) }) }); }
      return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    });
  }
  await pg.route(u => new URL(u).pathname.startsWith("/api/v3/ai/"), r => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"unavailable","message":"test"}}' }));
  await pg.goto(query.startsWith("?") ? BASE + query : BASE + "?view=o01-searches&chrome=0&" + query, { waitUntil: "load" }); await pg.waitForTimeout(1000);
  return out;
}
const first = async pg => { await pg.click("[data-c-run]"); await pg.waitForTimeout(500); const ok = await pg.evaluate(f => window.O01PDL.apply({ source: "people-data-labs", live: true, total: 12, cap: 5, widenSupported: true, people: f }), FIRST); await pg.waitForTimeout(800); return ok; };
const state = pg => pg.evaluate(() => {
  const row = document.querySelector("[data-wd-row]"), vis = e => e && !e.hidden && e.offsetParent !== null && e.getBoundingClientRect().width > 0;
  const chips = row ? [...row.querySelectorAll(".o01wd-cs [data-wd-w]")] : [];
  const rows = [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")];
  return { row: !!row, before: row && row.previousElementSibling ? row.previousElementSibling.className : "", after: row && row.nextElementSibling ? row.nextElementSibling.className : "",
    acts: chips.map(c => [c.dataset.kind, c.dataset.wdW, vis(c), c.className.replace(/\s+/g, " ").trim(), c.innerText.trim()]), more: row && row.querySelector("[data-wd-more]") ? row.querySelector("[data-wd-more]").innerText.replace(/\s+/g, " ").replace(/\+ /, "+").trim() : null,
    hint: row && row.querySelector(".o01wd-hint") ? row.querySelector(".o01wd-hint").innerText : "", dd: !!document.querySelector("[data-wd-dd]"),
    names: rows.map(r => (r.querySelector(".who .t b") || {}).innerText || ""), labels: rows.map(r => { const f = r.querySelector("[data-wd-fb]"); return f ? [f.innerText.trim(), f.getAttribute("data-tip") || ""] : null; }),
    sims: rows.filter(r => r.querySelector("[data-wd-sim]")).length, sk: document.querySelectorAll(".o01tb.ppl .o01sr-sk").length,
    tot: ((document.querySelector("[data-wd-tot]") || {}).innerText || "").replace(/\s+/g, " ").trim(), totFull: (document.querySelector("[data-wd-tot]") || { getAttribute: () => "" }).getAttribute("data-tip") || "", smp: !!(document.querySelector("[data-wd-tot]") && document.querySelector("[data-wd-tot]").parentElement.querySelector(".o01sr-smp")),
    run: chips.filter(c => c.classList.contains("run")).map(c => [c.dataset.wdW, !!c.querySelector(".o01sr-spin")]) };
});
const shot = async (pg, name) => { if (!SHOTS) return; await pg.mouse.move(640, 700); await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(SHOTS, name) }); };
/* the invented people fail a must-have of this need, so they sit in the folded group: open it, as a recruiter would, to see them */
const unfold = async pg => { if (await pg.locator("[data-out-group]:not(.on)").count()) { await pg.click("[data-out-group]"); await pg.waitForTimeout(300); } };
const clean = (id, o) => say(id, o.outside.length === 0 && o.errs.length === 0, "no request leaves localhost, no page error", { outside: o.outside.slice(0, 2), errs: o.errs.slice(0, 2) });

for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
  const tag = vp.width + "x" + vp.height;
  const o = await open("nostore=1&state=confirm", { vp }); const pg = o.pg;
  try {
  say("W1", await first(pg) === true, `${tag} the first search of 5 invented people is applied`);
  await unfold(pg);
  let s = await state(pg);
  await shot(pg, `built-first-${tag}.png`);
  const kinds = [...new Set(s.acts.map(a => a[0]))], vals = k => s.acts.filter(a => a[0] === k).map(a => a[1]);
  say("W1", s.row && /o01sr-crl|o01sr-cb/.test(s.before) && /o01sr-split|o01sr-res/.test(s.after), `${tag} a Widen row sits between the criteria bar and the people list`, { before: s.before, after: s.after });
  say("W1", ["company", "school", "industry", "place", "title"].every(k => kinds.includes(k)), `${tag} it offers company, school, industry, place and job title actions`, kinds);
  say("W1", JSON.stringify(vals("company").sort()) === JSON.stringify(["Brasvelde Drinks", "Kortevaal Logistics", "Noorderhaven Retail", "Veldmark Foods"]) && JSON.stringify(vals("school").sort()) === JSON.stringify(["Ardenvale University", "Hogeschool Lindewaal"]), `${tag} companies and schools come from the people of the first search, once each`, { company: vals("company"), school: vals("school") });
  const nv = s.acts.filter(a => a[2]).length, hidden = s.acts.length - nv;
  say("W1", nv >= 2 && nv <= 6 && s.more === `+${hidden} more`, `${tag} two to six whole chips show (the row spans the full width since drawing 28), the rest behind "+N more"`, { visible: nv, more: s.more, all: s.acts.length });
  say("W1", vp.width < 1380 || s.hint === "One click, one search of every match", `${tag} the hint says "One click, one search of every match"`, s.hint);
  say("W2", !s.dd && o.asks.length === 0, `${tag} nothing runs and nothing opens without a click`, { asks: o.asks.length, dd: s.dd });
  await pg.click("[data-wd-more]"); await pg.waitForTimeout(300);
  const dd = await pg.evaluate(() => { const d = document.querySelector("[data-wd-dd]"); return d ? { heads: [...d.querySelectorAll("[data-wd-kh]")].map(x => x.innerText.trim()), items: d.querySelectorAll("[data-wd-w]").length } : null; });
  say("W1", !!dd && dd.heads.length >= 3 && dd.items === hidden && o.asks.length === 0, `${tag} "+N more" opens a small list grouped by kind, and runs nothing`, dd);
  await shot(pg, `built-more-${tag}.png`);
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(250);
  say("W1", !(await pg.locator("[data-wd-dd]").count()), `${tag} Escape closes the list`);
  /* W2: one click, one request */
  const n0 = o.asks.length;
  await pg.click('.o01wd-cs [data-wd-w="Veldmark Foods"]'); await pg.waitForTimeout(350);
  s = await state(pg); await shot(pg, `built-running-${tag}.png`);
  say("W2", JSON.stringify(s.run) === JSON.stringify([["Veldmark Foods", true]]) && s.sk === 5, `${tag} while it runs: a spinner on that chip and 5 grey rows`, { run: s.run, sk: s.sk });
  say("W2", /2 searches, 1 running/.test(s.totFull) && /2 searches, 1 running/.test(s.tot), `${tag} while it runs the totals say one search is running`, s.tot);
  await pg.waitForTimeout(1400);
  const a = o.asks[n0] || {};
  say("W2", o.asks.length === n0 + 1, `${tag} one click sent exactly one request`, { asks: o.asks.length - n0 });
  say("W2", a.widen && a.widen.kind === "company" && a.widen.value === "Veldmark Foods" && !a.widen.profile && !("size" in a) && !!a.criteria && JSON.stringify((a.exclude || []).slice().sort()) === JSON.stringify(FIRST.map(x => x.id).sort()), `${tag} the request carries the search body, widen { kind, value }, the ids already in the list, no size of 5 (a run of every match)`, { widen: a.widen, size: a.size, exclude: a.exclude, crit: !!a.criteria });
  /* W3 */
  s = await state(pg); await shot(pg, `built-merged1-${tag}.png`);
  say("W3", s.names.length === 8 && new Set(s.names).size === 8, `${tag} the answer joins the one list without doubles (5 + 3 new)`, s.names);
  const lb = n => s.labels[s.names.indexOf(n)];
  say("W3", lb("Invented Widen One") && lb("Invented Widen One")[0] === "Veldmark Foods" && lb("Invented Buyer Five")[0] === "First search", `${tag} each person shows the search that found them`, { w1: lb("Invented Widen One"), a5: lb("Invented Buyer Five") });
  say("W3", lb("Invented Buyer One") && /^First search\s*\+1$/.test(lb("Invented Buyer One")[0]) && /first search/i.test(lb("Invented Buyer One")[1]) && /Veldmark Foods/.test(lb("Invented Buyer One")[1]) && lb("Invented Buyer Two") && /\+1$/.test(lb("Invented Buyer Two")[0]), `${tag} a person found twice (same id, or same LinkedIn link) shows "+1" and both searches in the tooltip`, { one: lb("Invented Buyer One"), two: lb("Invented Buyer Two") });
  /* W4 */
  const done = s.acts.find(x => x[1] === "Veldmark Foods");
  say("W4", /^2 searches · 10 people fetched · 2 found twice, shown once$/.test(s.totFull.trim()), `${tag} the People header shows the totals (the full sentence, also its tooltip)`, { shown: s.tot, full: s.totFull });
  say("W4", !!done && / done/.test(" " + done[3]) && /\+3 new|\+3/.test(done[4]) && o.asks.length === n0 + 1, `${tag} the done action stays as a chip with "+3"`, done);
  /* nonew: a place search, from the "+N more" list, that finds one person already in the list */
  const n1 = o.asks.length;
  await pg.click("[data-wd-more]"); await pg.waitForTimeout(300);
  await pg.click('[data-wd-dd] [data-wd-w][data-kind="place"]'); await pg.waitForTimeout(1500);
  s = await state(pg); await shot(pg, `built-nonew-${tag}.png`);
  const z = s.acts.find(x => x[0] === "place" && /zero/.test(x[3]));
  say("W4", !!z && /0 new/.test(z[4]) && o.asks.length === n1 + 1, `${tag} an action that found nobody new says "0 new" in place`, { z, asks: o.asks.length - n1 });
  say("W4", /found twice, shown once/.test(s.totFull) && !(await pg.locator(".o01ov,[role=dialog]").count()), `${tag} no box pops up for it`, s.tot);
  /* W5 */
  say("W5", s.sims === s.names.length && s.names.length > 0, `${tag} every person row has the Find similar icon`, { sims: s.sims, rows: s.names.length });
  if (await pg.locator("[data-out-group]:not(.on)").count()) { await pg.click("[data-out-group]"); await pg.waitForTimeout(300); }
  await pg.locator('.o01tb.ppl [data-sr-person]:has-text("Invented Buyer Four") >> .who .t').first().click(); await pg.waitForTimeout(450);
  const box = await pg.evaluate(() => { const x = document.querySelector("aside.o01sr-pp [data-wd-simb]"); return x ? { vals: [...x.querySelectorAll(".o01wd-sv .chip")].map(c => c.innerText.trim()), btn: !!x.querySelector("[data-wd-simgo]"), border: getComputedStyle(x).borderLeftWidth + "/" + getComputedStyle(x).borderTopWidth } : null; });
  await shot(pg, `built-panel-${tag}.png`);
  say("W5", !!box && box.btn && JSON.stringify(box.vals) === JSON.stringify(["Purchaser", "Senior level", "Food and beverages", "Ghent", "Negotiation", "Supplier audits"]) && box.border === "1px/1px", `${tag} the side panel shows the Find similar box with job title, level, industry, place and 2 skills`, box);
  const n2 = o.asks.length;
  await pg.click("aside.o01sr-pp [data-wd-simgo]"); await pg.waitForTimeout(1500);
  const sa = o.asks[n2] || {};
  say("W5", o.asks.length === n2 + 1 && sa.widen && sa.widen.kind === "similar" && sa.widen.profile && sa.widen.profile.title === "Purchaser" && sa.widen.profile.level === "senior" && sa.widen.profile.country === "Belgium" && sa.widen.profile.region === "Flanders" && Array.isArray(sa.widen.profile.skills) && sa.widen.profile.skills.length <= 5 && sa.widen.profile.skills.length > 0, `${tag} Find similar runs one request of kind "similar" with the profile`, { asks: o.asks.length - n2, widen: sa.widen });
  s = await state(pg);
  const c1 = s.labels[s.names.indexOf("Invented Similar One")];
  say("W5", !!c1 && c1[0] === "Similar to Invented F.", `${tag} people found by it show "Similar to <name>"`, c1);
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
  const n3 = o.asks.length;
  await pg.locator('.o01tb.ppl [data-sr-person]:has-text("Invented Buyer Five") [data-wd-sim]').first().click(); await pg.waitForTimeout(1500);
  say("W5", o.asks.length === n3 + 1 && (o.asks[n3].widen || {}).kind === "similar" && !(await pg.locator("aside.o01sr-pp").count()), `${tag} the icon on a row runs one similar request and opens nothing`, { asks: o.asks.length - n3 });
  s = await state(pg); await shot(pg, `built-merged-${tag}.png`);
  /* W7 */
  const sc = await pg.evaluate(() => { const X = window.O01X, ps = window.O01PDL.people(), seen = new Set(), out = [];
    document.querySelectorAll(".o01tb.ppl [data-sr-person]").forEach(r => { const i = +r.dataset.srPerson, p = i < 0 ? ps[-1 - i] : null; if (!p || seen.has(p.id)) return; seen.add(p.id);
      const c = JSON.parse(JSON.stringify(p)); try { X.model.decide(c); } catch (e) {} out.push([p.name, p.computed, p.score, c.score]); }); return out; });
  say("W7", sc.length === s.names.length && sc.every(x => x[2] === x[3] && x[1] === sc[0][1]), `${tag} every person in the list, first search or widen, has the score the decision model gives`, sc.slice(0, 12));
  say("W7", s.smp, `${tag} the sample mode keeps the "sample" mark beside the totals`, s.smp);
  const known = new Set([...FIRST, ...WIDEN.people, ...NONEW.people, ...SIM.people].flatMap(x => [x.company, x.title, x.industry, x.education[0].school, x.place.locality, x.name]).map(v => String(v).toLowerCase()));
  const crit = await pg.evaluate(() => { const b = window.O01PDL.selBody(); return Object.values((b && b.criteria && b.criteria.fields) || {}).flatMap(f => f.inc || []).map(x => String(x).trim().toLowerCase()); }); 
  const all = await pg.evaluate(() => [...document.querySelectorAll("[data-wd-w]")].map(x => x.dataset.wdW));
  const inv = all.filter(v => !known.has(String(v).toLowerCase()) && !crit.includes(String(v).toLowerCase()) && !/^Similar to /.test(v));
  say("W7", inv.length === 0, `${tag} every widen value comes from the people or the criteria, nothing invented`, inv);
  const txt = await pg.evaluate(() => [...document.querySelectorAll("[data-wd-row],[data-wd-tot],[data-wd-fb]")].map(e => e.innerText + " " + (e.getAttribute("data-tip") || "")).join(" "));
  const edge = await pg.evaluate(() => [...document.querySelectorAll("[data-wd-row], [data-wd-row] *, [data-wd-simb], [data-wd-fb], [data-wd-sim]")].filter(e => { const c = getComputedStyle(e), l = parseFloat(c.borderLeftWidth), r = parseFloat(c.borderRightWidth); return l > 0 && (l > r || c.borderLeftColor !== c.borderRightColor); }).length);
  say("W1", !/ [–—-] |—|–/.test(txt) && edge === 0, `${tag} no dash as punctuation, no box with a coloured or thicker left edge`, { edge });
  const scroll = await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1);
  say("W1", scroll, `${tag} no page scroll`);
  /* W9: the totals line is never cut, with people out of the list and without */
  const cut = () => pg.evaluate(() => { const t = document.querySelector("[data-wd-tot]"), m = t && t.closest(".mh"); if (!t) return { none: true };
    const mt = t.closest(".o01sr-meta") || t, r = t.getBoundingClientRect(), box = mt.getBoundingClientRect(), kids = [...t.querySelectorAll("*")].filter(e => e.offsetParent !== null);
    return { sw: Math.max(t.scrollWidth - t.clientWidth, mt.scrollWidth - mt.clientWidth) + t.clientWidth, cw: t.clientWidth, inside: r.right <= box.right + 0.5 && kids.every(e => e.getBoundingClientRect().right <= r.right + 0.5), out: (() => { const o = document.querySelector('.o01sr-res [data-sr-seg="out"] small'); return !!o && +o.textContent.replace(/\D/g, "") > 0; })(), /* 8 Dec: the head's tab "Out N" (was a text beside the totals) */ text: t.innerText.replace(/\s+/g, " ").trim(), tip: t.getAttribute("data-tip") }; });
  const c1w = await cut();
  say("W9", !c1w.none && c1w.out && c1w.sw <= c1w.cw && c1w.inside && /searches/.test(c1w.text) && /found twice, shown once/.test(c1w.tip || ""), `${tag} with people out of the list, the totals read whole (the full sentence in the tooltip)`, c1w);
  await pg.evaluate(() => { window.__wdCrit = window.O01X.critOK; window.O01X.critOK = () => null; window.APP.redraw(); }); await pg.waitForTimeout(500);
  const c2w = await cut(); await shot(pg, `built-merged-noout-${tag}.png`);
  say("W9", !c2w.none && !c2w.out && c2w.sw <= c2w.cw && c2w.inside, `${tag} without anyone out of the list, the totals read whole`, c2w);
  await pg.evaluate(() => { window.O01X.critOK = window.__wdCrit; window.APP.redraw(); }); await pg.waitForTimeout(400);
  clean("W1", o);
  } catch (e) { say("W1", false, `${tag} the drive stopped: ${String(e.message).split("\n")[0]}`); }
  await pg.close();
}

{ const o = await open("nostore=1&state=confirm"); const pg = o.pg;
  try { await pg.click("[data-c-run]"); await pg.waitForTimeout(500);
    await pg.evaluate(f => window.O01PDL.apply({ source: "people-data-labs", live: true, total: 12, cap: 5, people: f }), FIRST); await pg.waitForTimeout(800); await unfold(pg);
    const n = await pg.evaluate(() => ({ row: document.querySelectorAll("[data-wd-row]").length, acts: document.querySelectorAll("[data-wd-w],[data-wd-more]").length, sim: document.querySelectorAll("[data-wd-sim]").length, tot: document.querySelectorAll("[data-wd-tot]").length, rows: document.querySelectorAll(".o01tb.ppl [data-sr-person]").length }));
    say("W10", n.rows === 5 && n.row === 0 && n.acts === 0 && n.sim === 0 && n.tot === 0, "an answer without widenSupported shows no Widen row and no Find similar icon", n);
    await pg.locator(".o01tb.ppl [data-sr-person] .who .t").first().click(); await pg.waitForTimeout(400);
    const bx = await pg.evaluate(() => ({ panel: !!document.querySelector("aside.o01sr-pp"), box: document.querySelectorAll("[data-wd-simb],[data-wd-simgo]").length }));
    say("W10", bx.panel && bx.box === 0, "its side panel has no Find similar box", bx);
    const ctl = await pg.evaluate(() => [...document.querySelectorAll("button,a,[role=button],[data-wd-w],[data-wd-sim],[data-wd-simgo],[data-wd-more]")].filter(e => [...e.attributes].some(a => /^data-wd/.test(a.name))).length);
    say("W10", ctl === 0 && o.asks.length === 0, "no control on the page could send a widen request, and none was sent", { controls: ctl, asks: o.asks.length });
    await shot(pg, "built-noguard-1440x900.png");
  } catch (e) { say("W10", false, "the drive stopped: " + String(e.message).split("\n")[0]); }
  clean("W10", o); await pg.close(); }

/* W2 without the fake flag: a nopdl page asks nothing on a click */
{ const o = await open("nostore=1&state=confirm", { noFake: true }); await first(o.pg);
  await o.pg.click(".o01wd-cs [data-wd-w]").catch(e => say("W2", false, "no widen action to click: " + String(e.message).split("\n")[0])); await o.pg.waitForTimeout(1200);
  say("W2", o.asks.length === 0, "a page opened with nopdl or nostore and no fake route makes no request on a click", { asks: o.asks.length }); clean("W2", o); await o.pg.close(); }

/* W6: kept with the search, through the store (answered by this test) */
try { const DB = {};
  const o = await open("nopdl=1&state=confirm", { db: DB }); await first(o.pg);
  await o.pg.click('.o01wd-cs [data-wd-w="Veldmark Foods"]'); await o.pg.waitForTimeout(1600);
  const s1 = await state(o.pg); await o.pg.evaluate(() => window.AppStore.flush()); await o.pg.waitForTimeout(700);
  const again = new URL(o.pg.url()).search; clean("W6", o); await o.pg.close();
  const own = Object.keys(DB).filter(k => k.startsWith("x.people-raw.")).map(k => DB[k] && DB[k].d).find(d => d && d.wd);
  say("W6", !!own && Array.isArray(own.wd.runs) && own.wd.runs.length === 1 && own.wd.runs[0].kind === "company" && own.wd.runs[0].value === "Veldmark Foods" && own.wd.runs[0].found === 5 && own.wd.runs[0].fresh === 3 && !!own.wd.runs[0].at && own.people.length === 8, "the run (kind, value, found, new, time) and its people are in the search's own document", own && { runs: own.wd.runs, people: own.people.length });
  const o2 = await open(again, { db: DB }); await o2.pg.waitForTimeout(500);
  const s2 = await state(o2.pg);
  say("W6", JSON.stringify(s2.names) === JSON.stringify(s1.names) && JSON.stringify(s2.labels) === JSON.stringify(s1.labels) && s2.tot === s1.tot && s1.names.length === 8, "a reload shows the same list, labels and totals", { before: [s1.names.length, s1.tot], after: [s2.names.length, s2.tot] });
  const dn = s2.acts.find(x => x[1] === "Veldmark Foods");
  say("W6", !!dn && /done/.test(dn[3]), "after the reload the done action is still a chip with its count", dn);
  clean("W6", o2); await o2.pg.close(); } catch (e) { say("W6", false, "the drive stopped: " + String(e.message).split("\n")[0]); }

await b.close(); clearTimeout(kill);
for (const id of ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W9", "W10"]) console.log(`${id} ${res[id] ? "OK" : "FAIL"}`);
console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all steps OK"); process.exit(bad ? 1 : 0);
