// The window (screen.js) says which
// profiles cannot start the search and which parts it does not use; "Use this search" then "Run the search" starts POST /api/v3/similar/run and
// reads GET similar/run/:id until done, the people joining the list; not available: the route's reason, and no people search; a search opened again
// reads the same run by its id; a run the server no longer knows says so. Every /api route is answered inside the page (the similar routes in the
// shapes of server/app/routes/v3/similar.test.mjs, invented people); a request to another host is aborted and counted; every address carries
// nopdl=1. Two modes: sample (SAMPLE_BASE) and real (REAL_BASE, the store answered from fixtures/empty3-store-ideal.json). SIZES=1440x900,1280x800
// MODES=sample,real SHOTS=<folder>. Each line OK or BAD; the last line exit=<n bad>.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const SAMPLE = process.env.SAMPLE_BASE || "http://localhost:5481/app/ui/index.html",
  REALB = process.env.REAL_BASE || "http://localhost:5482/app/ui/index.html";
if (/:4000\//.test(REALB)) {
  console.log("REAL_BASE points at port 4000: refused");
  process.exit(2);
}
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const MODES = (process.env.MODES || "sample,real").split(",");
const SHOTS = process.env.SHOTS || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 900000);
const b = await chromium.launch({ headless: true });
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500)));
};
const clone = v => JSON.parse(JSON.stringify(v));
const IDEAL = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "empty3-store-ideal.json"), "utf8")),
  ME = { userId: "u-test", email: "invented.reader@example.test" };
const GOOD = "https://www.linkedin.com/in/invented-similar-seed",
  REFUSED = "https://www.linkedin.com/in/invented-refused-seed";
const RESUME = "INVENTED RESUME of an invented planner. Invented text made by the test.";
const P = (i, level) => ({
  id: "U-INV-" + i,
  name: "Invented Similar " + i,
  title: "Invented planner",
  company: "Invented Works",
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/inv-similar-" + i,
  languages: ["Dutch"],
  skills: [],
  experience: [
    { title: "Invented planner", company: "Invented Works", from: "2019", to: "", summary: "Invented role." }
  ],
  education: [],
  years: 6,
  level,
  from: "seed",
  seed: "seed"
});

