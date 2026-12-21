// Every people-search route is answered inside this page with renidly-shaped answers built from invented people (status source "renidly",
// count { total: null, unknown: true }, run pages with source "renidly", progress.total null while reading, filtered, notSearched, lite rows
// with a headline), plus one run with the old vendor's shape (A2: nothing changes there). Any other people-search address and every address
// that leaves localhost is refused, so no paid or outside call is made. Each part runs at 1440x900 and 1280x800. PART=box,confirm,credits,
// widen,conn,newneed limits the parts. SHOTS=<folder> writes the pictures. OLD is not used: run it on the base copy for the red record.
import path from "node:path";
import fs from "node:fs";
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("@playwright/test");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const SHOTS = process.env.SHOTS || "",
  PART = new Set((process.env.PART || "box,confirm,credits,widen,conn,newneed").split(","));
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 }
];
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600)));
};
const W = vp => vp.width + "x" + vp.height;
/* invented people in renidly's lite row shape (server/app/adapters/renidly/map.mjs: no title, company, experience, education or skills) */
const RN = i => ({
  id: "inv-rn-" + i,
  name: "Invented Driver " + i,
  firstName: "Invented",
  lastName: "Driver " + i,
  headline: "Forklift lead at an invented depot " + i,
  title: null,
  company: null,
  location: "Ghent, Belgium",
  linkedin: "linkedin.com/in/inv-rn-" + i,
  languages: ["Dutch"],
  summary: "Invented summary.",
  experience: [],
  education: [],
  skills: [],
  years: null,
  place: { name: "Ghent, Belgium", locality: "Ghent", country: "Belgium" },
  lite: true,
  source: "renidly",
  recordAt: null,
  openToWork: false,
  gender: null,
  birthYear: null
});
/* the old vendor's full row */
const OLDP = i => ({
  id: "inv-old-" + i,
  name: "Invented Old " + i,
  title: "Forklift driver",
  company: "Invented Logistics",
  location: "Ghent, Belgium",
  linkedin: "",
  years: 6,
  skills: ["Reach trucks"],
  languages: ["Dutch"],
  experience: [
    { title: "Forklift driver", company: "Invented Logistics", from: "2019", to: "", summary: "Invented role." }
  ],
  education: []
});
const NS = [
  {
    id: "years",
    label: "Years of experience",
    reason: "not sent: the calibration lost reference people with it; kept for the score"
  },
  {
    id: "zip",
    label: "Postcodes",
    values: ["9000"],
    reason: "renidly's search has no filter this value can fill with certainty"
  },
  {
    id: "csize",
    label: "Company sizes",
    values: ["11-50"],
    reason: "renidly's search has no filter this value can fill with certainty"
  },
  {
    id: "skills",
    label: "Skills",
    values: ["Reach trucks"],
    reason: "renidly's skills filter returned nobody in the calibration; a search row holds no skills"
  }
];
const V = (value, words) => ({ value, words, origin: "said", sure: true, intended_field: null });
const STATUS = {
  renidly: { source: "renidly", live: true, switchedOn: true, hasKey: true, cap: null, page: 50 },
  old: { source: "people-data-labs", live: true, switchedOn: true, hasKey: true, cap: null, page: 100 }
};

