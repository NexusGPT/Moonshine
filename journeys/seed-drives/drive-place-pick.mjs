// Both Location fields: the criteria of a search and New
// need's search step; sample and real mode; 1440x900 and 1280x800. Suggestions (at most 8, the country first, most carried first, accents and
// case), keys and click, Escape, free text, the chip, the criteria the run sends. Every people-search route answers inside the page; any other
// people-search address and every address off this machine is refused; every address carries nopdl=1. SHOTS=<folder> writes the pictures.
import "./lib/env.mjs";
import { sampleScope } from "./lib/scope.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.APP_BASE || "http://localhost:5471/app/ui/index.html",
  REALB = process.env.REAL_BASE || "http://localhost:5472/app/ui/index.html";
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
const settle = async pg => {
  for (let t = 0; t < 100; t++) {
    const v = await pg.evaluate(
      () =>
        !!document.querySelector("#view [data-sr-runnow]") &&
        !document.querySelector("#view [data-rd-line], #view [data-o01sk-reading]") &&
        /of \d/.test((document.querySelector("#view [data-sr-lines]") || {}).innerText || "")
    );
    if (v) break;
    await pg.waitForTimeout(200);
  }
  await pg.waitForTimeout(500);
};
/* what the top of the results shows, measured */

/* the suggestions of the open field, measured */
const sugg = pg =>
  pg.evaluate(() => {
    const L = document.querySelector("[data-o01pk-list]"),
      inp = document.activeElement;
    if (!L || !L.getClientRects().length) return { open: false };
    const r = L.getBoundingClientRect(),
      ir = inp ? inp.getBoundingClientRect() : null,
      cx = r.left + r.width / 2,
      cy = r.top + Math.min(r.height / 2, 30),
      top = document.elementFromPoint(cx, cy);
    return {
      open: true,
      items: [...L.querySelectorAll("[data-o01pk-i]")].map(e => ({
        n: e.querySelector(".o01pk-n").textContent,
        k: e.querySelector(".o01pk-k").textContent,
        on: e.classList.contains("on")
      })),
      under: !!ir && r.top >= ir.bottom - 1 && Math.abs(r.left - ir.left) < 40,
      inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      onTop: !!top && L.contains(top),
      bg: getComputedStyle(L).backgroundColor,
      radius: getComputedStyle(L).borderRadius,
      cut: [...L.querySelectorAll(".o01pk-n")].filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent)
    };
  });
const fold = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const counts = pg =>
  pg.evaluate(() => Object.fromEntries(((window.moonshine.O01PLACES || {}).places || []).map(p => [p[0], p[1]])));
const anchorTop = (pg, sel) =>
  pg.evaluate(s => {
    const e = document.querySelector(s);
    return e ? Math.round(e.getBoundingClientRect().top * 10) / 10 : null;
  }, sel);
const typeIn = async (pg, sel, text) => {
  await pg.click(sel);
  await pg.fill(sel, "");
  await pg.locator(sel).pressSequentially(text, { delay: 30 });
  await pg.waitForTimeout(250);
};

