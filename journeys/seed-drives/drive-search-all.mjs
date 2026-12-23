// on the screen of a search: the count before the click, the people read back after a reload, a click
// on Stop, the place-only line. Every people-search route is answered inside this page; any other people-search address is refused, so the
// live paid search is never reached (standing rule: a test that sets window.__appPdlAsk fakes the people-search routes in the same file).
// A fresh test copy of the store (store=dsa-<n>&nopdl=1), filled with the sample's documents (lib/scope.mjs). OLD=<folder> serves screen-searches.ts and lane-searches.css from that folder.
// SHOTS=<folder> writes the captures. Invented people only.
import "./lib/env.mjs";
import { sampleScope } from "./lib/scope.mjs";
import path from "node:path";
import fs from "node:fs";
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 300000);
const OLD = process.env.OLD || "",
  SHOTS = process.env.SHOTS || "",
  SCOPE = "dsa-" + (Date.now() % 1000000);
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500)));
};
const INV = i => ({
  id: "inv-sa-" + i,
  name: "Invented Person " + i,
  title: "Forklift driver",
  company: "Invented Logistics",
  companyWebsite: "invented-logistics.test",
  location: "Ghent, Belgium",
  linkedin: "",
  years: 6,
  industry: "logistics",
  skills: ["Reach trucks"],
  languages: ["Dutch"],
  experience: [
    { title: "Forklift driver", company: "Invented Logistics", from: "2019", to: "", summary: "Invented role." }
  ],
  education: []
});
const V = (value, words) => ({ value, words, origin: "said", sure: true, intended_field: null });