/* one page with every people-search route answered here. vendor "renidly" or "old"; credits: the second run page answers out of credits */
async function page(vp, { vendor = "renidly", credits = false, query = "", ask = true } = {}) {
  const pg = await b.newPage({ viewport: vp }),
    errs = [],
    seen = [],
    outside = [];
  pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 160)));
  pg.on("console", m => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160));
  });
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await pg.addInitScript(ask => {
    if (ask) {
      window.__appPdlAsk = true;
      window.__appPdlCountAsk = true;
      window.__appPdlStatusAsk = true;
    }
    window.__appPdlFake = true;
    window.__toasts = [];
    window.__rnAnim = {}; /* each renidly line's animation when it is first drawn */
    new MutationObserver(() =>
      document.querySelectorAll("[data-run-done],[data-rn-filtered],[data-rn-ns]").forEach(e => {
        const k = e.innerText.replace(/\s+/g, " ").trim();
        if (k && !(k in window.__rnAnim))
          window.__rnAnim[k] = {
            anim: getComputedStyle(e).animationName,
            cls: e.classList.contains("o01sr-rnin"),
            still: document.documentElement.classList.contains("still"),
            quiet: !!e.closest(".o01sr-q")
          };
      })
    ).observe(document, { subtree: true, childList: true });
    const hook = () => {
      const K = window.moonshine.APP;
      if (!K || K.__tw) return setTimeout(hook, 50);
      const t = K.toast;
      K.toast = function (m) {
        window.__toasts.push(String(m));
        return t.apply(this, arguments);
      };
      K.__tw = 1;
    };
    hook();
  }, ask);
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route(
    u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname),
    r => r.abort()
  ); /* never the live paid search */
  const total = vendor === "renidly" ? 120 : 240,
    all = Array.from({ length: total }, (_, i) => (vendor === "renidly" ? RN(i) : OLDP(i)));
  let taken = 0,
    n = 0;
  await pg.route(
    u =>
      /^\/api\/app\/v3\/people-search(\/(run|run\/stop|count|status|usage)|\/run\/[^/]+)?$/.test(new URL(u).pathname),
    async r => {
      const p = new URL(r.request().url()).pathname,
        m = r.request().method();
      seen.push(m + " " + p);
      const send = (o, st = 200) =>
        r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(o) }).catch(() => {});
      if (p.endsWith("/status")) return send(STATUS[vendor]);
      if (p.endsWith("/usage"))
        return send({
          month: "2026-12",
          calls: 0,
          profiles: 0,
          last: [],
          ...(vendor === "renidly" ? { renidly: { calls: 3, people: 150 } } : {})
        });
      if (p.endsWith("/count"))
        return send(vendor === "renidly" ? { total: null, unknown: true } : { total, ranked: true });
      if (p.endsWith("/stop"))
        return send({
          runId: "run-inv-rn",
          status: "stopped",
          progress: { taken, total: taken, done: true, pages: n },
          people: [],
          from: taken,
          ...(vendor === "renidly" ? { source: "renidly", notSearched: NS } : {})
        });
      if (p === "/api/v3/people-search") {
        /* one page (O01PDL.apply checks use no call) */ return send({
          source: vendor === "renidly" ? "renidly" : "people-data-labs",
          live: true,
          total: null,
          people: [],
          notSearched: []
        });
      }
      if (m === "GET")
        return send({
          runId: "run-inv-rn",
          status: taken >= total ? "done" : "running",
          progress: {
            taken,
            total: taken >= total ? total : null,
            done: taken >= total,
            pages: n,
            found: null,
            filtered: 7
          },
          people: all.slice(0, taken),
          from: 0,
          ...(vendor === "renidly" ? { source: "renidly", notSearched: NS } : {})
        });
      await new Promise(z => setTimeout(z, taken ? 1500 : 300));
      n++;
      if (vendor !== "renidly") {
        const from = taken;
        taken = Math.min(total, taken + 100);
        const done = taken >= total;
        return send({
          runId: "run-inv-old",
          status: done ? "done" : "running",
          progress: { taken, total, done, pages: n },
          people: all.slice(from, taken),
          from,
          ranked: true
        });
      }
      if (credits && n === 2)
        return send({
          runId: "run-inv-rn",
          status: "failed",
          progress: { taken, total: null, done: true, pages: n, found: null, filtered: 2 },
          people: [],
          from: taken,
          error:
            "The people search has no credits left. The people already read are kept. Add credits, then press Continue.",
          outOfCredits: true,
          source: "renidly",
          notSearched: NS
        });
      const from = taken;
      taken = Math.min(total, taken + 50);
      const done = taken >= total;
      send({
        runId: "run-inv-rn",
        status: done ? "done" : "running",
        progress: {
          taken,
          total: done ? total : null,
          done,
          pages: n,
          found: null,
          max: 100,
          filtered: n === 1 ? 2 : 7
        },
        people: all.slice(from, taken),
        from,
        ranked: true,
        source: "renidly",
        notSearched: NS,
        budget: { calls: 4, used: n }
      });
    }
  );
  await pg.route("**/api/v3/ai/**", r =>
    /read-search/.test(r.request().url())
      ? r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            available: true,
            ms: 500,
            dropped: [],
            set_aside: [],
            criteria: [
              { field: "titles", include: [V("Forklift driver", "Forklift driver")], exclude: [], range: null },
              { field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null },
              { field: "ind", include: [V("Logistics", "logistics")], exclude: [], range: null }
            ]
          })
        })
      : r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' })
  );
  await pg.route("**/api/v3/autocomplete", r =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "intent-1",
        live: true,
        fields: [],
        identified: [],
        session: "00000000-0000-4000-8000-000000000001"
      })
    })
  );
  const scope = "drr-" + (Date.now() % 1000000) + "-" + Math.random().toString(36).slice(2, 6);
  await pg.goto(`${BASE}?${query || "view=o01-search"}&chrome=0&store=${scope}&nopdl=1`, { waitUntil: "load" });
  await pg.waitForTimeout(900);
  return { pg, errs, seen, outside };
}
const shot = async (pg, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await pg.screenshot({ path: path.join(SHOTS, name + ".png") });
};
const readBox = async pg => {
  await pg.fill("[data-s-q]", "Forklift driver in Belgium");
  await pg.locator("[data-s-q]").dispatchEvent("input");
  await pg.waitForTimeout(400);
  await pg.click(".o01bx [data-s-run]");
  for (let t = 0; t < 40 && !(await pg.locator("[data-s-go]").count()); t++) await pg.waitForTimeout(250);
  await pg.waitForTimeout(900);
};
const viewText = pg =>
  pg.evaluate(() => ((document.querySelector("#view") || {}).innerText || "").replace(/\s+/g, " "));