for (const mode of MODES)
  for (const vp of SIZES) {
    const base = mode === "real" ? REALB : BASE,
      Z = `${mode} ${W(vp)}`,
      real = mode === "real";
    /* the Location field of a search's criteria */
    {
      const { pg, errs, outside, bodies } = await page(vp, base, real);
      try {
        await firstRun(pg, real);
        await settle(pg);
        await pg.click("[data-crit-line] [data-cl-tog]").catch(() => {});
        await pg.waitForTimeout(400);
        await pg.click('[data-cl-row="loc"] [data-cl-add="loc"]');
        await pg.waitForTimeout(300);
        const F = '[data-cl-in="loc"]',
          ref = "#view .o01sr-res";
        const t0 = await anchorTop(pg, ref);
        await typeIn(pg, F, "liege");
        const a = await sugg(pg),
          t1 = await anchorTop(pg, ref);
        say(
          a.open &&
            a.items.length >= 2 &&
            a.items[0].n === "Liège, Walloon Region" &&
            a.items[0].k === "Town" &&
            a.items.some(x => x.n === "Liege Metropolitan Area" && x.k === "Metropolitan area"),
          `L2 ${Z} criteria: "liege" suggests "Liège, Walloon Region" (Town) and "Liege Metropolitan Area" (accents and case left aside)`,
          a
        );
        say(
          a.open && !a.cut.length,
          `R2 ${Z} criteria: no place name is cut in the list (it is as wide as its names need)`,
          a.cut
        );
        say(
          a.open && a.under && a.inside && a.onTop && t0 === t1,
          `L5 ${Z} criteria: the suggestions sit under the field, inside the window, above every layer; the page did not move`,
          { under: a.under, inside: a.inside, onTop: a.onTop, t0, t1 }
        );
        await shot(pg, `${mode}-criteria-open-${W(vp)}`);
        await typeIn(pg, F, "bru");
        const b2 = await sugg(pg),
          C = await counts(pg),
          ns = (b2.items || []).map(x => x.n);
        say(
          b2.open &&
            ns.length === 8 &&
            ns.every(n => /(^|[^a-z0-9])bru/.test(fold(n))) &&
            ns.every((n, i) => i === 0 || C[ns[i - 1]] >= C[n]),
          `L2 ${Z} criteria: "bru" gives 8 places at most, the most carried first`,
          ns
        );
        await typeIn(pg, F, "bel");
        const c3 = await sugg(pg);
        say(
          c3.open && c3.items[0] && c3.items[0].n === "Belgium" && c3.items[0].k === "Country",
          `L2 ${Z} criteria: the country Belgium first when it matches`,
          c3.items
        );
        await pg.keyboard.press("Escape");
        await pg.waitForTimeout(250);
        const e4 = await sugg(pg),
          still = await pg.locator(F).count();
        say(!e4.open && still === 1, `L2 ${Z} criteria: Escape closes the suggestions, the field stays`, {
          open: e4.open,
          field: still
        });
        await typeIn(pg, F, "liege");
        await pg.keyboard.press("ArrowDown");
        await pg.keyboard.press("ArrowDown");
        const k5 = await sugg(pg);
        await pg.keyboard.press("Enter");
        await pg.waitForTimeout(500);
        const chips = () =>
          pg.evaluate(() =>
            [...document.querySelectorAll('[data-cl-row="loc"] .o01sr-v:not(.add):not(.in)')].map(e =>
              e.textContent.replace(/\s+/g, " ").trim()
            )
          );
        const ch1 = await chips();
        say(
          k5.items && k5.items[1] && k5.items[1].on && ch1.includes("Liege Metropolitan Area"),
          `L2 L4 ${Z} criteria: arrow keys move, Enter adds the exact name as a chip`,
          { at: (k5.items || []).findIndex(x => x.on), chips: ch1 }
        );
        await typeIn(pg, F, "liege");
        await pg.keyboard.press("ArrowDown");
        await pg.keyboard.press("Enter");
        await pg.waitForTimeout(500);
        const ch2 = await chips();
        say(
          ch2.includes("Liège, Walloon Region") && !ch2.includes("Walloon Region"),
          `L2 L4 ${Z} criteria: a picked name with a comma stays ONE chip, as LinkedIn writes it`,
          ch2
        );
        await typeIn(pg, F, "brussels, brussels");
        {
          const sg = await sugg(pg),
            j = (sg.items || []).findIndex(x => x.n === "Brussels, Brussels Region");
          for (let k = 0; k <= j; k++) await pg.keyboard.press("ArrowDown");
        }
        await pg.keyboard.press("Enter");
        await pg.waitForTimeout(500);
        const chB = await chips();
        say(
          chB.includes("Brussels, Brussels Region") && !chB.includes("Brussels Region"),
          `R2 ${Z} criteria: a picked "Brussels, Brussels Region" gives ONE chip`,
          chB
        );
        await typeIn(pg, F, "Ghent, Mechelen");
        await pg.keyboard.press("Enter");
        await pg.waitForTimeout(500);
        const chG = await chips();
        say(
          chG.includes("Ghent") && chG.includes("Mechelen") && !chG.includes("Ghent, Mechelen"),
          `R2 ${Z} criteria: typed free text "Ghent, Mechelen" still gives two chips`,
          chG
        );
        await typeIn(pg, F, "antw");
        await pg.click("[data-o01pk-list] [data-o01pk-i] >> nth=0");
        await pg.waitForTimeout(500);
        const ch3 = await chips();
        say(ch3.includes("Antwerp Metropolitan Area"), `L2 ${Z} criteria: a click on a suggestion adds it`, ch3);
        await typeIn(pg, F, "Invented Hamlet");
        const f6 = await sugg(pg);
        await pg.keyboard.press("Enter");
        await pg.waitForTimeout(500);
        const ch4 = await chips();
        say(
          !f6.open && ch4.includes("Invented Hamlet"),
          `L2 L4 ${Z} criteria: free text is still added as typed (no suggestion for it)`,
          { open: f6.open, chips: ch4 }
        );
        await shot(pg, `${mode}-criteria-chips-${W(vp)}`);
        await pg.keyboard.press("Escape").catch(() => {});
        await pg.waitForTimeout(300);
        await pg.click("#view [data-sr-runnow]").catch(() => {});
        await settle(pg);
        const b = bodies[bodies.length - 1] || {},
          locs = (b.criteria || {}).locations || [];
        /* a place goes to the people search as a value of its own list (window.O01LISTS.loc): a chip the list holds is sent as the list writes it,
         a chip it does not hold (a free text, a name of the picker the list does not carry) is left out of the run and named on the search's page */
        const L3 = await pg.evaluate(cs => {
          const out = window.moonshine.O01LISTOUT ? window.moonshine.O01LISTOUT([{ id: "loc", inc: cs }]) : null,
            vs = ((window.O01LISTS || {}).loc || {}).values || [];
          const as = c => {
            const l = c.toLowerCase(),
              x =
                vs.find(o => String(o.v).toLowerCase() === l) ||
                vs.find(o =>
                  String(o.v)
                    .toLowerCase()
                    .startsWith(l + " area,")
                );
            return x ? x.v : null;
          };
          return {
            out,
            held: cs.filter(c => !(out || []).includes(c)).map(as),
            named: (document.querySelector("#view [data-not-searched]") || {}).textContent || ""
          };
        }, ch4);
        say(
          bodies.length >= 2 &&
            !!L3.out &&
            L3.out.includes("Invented Hamlet") &&
            L3.out.every(x => !locs.includes(x) && L3.named.includes(x)) &&
            L3.held.every(x => locs.includes(x)),
          `L3 ${Z} criteria: the run sends each chip the people search's list holds as the list writes it, and leaves out each other chip, named on the page`,
          { locs, ...L3 }
        );
        /* no suggestion list for another field */
        await pg.click('[data-cl-row="lang"] [data-cl-add="lang"]').catch(() => {});
        await pg.waitForTimeout(300);
        if (await pg.locator('[data-cl-in="lang"]').count()) await typeIn(pg, '[data-cl-in="lang"]', "bru");
        const o7 = await sugg(pg);
        say(!o7.open, `L2 ${Z} criteria: no suggestion list for another field (Languages)`, o7);
        say(!outside.length, `${Z} no address outside this machine was opened (criteria)`, outside);
        say(!errs.length, `${Z} 0 page errors (criteria)`, errs);
      } catch (e) {
        say(false, `criteria ${Z}`, String(e).slice(0, 300));
      }
      await pg.close();
    }
    /* the Location field of New need's search step (sample mode: the real-mode flow to the search step is not played here, see the hand-over) */
    if (!real) {
      const { pg, errs, outside } = await page(vp, base, real);
      try {
        await pg.goto(`${base}?view=o01-newneed&chrome=0${real ? "" : "&nostore=1"}&nopdl=1`, { waitUntil: "load" });
        await pg.waitForTimeout(900);
        await pg
          .locator(".o01nn-cl[data-s-client]")
          .first()
          .click()
          .catch(() => {});
        await pg.waitForTimeout(300);
        if (await pg.locator(".o01nn-rq[data-s-req]").count()) {
          await pg
            .locator(".o01nn-rq[data-s-req]")
            .first()
            .click()
            .catch(() => {});
          await pg.waitForTimeout(300);
        }
        if (!(await pg.inputValue("[data-s-jd]").catch(() => "x")))
          await pg
            .fill("[data-s-jd]", "Invented planner for an invented company, with planning tools and two languages.")
            .catch(() => {});
        for (let t = 0; t < 3 && !(await pg.locator('[data-s-xadd="location"]').count()); t++) {
          await pg.click("[data-s-next]").catch(() => {});
          await pg.waitForTimeout(700);
        }
        const F = '[data-s-xadd="location"]',
          has = await pg.locator(F).count();
        say(has === 1, `L2 ${Z} New need: the search step shows its Location field`, has);
        const t0 = await anchorTop(pg, '[data-s-row="languages"]');
        await typeIn(pg, F, "liege");
        const a = await sugg(pg),
          t1 = await anchorTop(pg, '[data-s-row="languages"]');
        say(
          a.open &&
            a.items[0] &&
            a.items[0].n === "Liège, Walloon Region" &&
            a.items.some(x => x.n === "Liege Metropolitan Area"),
          `L2 ${Z} New need: "liege" suggests LinkedIn's places`,
          a.items
        );
        say(a.open && !a.cut.length, `R2 ${Z} New need: no place name is cut in the list`, a.cut);
        say(
          a.open && a.under && a.inside && a.onTop && t0 === t1,
          `L5 ${Z} New need: the suggestions sit under the field, inside the window, above every layer; the page did not move`,
          { under: a.under, inside: a.inside, onTop: a.onTop, t0, t1 }
        );
        await shot(pg, `${mode}-newneed-open-${W(vp)}`);
        await pg.keyboard.press("ArrowDown");
        await pg.keyboard.press("Enter");
        await pg.waitForTimeout(500);
        const chips = () =>
          pg.evaluate(() =>
            [...document.querySelectorAll('[data-s-row="location"] .chip')].map(e =>
              e.textContent.replace(/\s+/g, " ").trim()
            )
          );
        const ch = await chips();
        say(
          ch.includes("Liège, Walloon Region"),
          `L2 L4 ${Z} New need: Enter on a suggestion adds the exact name as a chip`,
          ch
        );
        await typeIn(pg, F, "Invented Hamlet");
        await pg.keyboard.press("Enter");
        await pg.waitForTimeout(500);
        const ch2 = await chips();
        say(ch2.includes("Invented Hamlet"), `L2 ${Z} New need: free text is still added as typed`, ch2);
        await shot(pg, `${mode}-newneed-chips-${W(vp)}`);
        say(!outside.length, `${Z} no address outside this machine was opened (New need)`, outside);
        say(!errs.length, `${Z} 0 page errors (New need)`, errs);
      } catch (e) {
        say(false, `New need ${Z}`, String(e).slice(0, 300));
      }
      await pg.close();
    }
  }
await b.close();
clearTimeout(kill);
console.log(`exit=${bad}`);
process.exit(bad ? 1 : 0);
