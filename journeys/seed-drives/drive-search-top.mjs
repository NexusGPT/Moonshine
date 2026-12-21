// One bar with no sentence, one strip of small
// counters, the sentences in one small panel, one line when a run kept nobody, the keyword chip's note, Belgium as the default place, edges
// measured. Every people-search route answers inside the page with invented people (no paid and no outside call; any other address is
// refused); every address carries nopdl=1. MODES=sample,real (APP_BASE the sample front, REAL_BASE the front over the invented database,
// never port 4000), both sizes 1440x900 and 1280x800. SHOTS=<folder> writes the pictures. Each line "OK" or "BAD"; the last line "exit=<n bad>".
import "./lib/env.mjs";
import { sampleScope } from "./lib/scope.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.APP_BASE || "http://localhost:5337/app/ui/index.html",
  REALB = process.env.REAL_BASE || "http://localhost:5338/app/ui/index.html";
if (/:4000\//.test(REALB)) {
  console.log("REAL_BASE points at port 4000: refused");
  process.exit(2);
}
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 600000);
const SHOTS = process.env.SHOTS || "",
  MODES = (process.env.MODES || "sample,real").split(",");
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 }
];
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 700)));
};
const W = vp => vp.width + "x" + vp.height;
const RN = (i, full) => ({
  id: "inv-top-" + i,
  name: "Invented Planner " + i,
  firstName: "Invented",
  lastName: "Planner " + i,
  headline: "Invented planner " + i,
  title: full ? "Invented planner" : null,
  company: full ? "Invented Works" : null,
  location: "Ghent, Belgium",
  linkedin: "linkedin.com/in/inv-top-" + i,
  languages: ["Dutch"],
  summary: "Invented summary.",
  experience: full
    ? [{ title: "Invented planner", company: "Invented Works", from: "2019", to: "", summary: "Invented role." }]
    : [],
  education: [],
  skills: [],
  years: full ? 6 : null,
  place: { name: "Ghent, Belgium", locality: "Ghent", country: "Belgium" },
  lite: !full,
  source: "renidly",
  recordAt: null,
  openToWork: false,
  gender: null,
  birthYear: null
});
const PHRASES = [
  "invented phrase one",
  "invented phrase two",
  "invented phrase three",
  "invented phrase four",
  "invented phrase five",
  "invented phrase six",
  "invented phrase seven",
  "invented phrase eight"
];
/* the two runs: run 1 keeps 10; run 2 keeps nobody (all held) and stops on its budget */
const RUNS = [
  {
    n: 10,
    p: {
      read: 50,
      excluded: 0,
      filtered: 2,
      filteredBy: { keywords: 0, languages: 2, words: 0 },
      budgetStop: false,
      calls: 1,
      budget: 6
    }
  },
  {
    n: 0,
    p: {
      read: 10,
      excluded: 10,
      filtered: 0,
      filteredBy: { keywords: 0, languages: 0, words: 0 },
      budgetStop: true,
      calls: 6,
      budget: 6
    }
  }
];
const V = (value, words) => ({ value, words, origin: "said", sure: true, intended_field: null });
const TOP = "Invented planner search";
const realDocs = () => {
  const d = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "empty3-store-ideal.json"), "utf8"));
  d["x.searches"].d.push({
    name: TOP,
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-06T09:00:00.000Z",
    fields: {
      titles: { inc: ["Invented planner"], exc: [], range: null },
      key: { inc: ["invented phrase one", "invented phrase two"], exc: [], range: null }
    }
  });
  const S0 = (name, run, extra) => ({
    name,
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-06T09:00:00.000Z",
    fields: {
      titles: { inc: ["Invented planner"], exc: [], range: null },
      loc: { inc: ["Belgium"], exc: [], range: null }
    },
    ok: { at: "2026-12-06T09:00:00.000Z", by: "Invented Reader" },
    run,
    ...(extra || {})
  });
  const line = j => ({
    id: "pdl-inv-top-" + j,
    pdl: true,
    name: "Invented Planner " + j,
    short: "Invented Planner " + j,
    initials: "IP",
    headline: "Invented planner " + j,
    current: "Invented planner at Invented Works",
    location: "Ghent, Belgium",
    linkedin: "",
    years_total: 6,
    positions: [{ title: "Invented planner", company: "Invented Works", website: "", from: 2019, to: null }],
    languages: [{ name: "Dutch" }],
    skills: [],
    education: [],
    summary: "Invented.",
    cm: 0,
    ct: 0,
    score: null,
    computed: false,
    sig: ""
  });
  d["x.searches"].d.push(
    S0(
      READ,
      { id: "run-inv-top-9", status: "done", taken: 100, total: 100, running: false, src: "renidly" },
      { found: 100, pdlPeople: Array.from({ length: 100 }, (_, j) => line(j)), pdl: { n: 100, total: 100 } }
    )
  );
  d["x.searches"].d.push(
    S0(PREV, {
      id: "run-inv-top-p0",
      status: "done",
      taken: 0,
      total: 0,
      running: false,
      src: "renidly",
      prev: Array.from({ length: 15 }, (_, j) => "run-inv-top-m" + (j + 1))
    })
  );
  d["x.searches"].d.push(
    S0(OLD, { id: "run-inv-top-old", status: "done", taken: 0, total: 0, running: false, src: "renidly" })
  );
  return d;
};
const READ = "Invented read search",
  PREV = "Invented earlier search",
  OLD = "Invented older search";