const tipsAndToasts = pg =>
  pg.evaluate(() =>
    [
      ...[...document.querySelectorAll("#view [data-tip], #view [title], #view [aria-label]")].map(e =>
        [e.getAttribute("data-tip"), e.getAttribute("title"), e.getAttribute("aria-label")].filter(Boolean).join(" ")
      ),
      ...(window.__toasts || [])
    ].join(" | ")
  );
const runLine = pg =>
  pg.evaluate(() => {
    const l = document.querySelector("[data-run-line]");
    return l ? l.innerText.replace(/\s+/g, " ").trim() : null;
  });
const headBox = pg =>
  pg.evaluate(() => {
    const h = document.querySelector("#view .o01sr-res .mh"),
      t = document.querySelector("#view .o01sr-res .o01tb");
    return h && t
      ? { h: Math.round(h.getBoundingClientRect().height), top: Math.round(t.getBoundingClientRect().top) }
      : null;
  });

/* A2 in the box, A3, A4, A1, A9, A10: a renidly run from the New search box */
if (PART.has("box"))
  for (const vp of SIZES) {
    const { pg, errs, seen, outside } = await page(vp);
    try {
      await readBox(pg);
      const box = await pg.evaluate(() =>
        ((document.querySelector("[data-s-read] .o01s-run") || {}).innerText || "").replace(/\s+/g, " ").trim()
      );
      say(!seen.some(x => x.endsWith("/count")), `A2 ${W(vp)} renidly, New search box: no count call is made`, seen);
      say(
        !/people match|person matches|Nobody matches|\d[\d,]* credits\.|for \d[\d,]* credits/.test(box),
        `A2 ${W(vp)} renidly, New search box: no count and no per-person price ("people match", "Nobody matches", "N credits.")`,
        box
      );
      const rnl = await pg.evaluate(() =>
        ((document.querySelector("[data-s-read] [data-s-rn]") || {}).innerText || "").replace(/\s+/g, " ").trim()
      );
      say(
        rnl === "Read up to 100 people (about 2 credits for the search and 100 for their full records)",
        `A2 ${W(vp)} renidly, New search box: "Read up to 100 people (about 2 credits for the search and 100 for their full records)"`,
        rnl
      ); /* renidly-full F3: both costs */
      await shot(pg, `box-confirm-${W(vp)}`);
      const t0 = Date.now();
      await pg.click("[data-s-go]");
      if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]");
      let l1 = null;
      for (let t = 0; t < 40 && !l1; t++) {
        l1 = await runLine(pg);
        if (!l1) await pg.waitForTimeout(100);
      }
      const ms1 = Date.now() - t0;
      const h1 = await headBox(pg);
      say(
        !!l1 && /^Reading people: 50 so far\b/.test(l1),
        `A3 ${W(vp)} while reading: "Reading people: 50 so far" (total null: no "of")`,
        l1
      );
      console.log(`INFO ${W(vp)} ms from Run to the first run line: ${ms1}`);
      await shot(pg, `progress-${W(vp)}`);
      const row = await pg.evaluate(() => {
        const r =
            document.querySelector("#view .o01tb.ppl [data-sr-person]:not([hidden])") ||
            document.querySelector("#view .o01tb.ppl [data-sr-person]"),
          c = r && (r.querySelector("[data-col='role'], .g0") || r);
        return r
          ? { row: r.innerText.replace(/\s+/g, " ").trim(), role: c ? c.innerText.replace(/\s+/g, " ").trim() : "" }
          : null;
      });
      say(
        !!row &&
          /Forklift lead at an invented depot/.test(row.row) &&
          !/undefined|Role not given|Role not stated/.test(row.row) &&
          !/·\s*·|—\s*—|-\s+-/.test(row.row),
        `A4 ${W(vp)} a lite row shows its headline where the title and company stood, no "undefined", no empty pair`,
        row
      );
      await shot(pg, `lite-row-${W(vp)}`);
      for (
        let t = 0;
        t < 30 &&
        !((await pg.locator("[data-run-line]").count()) === 1 && /100 so far/.test((await runLine(pg)) || ""));
        t++
      )
        await pg.waitForTimeout(100);
      const l2 = await runLine(pg),
        h2 = await headBox(pg);
      say(
        /^Reading people: 100 so far\b/.test(l2 || ""),
        `A3 ${W(vp)} the count goes on: "Reading people: 100 so far"`,
        l2
      );
      say(
        !!h1 && !!h2 && h1.h === h2.h && h1.top === h2.top,
        `A10 ${W(vp)} no layout jump while the count changes (head height and table top equal)`,
        { h1, h2 }
      );
      for (let t = 0; t < 40 && (await pg.locator("[data-run-line]").count()); t++) await pg.waitForTimeout(150);
      await pg.waitForTimeout(600);
      const done = await pg.evaluate(() => ({
        read: ((document.querySelector('#view [data-o01sk-l="kept"]') || {}).innerText || "")
          .replace(/\s+/g, " ")
          .trim(),
        filt: ((document.querySelector("#view [data-rn-filtered]") || {}).innerText || "").replace(/\s+/g, " ").trim(),
        ns: [...document.querySelectorAll("#view [data-rn-ns]")].map(e => e.innerText.replace(/\s+/g, " ").trim()),
        anim: Object.values(window.__rnAnim || {}),
        again: [
          ...document.querySelectorAll("#view [data-run-done], #view [data-rn-filtered], #view [data-rn-ns]")
        ].map(e => e.classList.contains("o01sr-rnin"))
      }));
      const h3 = await headBox(pg);
      say(
        done.read === "120 new people kept",
        `A3 ${W(vp)} when done, the run's panel: "120 new people kept" (round 3 D1, D3: it was "120 people read" in the bar)`,
        done
      );
      say(
        done.filt === "7 left out by your keywords and languages",
        `A3 ${W(vp)} filtered over 0: "7 left out by your keywords and languages"`,
        done
      );
      const reasons = [...new Set(NS.map(x => x.reason))];
      say(
        done.ns.length === reasons.length &&
          reasons.every(r => done.ns.some(l => l.startsWith("Not searched") && l.includes(r))),
        `A3 ${W(vp)} one "Not searched" line per reason, as the server wrote it (${reasons.length} reasons for ${NS.length} fields)`,
        done.ns
      );
      say(
        done.anim.length >= 4 && done.anim.every(a => a.cls && (a.anim === "o01in" || a.still || a.quiet)),
        `A10 ${W(vp)} each new line is first drawn with the enter class (o01sr-rnin: o01in; the screen's own still or quiet switch turns every motion off)`,
        done.anim
      );
      console.log(`INFO ${W(vp)} first draws: ` + JSON.stringify(done.anim));
      say(!!h2 && !!h3 && h2.h === h3.h, `A10 ${W(vp)} no layout jump when reading ends (head height equal)`, {
        h2,
        h3
      });
      await shot(pg, `done-${W(vp)}`);
      {
        const rw = await pg.evaluate(() => ({
          all: document.querySelectorAll("#view .o01tb.ppl [data-sr-person]").length,
          out: document.querySelectorAll("#view .o01tb.ppl [data-sr-person][data-out]").length
        }));
        console.log(`INFO ${W(vp)} rows: ` + JSON.stringify(rw));
        say(
          rw.all > 0 && rw.out === 0,
          `L1 ${W(vp)} a short renidly line stays in the list: none is put out of the list before its full record is read`,
          rw
        );
      }
      /* A4 panel head, A9 no gender or birth chips */
      if (
        !(await pg.locator("#view .o01tb.ppl [data-sr-person]:not([hidden])").count()) &&
        (await pg.locator("#view [data-out-group]").count())
      ) {
        await pg.click("#view [data-out-group]");
        await pg.waitForTimeout(500);
      } /* the rows that fail a must-have sit in the out group */
      await pg.click("#view .o01tb.ppl [data-sr-person]:not([hidden]) >> nth=0");
      await pg.waitForTimeout(900);
      const pan = await pg.evaluate(() => {
        const h = document.querySelector("#view .o01sr-pp header small");
        return {
          head: h ? h.innerText.replace(/\s+/g, " ").trim() : null,
          facts: document.querySelectorAll("#view [data-pdl-facts]").length,
          txt: ((document.querySelector("#view .o01sr-pp") || {}).innerText || "").replace(/\s+/g, " ").slice(0, 300)
        };
      });
      say(
        !!pan.head && /Forklift lead at an invented depot/.test(pan.head) && !/undefined|Role not given/.test(pan.head),
        `A4 ${W(vp)} the panel head shows the headline`,
        pan
      );
      say(
        pan.facts === 0 && !/born|Male|Female/i.test(pan.txt),
        `A9 ${W(vp)} no gender or birth year chip when the record gives none`,
        pan
      );
      await shot(pg, `lite-panel-${W(vp)}`);
      const all = (await viewText(pg)) + " | " + (await tipsAndToasts(pg));
      say(
        !/People Data Labs/.test(all),
        `A1 ${W(vp)} no screen text, tip or toast names People Data Labs on a renidly run`,
        (all.match(/.{0,80}People Data Labs.{0,80}/) || [""])[0]
      );
      say(
        !outside.length && !seen.some(x => /^POST \/api\/app\/v3\/people-search$/.test(x)),
        `${W(vp)} no outside call, no one-page paid search`,
        { outside, seen: seen.slice(0, 12) }
      );
      say(!errs.length, `${W(vp)} 0 page errors (renidly run)`, errs);
    } catch (e) {
      say(false, `box ${W(vp)}`, String(e).slice(0, 300));
    }
    await pg.close();
  }