/* opts: avail (false: the run route answers available false), stored (a similar search kept with a running run: S4), gone (that run answers 404) */
async function open(mode, size, opts = {}) {
  const [w, h] = size,
    ctx = await b.newContext({ viewport: { width: w, height: h } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const S = { est: [], runs: [], gets: [], ps: [], errs: [], DOCS: clone(IDEAL), SDOCS: {}, polls: 0 };
  /* sample mode: the store starts with the documents the app holds (the sample need and its searches), read once through the session */
  if (mode === "sample") {
    const r = await ctx.request.get(new URL(SAMPLE).origin + "/api/v3/state");
    S.SDOCS = r.ok() ? (await r.json()).docs || {} : {};
  }
  if (opts.stored)
    S.DOCS["x.searches"].d.push({
      name: "Invented similar search",
      src: "LinkedIn",
      ic: "search",
      sched: "Once",
      found: 0,
      fresh: 0,
      state: "Running",
      need: 1,
      at: "2026-12-08T05:00:00.000Z",
      way: "similar",
      fields: {},
      max: 100,
      ok: { at: "2026-12-08T05:00:00.000Z", by: "Invented Reader" },
      sim: { seeds: [{ t: "li", url: GOOD }], parts: {}, depth: 3, max: 100 },
      run: { id: "run-inv-sim-kept", kind: "similar", status: "running", taken: 0, total: null, running: true }
    });
  if (opts.parts)
    S.DOCS["x.searches"].d.push({
      name: "Invented filtered similar search",
      src: "LinkedIn",
      ic: "search",
      sched: "Once",
      found: 0,
      fresh: 0,
      state: "Done",
      need: 1,
      at: "2026-12-08T05:00:00.000Z",
      way: "similar",
      fields: {},
      max: 100,
      ok: { at: "2026-12-08T05:00:00.000Z", by: "Invented Reader" },
      sim: { seeds: [{ t: "li", url: GOOD }], parts: opts.parts, depth: 3, max: 100 }
    });
  pg.on("pageerror", e => S.errs.push(String(e.message).slice(0, 200)));
  const outside = [];
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await pg.addInitScript(() => {
    window.__appPdlAsk = true;
    window.__appPdlCountAsk = true;
    window.__appPdlStatusAsk = true;
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        u = new URL(q.url()),
        p = u.pathname,
        m = q.method(),
        J = (s, v) =>
          r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) }).catch(() => {});
      let body = null;
      try {
        body = JSON.parse(q.postData() || "null");
      } catch (e) {
        body = null;
      }
      if (p === "/api/v3/similar/estimate") {
        S.est.push(body);
        const sd = (body && body.seeds) || [];
        if (sd.some(x => x && x.address === REFUSED))
          return J(400, {
            error: {
              code: "invalid",
              message: "a seed's address is not a LinkedIn profile this search can read",
              field: "seeds"
            }
          });
        return J(200, {
          likely: 12,
          ceiling: 30,
          available: opts.avail !== false,
          ...(opts.avail === false ? { reason: "Live paid calls are switched off on this server (test)" } : {}),
          limits: { depthMin: 1, depthMax: 10, seedsMax: 5, peoplePerCall: 20, maxProfiles: 500 }
        });
      }
      if (p === "/api/v3/similar/run" && m === "POST") {
        S.runs.push(body);
        if (opts.avail === false)
          return J(200, { available: false, reason: "Live paid calls are switched off on this server (test)" });
        return J(200, {
          runId: "run-inv-sim-1",
          need: body && body.need,
          status: "running",
          available: true,
          progress: { credits: 0, kept: 0 },
          people: [],
          from: 0
        });
      }
      if (/^\/api\/v3\/similar\/run\/[^/]+$/.test(p)) {
        const id = p.split("/").pop(),
          from = +u.searchParams.get("from") || 0;
        S.gets.push({ id, from });
        if (opts.gone && id === "run-inv-sim-kept")
          return J(404, { error: { code: "not-found", message: "this run is not known on this server" } });
        S.polls++;
        const done = S.polls >= 2,
          all = done ? [P(1, 1), P(2, 1), P(3, 2)] : [P(1, 1), P(2, 1)];
        return J(200, {
          runId: id,
          need: "need",
          status: done ? "done" : "running",
          available: true,
          progress: { credits: done ? 12 : 6, kept: all.length },
          people: all.slice(from),
          from,
          total: all.length,
          levels: [],
          credits: { similar: 3, enrich: 8, resolve: 1, total: 12 },
          stopped: done ? "depth" : null,
          ceiling: 30,
          seedsFailed: 0
        });
      }
      if (p.startsWith("/api/v3/people-search")) {
        S.ps.push(m + " " + p);
        if (p.endsWith("/status"))
          return J(200, { source: "renidly", live: true, switchedOn: true, hasKey: true, cap: null, page: 50 });
        return J(503, { error: { code: "unavailable", message: "the people search is not reached in this test" } });
      }
      if (p === "/api/v3/autocomplete") return J(200, { fields: [] });
      if (p.startsWith("/api/v3/state/") && m === "PUT") {
        const k = decodeURIComponent(p.slice("/api/v3/state/".length));
        if (body && body.value) (mode === "sample" ? S.SDOCS : S.DOCS)[k] = body.value;
        return J(200, { ok: true, at: "t1" });
      }
      if (mode === "sample" && p === "/api/v3/state" && m === "GET") return J(200, { docs: S.SDOCS, at: {}, me: ME });
      if (mode === "sample") return J(503, { error: { code: "unavailable", message: "sample test: no server" } });
      if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/state" && m === "GET") return J(200, { docs: S.DOCS, at: {}, me: ME });
      if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/crm" || p.startsWith("/api/v3/crm/"))
        return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
      if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
    }
  );
  return { pg, ctx, S, outside, base: mode === "sample" ? SAMPLE : REALB };
}
const WS = "#view .o01sheet.w-similar";
const shot = async (pg, name) => {
  if (!SHOTS) return;
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: path.join(SHOTS, name + ".png") });
};
const toWindow = async T => {
  await T.pg.goto(`${T.base}?view=o01-need&tab=searches&nopdl=1`, { waitUntil: "load" });
  await T.pg.waitForSelector('[data-tp="searches"] [data-s-way="similar"]');
  await T.pg.waitForTimeout(300);
  await T.pg.click('[data-tp="searches"] [data-s-way="similar"]');
  await T.pg.waitForSelector(WS);
  await T.pg.waitForTimeout(300);
  for (let i = 0; i < 6 && (await T.pg.$(WS + " [data-sp-unseed]")); i++) {
    await T.pg.click(WS + " [data-sp-unseed]");
    await T.pg.waitForTimeout(120);
  }
};
const addLi = async (T, url) => {
  await T.pg.fill(WS + " [data-s-pq]", url);
  await T.pg.press(WS + " [data-s-pq]", "Enter");
  await T.pg.waitForTimeout(700);
};
const win = pg =>
  pg.evaluate(W0 => {
    const q = s => document.querySelector(s),
      t = s => {
        const e = q(s);
        return e ? e.innerText.replace(/\s+/g, " ").trim() : "";
      };
    return {
      why: [...document.querySelectorAll(W0 + " [data-o01sw-why]")].map(e => e.innerText.replace(/\s+/g, " ").trim()),
      use: !!q(W0 + " footer [data-s-run]") && !q(W0 + " footer [data-s-run]").disabled,
      notused: t(W0 + " [data-o01sw-notused]"),
      cost: t(W0 + " [data-sp-cost]")
    };
  }, WS);