async function page(vp, base, real) {
  const pg = await b.newPage({ viewport: vp }),
    errs = [],
    outside = [],
    starts = [],
    bodies = [],
    gets = [];
  pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 160)));
  pg.on("console", m => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160));
  });
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await pg.addInitScript(() => {
    window.__appPdlAsk = true;
    window.__appPdlCountAsk = true;
    window.__appPdlStatusAsk = true;
    window.__appPdlFake = true;
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (real) {
    const DOCS = realDocs();
    await pg.route(
      u => new URL(u).pathname.startsWith("/api/"),
      async r => {
        const q = r.request(),
          p = new URL(q.url()).pathname,
          m = q.method(),
          J = (st, v) =>
            r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(v) }).catch(() => {});
        if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
        if (p === "/api/v3/state" && m === "GET")
          return J(200, { docs: DOCS, at: {}, me: { userId: "u-test", email: "invented.reader@example.test" } });
        if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
        if (p.startsWith("/api/v3/state/") && m === "PUT") {
          try {
            const k = decodeURIComponent(p.split("/").pop()),
              v = JSON.parse(q.postData() || "{}").value;
            if (v) DOCS[k] = v;
          } catch {
            /* kept */
          }
          return J(200, { ok: true, at: "t1" });
        }
        if (p === "/api/v3/crm" || p.startsWith("/api/v3/crm/"))
          return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
        if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
        if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
        if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      }
    );
  }
  await pg.route(
    u => /^\/api\/v3\/people-search(\/|$)/.test(new URL(u).pathname),
    r => r.abort()
  ); /* never the live paid search */
  let run = -1;
  const rid = k => "run-inv-top-" + k;
  await pg.route(
    u =>
      /^\/api\/v3\/people-search(\/(run|run\/stop|count|status|usage|person|person\/cost)|\/runs?\/[^/]+)?$/.test(
        new URL(u).pathname
      ),
    async r => {
      const p = new URL(r.request().url()).pathname,
        m = r.request().method(),
        body = (() => {
          try {
            return JSON.parse(r.request().postData() || "{}");
          } catch {
            return {};
          }
        })();
      const send = (o, st = 200) =>
        r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(o) }).catch(() => {});
      if (p.endsWith("/status"))
        return send({ source: "renidly", live: true, switchedOn: true, hasKey: true, cap: null, page: 50 });
      if (p.endsWith("/usage"))
        return send({ month: "2026-12", calls: 0, profiles: 0, last: [], renidly: { calls: 0, people: 0 } });
      if (p.endsWith("/count")) return send({ total: null, unknown: true });
      if (p.endsWith("/person/cost")) return send({ record: 1, email: 5, phone: 5 });
      if (/\/runs\/[^/]+$/.test(p))
        return send({
          runId: p.split("/").pop(),
          runs: p.endsWith("run-inv-top-p0") ? Array.from({ length: 10 }, (_, j) => "run-inv-top-n" + (10 - j)) : []
        }); /* newest first, as the server answers */
      if (p.endsWith("/person")) {
        const ids = Array.isArray(body.ids) ? body.ids : [body.id];
        await new Promise(z => setTimeout(z, 700));
        return send({ people: ids.map(id => RN(+String(id).split("-").pop(), true)), credits: ids.length });
      }
      const answer = (k, people) => ({
        runId: rid(k),
        status: "done",
        progress: { taken: RUNS[k].n, total: RUNS[k].n, done: true, pages: 1, found: null, max: 100, ...RUNS[k].p },
        people,
        from: 0,
        ranked: true,
        source: "renidly",
        keywordsCut: { groups: 0, words: 18, long: 0 },
        notSearched: [
          { id: "key", label: "Keywords", values: PHRASES, reason: "18 words not searched: more than 12 queries" }
        ],
        budget: { calls: 6, used: RUNS[k].p.calls },
        ...(RUNS[k].p.budgetStop
          ? {
              budgetStop: true,
              reason: "Moonshine stopped after 6 calls: most people read did not hold your keywords or languages"
            }
          : {})
      });
      if (p.endsWith("/stop")) return send({ ...answer(Math.max(0, run), []), status: "stopped" });
      if (m === "GET") gets.push(p.split("/").pop());
      if (m === "GET" && p.endsWith("run-inv-top-9"))
        return send({
          runId: "run-inv-top-9",
          status: "done",
          progress: {
            taken: 100,
            total: 100,
            done: true,
            pages: 2,
            found: null,
            max: 100,
            read: 100,
            excluded: 0,
            filtered: 0,
            filteredBy: { keywords: 0, languages: 0, words: 0 },
            budgetStop: false,
            calls: 2,
            budget: 6
          },
          people: Array.from({ length: 100 }, (_, j) => RN(j, true)),
          from: 0,
          ranked: true,
          source: "renidly",
          notSearched: []
        });
      if (m === "GET" && p.endsWith("run-inv-top-old"))
        return send({
          runId: "run-inv-top-old",
          status: "done",
          progress: { taken: 0, total: 0, done: true, pages: 1, found: null, filtered: 7 },
          people: [],
          from: 0,
          ranked: true,
          source: "renidly",
          notSearched: []
        }); /* a run of before the server's counts */
      if (m === "GET" && /run-inv-top-[pmn]\d+$/.test(p))
        return send({
          runId: p.split("/").pop(),
          status: "done",
          progress: {
            taken: 0,
            total: 0,
            done: true,
            pages: 1,
            found: null,
            read: 5,
            excluded: 5,
            filtered: 0,
            filteredBy: { keywords: 0, languages: 0, words: 0 },
            budgetStop: false,
            calls: 1,
            budget: 6
          },
          people: [],
          from: 0,
          ranked: true,
          source: "renidly",
          notSearched: []
        });
      if (m === "GET") {
        const k = Math.max(
          0,
          RUNS.findIndex((_, j) => p.endsWith(rid(j)))
        );
        return send(
          answer(
            k,
            Array.from({ length: RUNS[k].n }, (_, j) => RN(j, true))
          )
        );
      }
      if (body.runId)
        return send(
          answer(
            Math.max(
              0,
              RUNS.findIndex((_, j) => body.runId === rid(j))
            ),
            []
          )
        );
      run = Math.min(run + 1, RUNS.length - 1);
      const k = run;
      starts.push(k);
      bodies.push(body);
      await new Promise(z => setTimeout(z, 250));
      return send(
        answer(
          k,
          Array.from({ length: RUNS[k].n }, (_, j) => RN(j))
        )
      );
    }
  );
  /* the AI reading of the sentence: a job title only, no place (D6) */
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
              { field: "titles", include: [V("Invented planner", "Invented planner")], exclude: [], range: null },
              {
                field: "key",
                include: [
                  V("invented phrase one", "invented phrase one"),
                  V("invented phrase two", "invented phrase two")
                ],
                exclude: [],
                range: null
              }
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
  const scope = "dst-" + (Date.now() % 1000000) + "-" + Math.random().toString(36).slice(2, 6);
  if (!real) await sampleScope(pg, scope); /* the scope starts with the sample need */
  await pg.goto(
    real ? `${base}?view=o01-searches&chrome=0&nopdl=1` : `${base}?view=o01-search&chrome=0&store=${scope}&nopdl=1`,
    { waitUntil: "load" }
  );
  await pg.waitForTimeout(900);
  return { pg, errs, outside, starts, bodies, gets };
}
const shot = async (pg, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await pg.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: false });
};
const firstRun = async (pg, real) => {
  if (real) {
    await pg.evaluate(n => {
      const x = [...document.querySelectorAll("#view [data-sr-open]")].find(e => e.innerText.includes(n));
      if (x) x.click();
    }, TOP);
    await pg.waitForTimeout(700);
    if (await pg.locator("#view [data-c-run]").count()) await pg.click("#view [data-c-run]");
    else await pg.click("#view [data-sr-runnow]");
    return;
  }
  await pg.fill("[data-s-q]", "Invented planner");
  await pg.locator("[data-s-q]").dispatchEvent("input");
  await pg.waitForTimeout(400);
  await pg.click(".o01bx [data-s-run]");
  for (let t = 0; t < 40 && !(await pg.locator("[data-s-go]").count()); t++) await pg.waitForTimeout(250);
  await pg.waitForTimeout(700);
  await pg.click("[data-s-go]");
  if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]");
};
/* the run is over and the profiles are read: Run now is back, no reading counter or round line */
/* the page reads the new profiles one by one, one each 650 ms (screen-searches.js READ_MS); the strip says "Reading profiles" meanwhile */
const settle = async pg => {
  for (let t = 0; t < 300; t++) {
    const v = await pg.evaluate(
      () =>
        !!document.querySelector("#view [data-sr-runnow]") &&
        !/Reading profiles/.test((document.querySelector("#view") || {}).innerText || "") &&
        !document.querySelector("#view [data-rd-line], #view [data-o01sk-reading]") &&
        /of \d/.test((document.querySelector("#view [data-sr-lines]") || {}).innerText || "")
    );
    if (v) break;
    await pg.waitForTimeout(200);
  }
  await pg.waitForTimeout(500);
};
/* what the top of the results shows, measured */
const measure = pg =>
  pg.evaluate(() => {
    const card = document.querySelector("#view .o01sr-res"),
      bar = card && card.querySelector(".mh"),
      strip = card && card.querySelector("[data-o01sk-strip]");
    const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const R = e => {
      const r = e.getBoundingClientRect();
      return {
        l: Math.round(r.left * 10) / 10,
        r: Math.round(r.right * 10) / 10,
        t: Math.round(r.top * 10) / 10,
        b: Math.round(r.bottom * 10) / 10,
        h: Math.round(r.height * 10) / 10
      };
    };
    const kids = bar ? [...bar.children].filter(vis) : [],
      tops = kids.map(e => R(e)),
      barR = bar ? R(bar) : null;
    /* what the page shows: the innerText of the search's page (a hidden panel gives none) */
    const visText = ((document.querySelector("#view .o01sr-v2") || {}).innerText || "").replace(/\s+/g, " ");
    const segs = bar
      ? [...bar.querySelectorAll(".o01sr-seg button")].map(x => x.innerText.replace(/\s+/g, " ").trim())
      : [];
    const counters = strip
      ? [...strip.querySelectorAll("[data-o01sk-c]")].filter(vis).map(c => {
          const ic = c.querySelector(".ic, svg"),
            tx = c.querySelector("span, b"),
            ri = ic ? ic.getBoundingClientRect() : null,
            rt = tx ? tx.getBoundingClientRect() : null;
          return {
            k: c.dataset.o01skC,
            t: c.innerText.replace(/\s+/g, " ").trim(),
            icW: ri ? Math.round(ri.width) : null,
            gap: ri && rt ? Math.round(rt.left - ri.right) : null,
            dy: ri && rt ? Math.round(Math.abs((ri.top + ri.bottom) / 2 - (rt.top + rt.bottom) / 2) * 10) / 10 : null,
            top: Math.round(c.getBoundingClientRect().top),
            l: Math.round(c.getBoundingClientRect().left),
            r: Math.round(c.getBoundingClientRect().right)
          };
        })
      : [];
    const cs = card ? getComputedStyle(card) : null,
      pad = bar ? parseFloat(getComputedStyle(bar).paddingLeft) : 0;
    return {
      card: card ? R(card) : null,
      bar: barR,
      barRows: new Set(tops.map(t => Math.round((t.t + t.b) / 2 / 8))).size,
      barKids: kids.length,
      barText: bar ? bar.innerText.replace(/\s+/g, " ").trim() : "",
      strip:
        strip && vis(strip)
          ? {
              ...R(strip),
              fs: getComputedStyle(strip).fontSize,
              padL: parseFloat(getComputedStyle(strip).paddingLeft),
              padR: parseFloat(getComputedStyle(strip).paddingRight),
              rows: new Set(counters.map(c => c.top)).size
            }
          : null,
      barPad: pad,
      counters,
      segs,
      visText,
      panelVis: vis(document.querySelector("#view [data-o01sk-panel]")),
      panelText: ((document.querySelector("#view [data-o01sk-panel]") || {}).innerText || "")
        .replace(/\s+/g, " ")
        .trim(),
      right: bar
        ? ["[data-sr-find]", "[data-sr-cols]", "[data-sr-export]"].map(q => {
            const e = bar.querySelector(q);
            return !!e && vis(e) && e.getBoundingClientRect().right <= bar.getBoundingClientRect().right + 0.5;
          })
        : [],
      crk: !!document.querySelector("#view .o01sr-crk"),
      setcritInStrip: !!(strip && strip.querySelector("[data-sr-setcrit]")),
      zero: (() => {
        const z = document.querySelector("#view .o01sr-res [data-pdl-miss]");
        return z && vis(z)
          ? {
              ...R(z),
              t: z.innerText.replace(/\s+/g, " ").trim(),
              ws: getComputedStyle(z).whiteSpace,
              bg: getComputedStyle(z).backgroundColor,
              details: !!z.querySelector("[data-o01sk-details]")
            }
          : null;
      })(),
      kwn: ((document.querySelector("[data-crit-line] [data-o01sk-kwn]") || {}).innerText || "").trim(),
      kwnTip: (document.querySelector("[data-crit-line] [data-o01sk-kwn]") || { closest: () => null }).closest
        ? (document.querySelector("[data-crit-line] [data-o01sk-kwn]") || {}).getAttribute
          ? document.querySelector("[data-crit-line] [data-o01sk-kwn]").getAttribute("data-tip") || ""
          : ""
        : "",
      locChip: ((document.querySelector('[data-crit-line] [data-cl="loc"]') || {}).innerText || "")
        .replace(/\s+/g, " ")
        .trim()
    };
  });