/* A2: on the old vendor nothing changes (the count is asked and shown, the run reads "N of M") */
if (PART.has("box"))
  for (const vp of SIZES) {
    const { pg, errs, seen } = await page(vp, { vendor: "old" });
    try {
      await readBox(pg);
      const c = await pg.evaluate(() =>
        ((document.querySelector("[data-s-read] .o01s-rn") || {}).innerText || "").replace(/\s+/g, " ").trim()
      );
      say(
        seen.some(x => x.endsWith("/count")) && c === "240 people match. This run takes the first 100: 100 credits.",
        `A2 ${W(vp)} old vendor: the count is asked and shown as before`,
        { c, seen }
      );
      await pg.click("[data-s-go]");
      if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]");
      await pg.waitForTimeout(800);
      const l = await runLine(pg);
      say(
        /^Reading people: 100 of 240\b/.test(l || ""),
        `A2 ${W(vp)} old vendor: the run line reads "Reading people: 100 of 240" as before`,
        l
      );
      say(!errs.length, `${W(vp)} 0 page errors (old vendor)`, errs);
    } catch (e) {
      say(false, `old ${W(vp)}`, String(e).slice(0, 300));
    }
    await pg.close();
  }

/* A2 on the confirm view of a search (countLine): one line, no count call. The view of the search the box made, after its run */
const toConfirm = async pg => {
  await readBox(pg);
  await pg.click("[data-s-go]");
  if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]");
  for (let t = 0; t < 60 && (await pg.locator("[data-run-line]").count()); t++) await pg.waitForTimeout(200);
  await pg.waitForTimeout(500);
  await pg.evaluate(() => window.moonshine.APP.setState("confirm"));
  await pg.waitForTimeout(1200);
};
if (PART.has("confirm"))
  for (const vp of SIZES) {
    const { pg, errs, seen } = await page(vp);
    try {
      await toConfirm(pg);
      const c = await pg.evaluate(() =>
        ((document.querySelector("#view [data-c-count2]") || {}).innerText || "").replace(/\s+/g, " ").trim()
      );
      say(!seen.some(x => x.endsWith("/count")), `A2 ${W(vp)} renidly, confirm view: no count call`, seen);
      say(
        c === "Read up to 100 people (about 2 credits for the search and 100 for their full records)" &&
          !/match/.test(c),
        `A2 ${W(vp)} renidly, confirm view: "Read up to 100 people (about 2 credits for the search and 100 for their full records)"`,
        c
      ); /* renidly-full F3: both costs */
      await shot(pg, `confirm-${W(vp)}`);
      say(!errs.length, `${W(vp)} 0 page errors (confirm)`, errs);
    } catch (e) {
      say(false, `confirm ${W(vp)}`, String(e).slice(0, 300));
    }
    await pg.close();
  }