const useAndRun = async T => {
  await T.pg.click(WS + " footer [data-s-run]");
  await T.pg.waitForTimeout(600);
  const go = await T.pg.$("#view [data-s-read] [data-s-go]");
  if (go) {
    await go.click();
    await T.pg.waitForTimeout(500);
  }
  if (await T.pg.locator("#view [data-s-gook]").count()) {
    await T.pg.click("#view [data-s-gook]");
  }
};
const list = pg =>
  pg.evaluate(() => ({
    rows: [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")]
      .map(e => (e.innerText.match(/Invented Similar \d+/) || [""])[0])
      .filter(Boolean),
    miss: ((document.querySelector("#view [data-pdl-miss]") || {}).innerText || "").replace(/\s+/g, " ").trim(),
    runnow: !!document.querySelector("#view [data-sr-runnow]")
  }));

for (const mode of MODES)
  for (const size of SIZES) {
    const Z = `${mode} ${size.join("x")}`;
    /* S3, S2: the window, then S1: the run */
    {
      const T = await open(mode, size);
      try {
        await toWindow(T);
        await T.pg.setInputFiles(WS + " [data-sp-file]", {
          name: "invented-resume.txt",
          mimeType: "text/plain",
          buffer: Buffer.from(RESUME)
        });
        await T.pg.waitForTimeout(900);
        const w1 = await win(T.pg);
        say(
          w1.why.some(x => /A resume cannot start the similar search/.test(x)) && !w1.use,
          `S3 ${Z} a resume alone: the window says it cannot start the search, and "Use this search" is off`,
          w1
        );
        await addLi(T, REFUSED);
        await T.pg.waitForTimeout(600);
        const w2 = await win(T.pg);
        say(
          w2.why.some(x => /The server refused this address/.test(x)) && !w2.use,
          `S3 ${Z} an address the server refuses (400): said under it, "Use this search" stays off`,
          w2
        );
        await shot(T.pg, `${mode}-window-unusable-${size.join("x")}`);
        await T.pg.click(WS + ' [data-sp-seed="li"] [data-sp-unseed]').catch(() => {});
        await T.pg.waitForTimeout(300);
        await addLi(T, GOOD);
        await T.pg.waitForTimeout(600);
        const w3 = await win(T.pg);
        say(w3.use, `S3 ${Z} one usable profile: "Use this search" is on`, w3);
        say(
          /Keywords, Job titles, Industries and Years are not used by this search/.test(w3.notused),
          `S2 ${Z} the window says which parts this search does not use`,
          w3.notused
        );
        await useAndRun(T);
        for (let t = 0; t < 40 && (await list(T.pg)).rows.length < 3; t++) await T.pg.waitForTimeout(250);
        await T.pg.waitForTimeout(400);
        const l = await list(T.pg);
        const r0 = T.S.runs[0] || {};
        say(
          T.S.runs.length === 1 &&
            Array.isArray(r0.seeds) &&
            r0.seeds.length === 1 &&
            r0.seeds[0].address === GOOD &&
            typeof r0.need === "string" &&
            r0.depth >= 1 &&
            r0.max >= 1 &&
            r0.max <= 500 &&
            !T.S.ps.some(x => /\/run\b/.test(x)),
          `S1 ${Z} "Run the search" starts POST similar/run with the seed's address, the need, the depth and the maximum; no people search`,
          { runs: T.S.runs, ps: T.S.ps }
        );
        say(
          T.S.gets.length >= 2 &&
            l.rows.length === 3 &&
            ["Invented Similar 1", "Invented Similar 2", "Invented Similar 3"].every(n => l.rows.includes(n)),
          `S1 ${Z} the people arrive by GET similar/run/:id, page by page, and fill the search's list`,
          { gets: T.S.gets, rows: l.rows }
        );
        await shot(T.pg, `${mode}-similar-list-${size.join("x")}`);
        say(!T.outside.length && !T.S.errs.length, `${Z} no outside address and no page error (run)`, {
          out: T.outside,
          errs: T.S.errs
        });
      } catch (e) {
        say(false, `run ${Z}`, String(e).slice(0, 300));
      }
      await T.ctx.close();
    }
    /* S5: not available */
    {
      const T = await open(mode, size, { avail: false });
      try {
        await toWindow(T);
        await addLi(T, GOOD);
        await useAndRun(T);
        await T.pg.waitForTimeout(1500);
        const l = await list(T.pg);
        say(
          T.S.runs.length === 1 &&
            /Live paid calls are switched off on this server \(test\)/.test(l.miss) &&
            !T.S.ps.some(x => /\/run\b/.test(x)) &&
            !T.S.gets.length,
          `S5 ${Z} not available: the route's own reason in the error line, and no people search`,
          { miss: l.miss, ps: T.S.ps, runs: T.S.runs.length }
        );
        await shot(T.pg, `${mode}-not-available-${size.join("x")}`);
      } catch (e) {
        say(false, `S5 ${Z}`, String(e).slice(0, 300));
      }
      await T.ctx.close();
    }
    if (mode === "real") {
      const PARTS = {
        loc: { inc: ["Belgium", "Ghent, Flemish Region"], off: false },
        lang: { inc: ["Dutch", "French"], off: false },
        key: { inc: ["Invented keyword"], off: false }
      };
      for (const [name, parts] of [
        ["on", PARTS],
        ["off", { ...PARTS, loc: { ...PARTS.loc, off: true } }]
      ]) {
        const T = await open(mode, size, { parts });
        try {
          await T.pg.goto(`${T.base}?view=o01-searches&chrome=0&nopdl=1`, { waitUntil: "load" });
          await T.pg.waitForTimeout(900);
          await T.pg.evaluate(() => {
            const x = [...document.querySelectorAll("#view [data-sr-open]")].find(e =>
              e.innerText.includes("Invented filtered similar search")
            );
            if (x) x.click();
          });
          await T.pg.waitForTimeout(700);
          if (await T.pg.locator("#view [data-c-run]").count()) await T.pg.click("#view [data-c-run]");
          else await T.pg.click("#view [data-sr-runnow]");
          for (let t = 0; t < 30 && !T.S.runs.length; t++) await T.pg.waitForTimeout(150);
          const f = (T.S.runs[0] || {}).filter || null;
          if (name === "on") {
            say(
              !!f && JSON.stringify(f.countries) === JSON.stringify(["belgium"]),
              `S2 ${Z} (a) a country in Location is sent as filter.countries, in lower case`,
              f
            );
            say(
              !!f && JSON.stringify(f.towns) === JSON.stringify(["Ghent"]),
              `S2 ${Z} (b) a town written "Town, Region" is sent as filter.towns, the part before the comma`,
              f
            );
            say(
              !!f && JSON.stringify(f.languages) === JSON.stringify(["Dutch", "French"]),
              `S2 ${Z} (c) Languages are sent as filter.languages`,
              f
            );
          } else
            say(
              !!f &&
                !("countries" in f) &&
                !("towns" in f) &&
                JSON.stringify(f.languages) === JSON.stringify(["Dutch", "French"]),
              `S2 ${Z} (d) Location switched off in the window sends no place (Languages still sent)`,
              f
            );
        } catch (e) {
          say(false, `S2 filter ${name} ${Z}`, String(e).slice(0, 300));
        }
        await T.ctx.close();
      }
    }
    if (mode !== "real")
      continue; /* S4 needs a stored search with its run: real mode (the store answered from the fixture) */
    for (const gone of [false, true]) {
      const T = await open(mode, size, { stored: true, gone });
      try {
        await T.pg.goto(`${T.base}?view=o01-searches&chrome=0&nopdl=1`, { waitUntil: "load" });
        await T.pg.waitForTimeout(900);
        await T.pg.evaluate(() => {
          const x = [...document.querySelectorAll("#view [data-sr-open]")].find(e =>
            e.innerText.includes("Invented similar search")
          );
          if (x) x.click();
        });
        await T.pg.waitForTimeout(2500);
        const l = await list(T.pg);
        if (!gone)
          say(
            !T.S.runs.length &&
              T.S.gets.some(g => g.id === "run-inv-sim-kept") &&
              l.rows.length === 3 &&
              !T.S.ps.some(x => /\/run\b/.test(x)),
            `S4 ${Z} a search opened again reads the same similar run by its id and never starts a second`,
            { runs: T.S.runs.length, gets: T.S.gets, rows: l.rows }
          );
        else
          say(
            !T.S.runs.length && /no longer known on the server/.test(l.miss) && l.runnow,
            `S4 ${Z} a run the server no longer knows says so, with Run now to start it again`,
            l
          );
        await shot(T.pg, `real-${gone ? "gone" : "resumed"}-${size.join("x")}`);
      } catch (e) {
        say(false, `S4 ${Z}`, String(e).slice(0, 300));
      }
      await T.ctx.close();
    }
  }
await b.close();
clearTimeout(kill);
console.log(`exit=${bad}`);
process.exit(bad ? 1 : 0);