const SENT = [
  /This run:/,
  /left out by your keywords and languages/,
  /Not searched:/,
  /Full records are read while this search is open/,
  /Left out by the limits of the people search/,
  /people read and scored/,
  /\d+ people read\b/
];

for (const mode of process.env.R3ONLY ? [] : MODES)
  for (const vp of SIZES) {
    const base = mode === "real" ? REALB : BASE,
      Z = `${mode} ${W(vp)}`,
      real = mode === "real";
    const { pg, errs, outside, starts, bodies, gets } = await page(vp, base, real);
    try {
      await firstRun(pg, real);
      await settle(pg);
      const m = await measure(pg);
      /* D6: no place in the search: Belgium is searched, shown as a default chip */
      const b0 = bodies[0] || {},
        locs = (b0.criteria || {}).locations || [],
        floc = (((b0.criteria || {}).fields || {}).loc || {}).inc || [];
      say(
        locs.includes("Belgium") && floc.includes("Belgium"),
        `D6 ${Z} a search with no place sends the country Belgium`,
        { locs, floc }
      );
      say(
        /Location/.test(m.locChip) && /Belgium/.test(m.locChip) && /default/.test(m.locChip),
        `D6 ${Z} the criteria bar shows "Location Belgium" marked default`,
        m.locChip
      );
      /* D1 */
      say(
        !!m.bar && m.barRows === 1 && !/people read/.test(m.barText) && !/\d+ out\b/.test(m.barText),
        `D1 ${Z} the People bar is one row with no sentence and no "N out" (the two "people read" counts left it)`,
        { rows: m.barRows, text: m.barText.slice(0, 200) }
      );
      say(
        m.right.length === 3 && m.right.every(Boolean) && m.barRows === 1,
        `D1 D7 ${Z} the bar keeps Find a person, Columns and Export inside it, on one row`,
        { right: m.right, rows: m.barRows }
      );
      say(
        m.segs.length === 4 &&
          /^All\b/.test(m.segs[0]) &&
          /^New\b/.test(m.segs[1]) &&
          /^In the need\b/.test(m.segs[2]) &&
          /^Out \d+$/.test(m.segs[3]),
        `D1 ${Z} tabs All, New, In the need, Out with its count`,
        m.segs
      );
      /* D2 */
      const ks = m.counters.map(c => c.t);
      say(
        !!m.strip &&
          m.strip.rows === 1 &&
          m.strip.fs === "12.5px" &&
          ks.includes("50 read") &&
          ks.includes("10 kept") &&
          ks.includes("2 filtered") &&
          ks.includes("18 words not searched") &&
          !ks.some(t => /already here/.test(t)),
        `D2 ${Z} one strip of counters, 12.5 px: "50 read", "10 kept", "2 filtered", "18 words not searched", no "already here" at 0`,
        { strip: m.strip, ks }
      );
      say(
        m.counters.length > 0 && m.counters.every(c => c.icW === 14 && c.gap === 6),
        `D2 ${Z} each counter: a 14 px icon, 6 px to its text`,
        m.counters.map(c => [c.k, c.icW, c.gap])
      );
      const gaps = m.counters.slice(1).map((c, j) => c.l - m.counters[j].r);
      say(gaps.length > 0 && gaps.every(g => g === 14), `D2 ${Z} 14 px between counters`, gaps);
      say(
        !m.crk && (real ? true : true) && (m.setcritInStrip || !/Assessment criteria/.test(m.visText)),
        `D2 ${Z} "Assessment criteria" is no longer a line of its own (in the strip when shown)`,
        { crk: m.crk, inStrip: m.setcritInStrip }
      );
      /* D3: no sentence on the page; the panel holds them */
      const seen = SENT.filter(re => re.test(m.visText)).map(String);
      say(!seen.length && !m.panelVis, `D3 ${Z} none of the sentences a to g is on the page (panel closed)`, seen);
      await shot(pg, `${mode}-after-run-${W(vp)}`);
      const c1 = await pg.locator("#view [data-o01sk-strip] [data-o01sk-c]").count();
      if (c1) await pg.locator("#view [data-o01sk-strip] [data-o01sk-c]").first().click();
      await pg.waitForTimeout(400);
      const m2 = await measure(pg);
      say(
        m2.panelVis &&
          /50 lines read/.test(m2.panelText) &&
          /10 new people kept/.test(m2.panelText) &&
          /2 left out by the filter \(0 keywords, 2 languages\)/.test(m2.panelText) &&
          /invented phrase eight/.test(m2.panelText) &&
          /more than 12 queries/.test(m2.panelText),
        `D3 ${Z} a click on a counter opens one small panel with the lines read, the people kept, the filter by rule and the words not searched with why`,
        m2.panelText.slice(0, 400)
      );
      await pg
        .locator("#view [data-o01sk-strip] [data-o01sk-c]")
        .first()
        .hover()
        .catch(() => {});
      await pg.waitForTimeout(700);
      const tip = await pg.evaluate(() => {
        const vis = e =>
          !!e &&
          e.getClientRects().length > 0 &&
          getComputedStyle(e).visibility !== "hidden" &&
          getComputedStyle(e).opacity !== "0";
        const withTip = [...document.querySelectorAll("#view [data-o01sk-strip] [data-o01sk-c][data-tip]")].length,
          panel = document.querySelector("#view [data-o01sk-panel]");
        const over = [...document.querySelectorAll("body *")].filter(
          e =>
            vis(e) &&
            !(panel && panel.contains(e)) &&
            e.children.length === 0 &&
            /^Lines read from the people search$/.test((e.textContent || "").trim())
        ).length;
        return { withTip, over, panel: vis(panel) };
      });
      say(
        tip.panel && tip.withTip === 0 && tip.over === 0,
        `R2 ${Z} with the panel open a hovered counter shows no tooltip over the panel`,
        tip
      );
      await shot(pg, `${mode}-panel-open-${W(vp)}`);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(300);
      const m3 = await measure(pg);
      if (c1) await pg.locator("#view [data-o01sk-strip] [data-o01sk-c]").first().click();
      await pg.waitForTimeout(300);
      await pg.mouse.click(Math.round(vp.width / 2), vp.height - 20);
      await pg.waitForTimeout(300);
      const m4 = await measure(pg);
      say(!m3.panelVis && !m4.panelVis && m2.panelVis, `D3 ${Z} the panel closes on Escape and on a click outside`, {
        esc: m3.panelVis,
        out: m4.panelVis
      });
      /* D5 */
      say(
        /^18 not searched$/.test(m.kwn) && /queries|limit/i.test(m.kwnTip) && !/Left out by the limits/.test(m.visText),
        `D5 ${Z} the Keywords chip says "18 not searched" with why in its tooltip; the line under the criteria is gone`,
        { kwn: m.kwn, tip: m.kwnTip }
      );
      /* D7 */
      say(
        m.counters.length > 0 && m.counters.every(c => c.dy != null && c.dy <= 1),
        `D7 ${Z} every counter's icon is centred on its text's line (1 px)`,
        m.counters.map(c => [c.k, c.dy])
      );
      say(
        !!m.strip &&
          !!m.bar &&
          Math.abs(m.strip.l + m.strip.padL - (m.bar.l + m.barPad)) <= 1 &&
          Math.abs(m.strip.r - m.strip.padR - (m.bar.r - m.barPad)) <= 1,
        `D7 ${Z} the strip starts and ends on the bar's insets (1 px)`,
        { strip: m.strip, bar: m.bar, barPad: m.barPad }
      );
      /* D4: run 2 keeps nobody */
      await pg.click("#view [data-sr-runnow]");
      await settle(pg);
      const z = await measure(pg);
      say(
        !!z.zero &&
          z.zero.h <= 24 &&
          z.zero.ws === "nowrap" &&
          z.zero.details &&
          /^No new person: the 10 people this run read are already in this search\./.test(z.zero.t) &&
          /rgba\(0, 0, 0, 0\)|transparent/.test(z.zero.bg),
        `D4 ${Z} a run that kept nobody: ONE quiet line above the table with "Details"`,
        z.zero
      );
      await shot(pg, `${mode}-kept-nobody-${W(vp)}`);
      if (z.zero && z.zero.details) {
        await pg.click("#view [data-o01sk-details]");
        await pg.waitForTimeout(300);
      }
      const z2 = await measure(pg);
      say(
        z2.panelVis &&
          /10 already in this search \(not paid again\)/.test(z2.panelText) &&
          /call budget/.test(z2.panelText),
        `D4 ${Z} "Details" opens the panel with the run's numbers and its call budget`,
        z2.panelText.slice(0, 300)
      );
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(200);
      /* D6: the default place removed with one click: the next run sends no place, and the choice is kept with the search */
      const x = await pg.locator("[data-crit-line] [data-o01sk-noplace]").count();
      if (x) await pg.click("[data-crit-line] [data-o01sk-noplace]");
      await pg.waitForTimeout(400);
      const kept = await pg.evaluate(
        () =>
          (window.moonshine.O01X && (window.moonshine.O01X.searches || []).some(it => it && it.noPlace === true)) ||
          false
      );
      await pg.click("#view [data-sr-runnow]").catch(() => {});
      await settle(pg);
      const b2 = bodies[bodies.length - 1] || {},
        l2 = (b2.criteria || {}).locations || [],
        f2 = ((b2.criteria || {}).fields || {}).loc;
      say(
        x === 1 && kept && bodies.length >= 3 && !l2.length && !f2,
        `D6 ${Z} one click removes the default place: the next run sends none, and the search keeps noPlace`,
        { x, kept, n: bodies.length, l2, f2 }
      );
      say(!outside.length, `${Z} no address outside this machine was opened`, outside);
      say(!errs.length, `${Z} 0 page errors`, errs);
    } catch (e) {
      say(false, `top ${Z}`, String(e).slice(0, 300));
    }
    await pg.close();
  }