if (PART.has("confirm"))
  for (const vp of SIZES) {
    const { pg, errs, seen } = await page(vp, { vendor: "old" });
    try {
      await toConfirm(pg);
      const c = await pg.evaluate(() =>
        ((document.querySelector("#view [data-c-count2]") || {}).innerText || "").replace(/\s+/g, " ").trim()
      );
      say(
        seen.some(x => x.endsWith("/count")) && /^240 people match\. A run takes the first 100: 100 credits\./.test(c),
        `A2 ${W(vp)} old vendor, confirm view: the count as before`,
        { c, seen }
      );
      say(!errs.length, `${W(vp)} 0 page errors (confirm, old)`, errs);
    } catch (e) {
      say(false, `confirm old ${W(vp)}`, String(e).slice(0, 300));
    }
    await pg.close();
  }

/* A6: out of credits on a renidly run names renidly */
if (PART.has("credits"))
  for (const vp of SIZES) {
    const { pg, errs } = await page(vp, { credits: true });
    try {
      await readBox(pg);
      await pg.click("[data-s-go]");
      if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]");
      for (let t = 0; t < 40 && !(await pg.locator("#view [data-pdl-miss]").count()); t++) await pg.waitForTimeout(150);
      const m = await pg.evaluate(() =>
        ((document.querySelector("#view [data-pdl-miss]") || {}).innerText || "").replace(/\s+/g, " ").trim()
      );
      say(
        /^renidly, the paid people search, has no credits left\./.test(m) && !/People Data Labs/.test(m),
        `A6 ${W(vp)} out of credits on renidly: the sentence names renidly`,
        m
      );
      await shot(pg, `credits-${W(vp)}`);
      say(!errs.length, `${W(vp)} 0 page errors (credits)`, errs);
    } catch (e) {
      say(false, `credits ${W(vp)}`, String(e).slice(0, 300));
    }
    await pg.close();
  }