async function page({ total = 240, line = "", stopAfter = 0, vp = { width: 1440, height: 900 } } = {}) {
  const pg = await b.newPage({ viewport: vp }),
    errs = [],
    seen = [];
  pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 160)));
  pg.on("console", m => {
    if (m.type() === "error") errs.push(m.text().slice(0, 160));
  });
  if (OLD)
    for (const f of ["screen-searches.ts", "lane-searches.css"])
      await pg.route(`**/app/ui/${f}*`, r =>
        r.fulfill({
          status: 200,
          contentType: f.endsWith(".js") ? "text/javascript" : "text/css",
          path: path.join(OLD, f)
        })
      );
  await pg.addInitScript(() => {
    window.__appPdlAsk = true;
    window.__appPdlCountAsk = true;
    /* the read-out counts through the rows one each 650 ms (screen-searches.ts READ_MS, the page's only 650 ms timer): here one each 15 ms,
       so 240 rows are read in seconds; what it counts and shows is the same */
    const si = window.setInterval;
    window.setInterval = (f, ms, ...a) => si(f, ms === 650 ? 15 : ms, ...a);
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route(
    u => /^\/api\/v3\/people-search(\/|$)/.test(new URL(u).pathname),
    r => r.abort()
  ); /* never the live paid search */
  /* the run: 100 people a request, the last request done; a stopped run answers nothing more */
  const all = Array.from({ length: total }, (_, i) => INV(i));
  let taken = 0,
    stopped = false;
  await pg.route(
    u =>
      /^\/api\/v3\/people-search\/(run|run\/stop|count)$/.test(new URL(u).pathname) ||
      /^\/api\/v3\/people-search\/run\/[^/]+$/.test(new URL(u).pathname),
    async r => {
      const p = new URL(r.request().url()).pathname,
        m = r.request().method();
      seen.push(m + " " + p);
      const send = o =>
        r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) }).catch(() => {});
      if (p.endsWith("/count")) return send({ total, ranked: !line, ...(line ? { line } : {}) });
      if (p.endsWith("/stop")) {
        stopped = true;
        return send({
          runId: "run-fake-sa01",
          status: "stopped",
          progress: { taken, total, done: true, pages: taken / 100 },
          people: [],
          from: taken
        });
      }
      if (m === "GET") {
        const q = new URL(r.request().url()).searchParams,
          from = +q.get("from") || 0,
          n = +q.get("count") || 1000;
        return send({
          runId: "run-fake-sa01",
          status: taken >= total ? "done" : stopped ? "stopped" : "running",
          progress: { taken, total, done: taken >= total || stopped, pages: Math.ceil(taken / 100) },
          people: all.slice(from, Math.min(taken, from + n)),
          from
        });
      }
      if (stopped)
        return send({
          runId: "run-fake-sa01",
          status: "stopped",
          progress: { taken, total, done: true, pages: taken / 100 },
          people: [],
          from: taken
        });
      await new Promise(z => setTimeout(z, taken ? 1200 : 300));
      const from = taken;
      taken = Math.min(total, taken + 100);
      const done = taken >= total;
      send({
        runId: "run-fake-sa01",
        status: done ? "done" : "running",
        progress: { taken, total, done, pages: Math.ceil(taken / 100) },
        people: all.slice(from, taken),
        from,
        ranked: !line,
        ...(line ? { line } : {})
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
            criteria: line
              ? [{ field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null }]
              : [
                  { field: "titles", include: [V("Forklift driver", "Forklift driver")], exclude: [], range: null },
                  { field: "loc", include: [V("Belgium", "Belgium")], exclude: [], range: null }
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
  const sc = `${SCOPE}-${Math.random().toString(36).slice(2, 6)}`;
  await sampleScope(pg, sc); /* the scope starts with the sample need */
  await pg.goto(`${BASE}?view=o01-search&chrome=0&store=${sc}&nopdl=1`, { waitUntil: "load" });
  await pg.waitForTimeout(900);
  await pg.fill("[data-s-q]", line ? "Anyone in Belgium" : "Forklift driver in Belgium");
  await pg.locator("[data-s-q]").dispatchEvent("input");
  await pg.waitForTimeout(500);
  await pg.click(".o01bx [data-s-run]");
  for (let t = 0; t < 40 && !(await pg.locator("[data-s-go]").count()); t++) await pg.waitForTimeout(250);
  await pg.waitForTimeout(900);
  return { pg, errs, seen, state: () => ({ taken, stopped }) };
}
const shot = async (pg, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await pg.screenshot({ path: path.join(SHOTS, name + ".png") });
};
/* the people of the table, drawn or not: the table draws a window of rows past 150 people (Part C) */
const rows = pg =>
  pg.evaluate(() =>
    document.querySelector("#view .o01tb.ppl") && window.moonshine.O01SRT ? window.moonshine.O01SRT.all().length : 0
  );
const runLineText = pg =>
  pg.evaluate(() => {
    const l = document.querySelector("[data-run-line]");
    return l ? { t: l.innerText.replace(/\s+/g, " ").trim(), stop: !!l.querySelector("[data-run-stop]") } : null;
  });
/* waits up to 60 s until the run line is gone and the read-out through the rows ("N of M read") has ended */
const idle = async pg => {
  for (let t = 0; t < 240; t++) {
    if (!(await pg.evaluate(() => !!document.querySelector("#view [data-run-line], #view .o01sr-rdc")))) break;
    await pg.waitForTimeout(250);
  }
  await pg.waitForTimeout(500);
};
const lastItem = pg =>
  pg.evaluate(() => {
    const X = window.moonshine.O01X,
      it = X.searches[X.searches.length - 1];
    return it ? JSON.parse(JSON.stringify({ run: it.run || null, count: it.count || null })) : null;
  });

/* 1. the count before the click; after the run ends, a reload reads the people back from the server's run (the run line, its Stop and
   every person once while it runs: J9 step 7) */
{
  const P = await page({ total: 240 });
  const { pg, errs, seen } = P;
  try {
    const c = await pg.evaluate(() =>
      ((document.querySelector("[data-s-read] .o01s-rn") || {}).innerText || "").replace(/\s+/g, " ")
    );
    say(
      c.trim() === "240 people match. This run takes the first 100: 100 credits." &&
        seen.some(x => x.endsWith("/count")),
      'before the click, in the box: "240 people match.", "This run takes the first 100: 100 credits." (a run has a maximum)',
      { c, seen }
    );
    await shot(pg, "count-1440");
    await pg.click("[data-s-go]");
    await pg.waitForTimeout(800);
    await idle(pg);
    const n = await rows(pg),
      it2 = await lastItem(pg);
    /* a reload reads the people back from the server */
    await pg.evaluate(() => window.moonshine.AppStore.flush());
    const g0 = seen.length;
    await pg.reload({ waitUntil: "load" });
    let n2 = 0;
    for (let t = 0; t < 40 && n2 < 240; t++) {
      await pg.waitForTimeout(250);
      n2 = await rows(pg);
    }
    await idle(pg);
    n2 = await rows(pg);
    const gets = seen.slice(g0).filter(x => /^GET \/api\/v3\/people-search\/run\/run-fake-sa01$/.test(x));
    say(
      n === 240 && it2.run && it2.run.status === "done" && n2 === 240 && gets.length > 0,
      "after a reload: the 240 people of the done run are read back from the server's run (GET run/:id)",
      { before: n, n2, status: it2 && it2.run && it2.run.status, gets: seen.slice(g0).filter(x => x.startsWith("GET")) }
    );
    say(!errs.length, "0 page errors (run, reload)", errs);
  } catch (e) {
    say(false, "run", String(e).slice(0, 200));
  }
  await pg.close();
}

/* 2. Stop: the run is stopped on the server, the people that arrived stay, nothing more is asked */
{
  const P = await page({ total: 500 });
  const { pg, errs, seen } = P;
  try {
    await pg.click("[data-s-go]");
    await pg.waitForTimeout(700);
    /* the read-out draws the card again on each row read: the button is clicked where it stands at that moment */
    const l = await runLineText(pg);
    await pg.evaluate(() => document.querySelector("[data-run-stop]").click());
    await pg.waitForTimeout(150);
    const atStop = {
      n: await rows(pg),
      readOut: await pg.evaluate(() => !!document.querySelector("#view .o01sr-rdc"))
    };
    await pg.waitForTimeout(2500);
    console.log(
      "INFO stop: just after the click " +
        JSON.stringify(atStop) +
        ", 2.5 s later " +
        JSON.stringify({
          n: await rows(pg),
          readOut: await pg.evaluate(() => !!document.querySelector("#view .o01sr-rdc")),
          posts: seen.filter(x => x === "POST /api/v3/people-search/run").length
        })
    );
    const posts = seen.filter(x => x === "POST /api/v3/people-search/run").length,
      stops = seen.filter(x => x.endsWith("/stop")).length,
      n = await rows(pg),
      it = await lastItem(pg);
    say(
      !!l &&
        stops === 1 &&
        posts <= 2 &&
        n >= 100 &&
        n < 500 &&
        !(await runLineText(pg)) &&
        it.run &&
        it.run.running === false,
      "Stop: one stop request, the people that arrived stay, no further page asked, the run line gone",
      { l, stops, posts, n, run: it && it.run }
    );
    say(!errs.length, "0 page errors (stop)", errs);
  } catch (e) {
    say(false, "stop", String(e).slice(0, 200));
  }
  await pg.close();
}

/* 3. a place alone runs, with its line */
{
  const P = await page({ total: 120, line: "No job title, skill, keyword or company: these people are not ranked." });
  const { pg, errs } = P;
  try {
    const c = await pg.evaluate(() => (document.querySelector("[data-s-read] .o01s-rn") || {}).innerText || "");
    await shot(pg, "place-only-confirm-1440");
    await pg.click("[data-s-go]");
    for (let t = 0; t < 40 && (await rows(pg)) < 120; t++) await pg.waitForTimeout(250);
    await idle(pg);
    const l = await pg.evaluate(() => (document.querySelector(".o01sr-res [data-run-place]") || {}).innerText || ""),
      n = await rows(pg);
    say(
      /No job title, skill, keyword or company: these people are not ranked\./.test(c) &&
        l.trim() === "No job title, skill, keyword or company: these people are not ranked." &&
        n === 120,
      "a place alone: the run takes its 120 people, the line before the click and in the People card",
      { c, l, n }
    );
    await shot(pg, "place-only-1440");
    say(!errs.length, "0 page errors (place alone)", errs);
  } catch (e) {
    say(false, "place alone", String(e).slice(0, 200));
  }
  await pg.close();
}

console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