for (const vp of MODES.includes("real") ? SIZES : []) {
  const base = REALB,
    Z = `real ${W(vp)}`;
  const { pg, errs, gets } = await page(vp, base, true);
  try {
    const open = async n => {
      await pg.keyboard.press("Escape").catch(() => {});
      await pg.goto(`${base}?view=o01-searches&chrome=0&nopdl=1`, { waitUntil: "load" });
      await pg.waitForTimeout(900);
      await pg.evaluate(n => {
        const x = [...document.querySelectorAll("#view [data-sr-open]")].find(e => e.innerText.includes(n));
        if (x) x.click();
      }, n);
      await pg.waitForTimeout(1500);
    };
    /* R3a: a fully read search, reloaded, holds every person (it was 60) */
    await open(READ);
    const la = await pg.evaluate(() =>
      ((document.querySelector("#view [data-sr-lines]") || {}).innerText || "").trim()
    );
    say(
      / of 100$/.test(la),
      `R3a ${Z} after a reload a fully read search holds its 100 people (the saved list keeps 60 lines)`,
      la
    );
    await shot(pg, `real-reload-read-search-${W(vp)}`);
    /* R3b: the earlier runs in one order, oldest first; the cut to 20 drops the oldest, and the newest are read */
    const g0 = gets.length;
    await open(PREV);
    await pg.waitForTimeout(800);
    const prev = await pg.evaluate(n => {
        const it = (window.moonshine.O01X.searches || []).find(x => x && x.name === n);
        return it && it.run && it.run.prev ? it.run.prev : null;
      }, PREV),
      got = gets.slice(g0);
    say(
      !!prev &&
        prev.length === 20 &&
        prev[19] === "run-inv-top-n10" &&
        prev[0] === "run-inv-top-m6" &&
        got.includes("run-inv-top-n10") &&
        !got.includes("run-inv-top-m1"),
      `R3b ${Z} earlier runs oldest first: the cut keeps the newest 20 (m6 to n10) and the newest are read`,
      { prev, read: got }
    );
    /* R3c: a run stored before the server counted lines: no number it did not count */
    await open(OLD);
    const zt = await pg.evaluate(() =>
      ((document.querySelector("#view [data-pdl-miss]") || {}).innerText || "").replace(/\s+/g, " ").trim()
    );
    say(
      /^No new person: the 7 people this run read were left out by your keywords and languages\./.test(zt) &&
        !/: \./.test(zt) &&
        !/lines/.test(zt),
      `R3c ${Z} a run of before the server's counts: only the counted 7, no made-up number or empty rule`,
      zt
    );
    say(!errs.length, `${Z} 0 page errors (R3)`, errs);
  } catch (e) {
    say(false, `R3 ${Z}`, String(e).slice(0, 300));
  }
  await pg.close();
}
await b.close();
clearTimeout(kill);
console.log(`exit=${bad}`);
process.exit(bad ? 1 : 0);