/* A5: widen on renidly offers place and title only */
if (PART.has("widen"))
  for (const vp of SIZES) {
    const { pg, errs } = await page(vp, {
      query: "view=o01-searches&state=confirm",
      ask: false
    }); /* as drive-search-widen: no run is asked, the answer is applied */
    try {
      await pg.click("[data-c-run]");
      await pg.waitForTimeout(500);
      await pg.evaluate(
        ps =>
          window.moonshine.O01PDL.apply({
            source: "renidly",
            live: true,
            total: null,
            unknown: true,
            cap: 50,
            widenSupported: true,
            notSearched: [],
            people: ps
          }),
        Array.from({ length: 5 }, (_, i) => ({ ...RN(i), industry: "logistics" }))
      );
      await pg.waitForTimeout(800);
      if (await pg.locator("[data-wd-more]:visible").count()) {
        await pg.click("[data-wd-more]");
        await pg.waitForTimeout(300);
      }
      const kinds = await pg.evaluate(() =>
        [...document.querySelectorAll("#view [data-wd-row] [data-wd-w]")].map(c => c.dataset.kind)
      );
      say(
        kinds.length > 0 && kinds.every(k => k === "place" || k === "title"),
        `A5 ${W(vp)} widen on renidly: only place and title chips are drawn`,
        kinds
      );
      if (
        !(await pg.locator("#view .o01tb.ppl [data-sr-person]:not([hidden])").count()) &&
        (await pg.locator("#view [data-out-group]").count())
      ) {
        await pg.click("#view [data-out-group]");
        await pg.waitForTimeout(400);
      }
      await pg.click("#view .o01tb.ppl [data-sr-person]:not([hidden]) >> nth=0").catch(() => {});
      await pg.waitForTimeout(700);
      const sim = await pg.evaluate(() => ({
        rows: document.querySelectorAll("#view [data-sr-person]").length,
        icons: document.querySelectorAll("#view [data-wd-sim]").length,
        box: document.querySelectorAll("#view [data-wd-simb], #view [data-wd-simgo]").length,
        panel: !!document.querySelector("#view .o01sr-pp")
      }));
      say(
        sim.rows > 0 && sim.panel && sim.icons === 0 && sim.box === 0,
        `R2-4 ${W(vp)} a renidly person gets no Find similar control (row icon or panel box)`,
        sim
      );
      const all = (await viewText(pg)) + " | " + (await tipsAndToasts(pg));
      say(
        !/People Data Labs/.test(all),
        `A1 ${W(vp)} a renidly answer: no text, tip or toast names People Data Labs`,
        (all.match(/.{0,80}People Data Labs.{0,80}/) || [""])[0]
      );
      await shot(pg, `widen-${W(vp)}`);
      say(!errs.length, `${W(vp)} 0 page errors (widen)`, errs);
    } catch (e) {
      say(false, `widen ${W(vp)}`, String(e).slice(0, 300));
    }
    await pg.close();
  }

/* A7: the Connections card names renidly and shows its usage */
if (PART.has("conn"))
  for (const vp of SIZES) {
    const { pg, errs } = await page(vp, { query: "view=o01-connections" });
    try {
      await pg.waitForTimeout(1200);
      const t = await pg.evaluate(() =>
        ((document.querySelector("#view [data-cc-ps]") || {}).innerText || "").replace(/\s+/g, " ").trim()
      );
      say(
        /renidly, the paid people search/.test(t) && !/People Data Labs/.test(t) && !/one credit a person/.test(t),
        `A7 ${W(vp)} the people search card names renidly, no per-person price`,
        t
      );
      say(
        /\b3 calls\b/.test(t) && /\b150 people\b/.test(t),
        `A7 ${W(vp)} the card shows renidly's usage: 3 calls, 150 people`,
        t
      );
      await pg.locator("#view [data-cc-ps]").scrollIntoViewIfNeeded();
      await shot(pg, `connections-${W(vp)}`);
      say(!errs.length, `${W(vp)} 0 page errors (connections)`, errs);
    } catch (e) {
      say(false, `conn ${W(vp)}`, String(e).slice(0, 300));
    }
    await pg.close();
  }

/* A8: New need, last step: the first search is not stored "Running" before anything runs; "Run the search now" starts one run request */
if (PART.has("newneed"))
  for (const vp of SIZES) {
    const { pg, errs, seen } = await page(vp, { query: "view=o01-newneed" });
    try {
      await pg.waitForTimeout(800);
      const nx = async () => {
        await pg.click("[data-s-next]");
        await pg.waitForTimeout(450);
      };
      const rq = await pg.evaluate(() => window.moonshine.O01X.crm.findIndex(x => !x.on));
      await pg.click(`.o01nn-rq[data-s-req="${rq}"]`);
      await pg.waitForTimeout(300);
      await nx();
      await nx();
      await nx();
      await nx();
      const st0 = await pg.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step || "none");
      if (await pg.locator('[data-s-set="first|now"]').count()) await pg.click('[data-s-set="first|now"]');
      await nx();
      await pg.waitForTimeout(500);
      await shot(pg, `newneed-done-${W(vp)}`);
      const it = await pg.evaluate(() => {
        const X = window.moonshine.O01X,
          s = X.searches[X.searches.length - 1];
        return s ? { name: s.name, state: s.state, need: s.need } : null;
      });
      say(
        st0 === "schedule" && !!it && it.state !== "Running",
        `A8 ${W(vp)} a search that nothing runs yet is not stored "Running"`,
        { st0, it }
      );
      const card = await pg.evaluate(() => {
        const c = [...document.querySelectorAll("#view .o01nn-dn .o01nn-c")].find(x =>
          /First search/.test(x.innerText)
        );
        return c
          ? {
              notrun: !!c.querySelector("[data-s-notrun]"),
              running: !!c.querySelector("[data-s-fsrun]") || /\bRunning\b/.test(c.innerText),
              started: /Started today/.test(c.innerText),
              t: c.innerText.replace(/\s+/g, " ").slice(0, 200)
            }
          : null;
      });
      say(
        !!card && card.notrun && !card.running && !card.started,
        `R2-2 ${W(vp)} the first search reads "Not run yet" (no Running pill, no "Started today") until Run the search now`,
        card
      );
      const btn = await pg.locator("[data-s-runnow]").count();
      say(btn === 1, `A8 ${W(vp)} the last step offers "Run the search now"`, btn);
      if (btn) {
        const before = seen.filter(x => x === "POST /api/v3/people-search/run").length;
        await pg.click("[data-s-runnow]");
        for (let t = 0; t < 40 && !(await pg.locator("[data-run-line]").count()); t++) await pg.waitForTimeout(150);
        const posts = seen.filter(x => x === "POST /api/v3/people-search/run").length - before,
          view = await pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "");
        say(
          /v-o01-searches/.test(view) && posts >= 1 && !!(await runLine(pg)),
          `A8 ${W(vp)} "Run the search now" opens the search and starts its run (a run request, the run line)`,
          { view, posts, seen: seen.slice(-6) }
        );
        await pg.waitForTimeout(400);
        const first = seen.filter(x => /people-search\/run$/.test(x)).length;
        say(first >= 1, `A8 ${W(vp)} one run is started (its pages follow from its runId)`, first);
      }
      say(!errs.length, `${W(vp)} 0 page errors (new need)`, errs);
    } catch (e) {
      say(false, `newneed ${W(vp)}`, String(e).slice(0, 300));
    }
    await pg.close();
  }

console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
