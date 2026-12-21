// A search keeps its people from run to run. Three runs of one search: run 1 keeps 100, run 2 keeps 54 and holds 12, run 3
// reads only people the search holds (66). Every people-search route (status, count, run, run/:id, stop, person, person/cost, usage) is answered
// inside the page with invented people; every other people-search address and every address that leaves this machine is refused: no paid and
// no outside call. Both sizes (1440x900, 1280x800); MODES=sample,real (APP_BASE the sample front, REAL_BASE the front over the invented
// database). SHOTS=<folder> writes the pictures. JOBS_AT_ONCE=<n> blocks run side by side (default 8). Each line "OK" or "BAD"; then
// "exit=<n bad>" and the RESULT line.
import "./lib/env.mjs";
import { sampleScope } from "./lib/scope.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.APP_BASE || "http://localhost:5319/app/ui/index.html",
  REALB = process.env.REAL_BASE || "http://localhost:5320/app/ui/index.html";
if (/:4000\//.test(REALB)) {
  console.log("REAL_BASE points at port 4000: refused");
  process.exit(2);
}
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 230000);
const SHOTS = process.env.SHOTS || "",
  MODES = (process.env.MODES || "sample,real").split(",");
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 }
];
let bad = 0; /* each block says its lines with its own say (the lanes at the end) */
/* ONLY=evening,K6,F1,F3,F4,F9 runs those blocks only (a debug look); the full run has none */
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean),
  want = k => !ONLY.length || ONLY.includes(k);
const W = vp => vp.width + "x" + vp.height;
const RN = (i, full) => ({
  id: "inv-rn-" + i,
  name: "Invented Driver " + i,
  firstName: "Invented",
  lastName: "Driver " + i,
  headline: "Forklift lead at an invented depot " + i,
  title: full ? "Forklift driver" : null,
  company: full ? "Invented Logistics" : null,
  location: "Ghent, Belgium",
  linkedin: "linkedin.com/in/inv-rn-" + i,
  languages: ["Dutch"],
  summary: "Invented summary.",
  experience: full
    ? [{ title: "Forklift driver", company: "Invented Logistics", from: "2019", to: "", summary: "Invented role." }]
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
  birthYear: null,
  ...(full && i >= 100 && i < 105 ? { mismatch: [{ rule: "languages", language: "French" }] } : {})
});
const V = (value, words) => ({ value, words, origin: "said", sure: true, intended_field: null });
/* the three runs of the evening: what the server answers for each start (people, and the counts of people-run.mjs progressOf) */
const RUNS = [
  {
    ids: [0, 100],
    p: {
      read: 150,
      excluded: 0,
      filtered: 3,
      filteredBy: { keywords: 2, languages: 1, words: 0 },
      budgetStop: false,
      calls: 3,
      budget: 6
    }
  },
  {
    ids: [100, 154],
    p: {
      read: 300,
      excluded: 12,
      filtered: 234,
      filteredBy: { keywords: 200, languages: 34, words: 0 },
      budgetStop: false,
      calls: 6,
      budget: 6
    }
  },
  {
    ids: [154, 154],
    p: {
      read: 66,
      excluded: 66,
      filtered: 0,
      filteredBy: { keywords: 0, languages: 0, words: 0 },
      budgetStop: true,
      calls: 6,
      budget: 6
    }
  }
];

/* real mode: the state route answers the invented ideal store (fixtures/empty3-store-ideal.json, as drive-need-search.mjs does) with one more
   search of need 1 that never ran; every other /api call answers here (the app server behind the front is never reached) */
const AT = "2026-12-06T09:00:00.000Z",
  KEEP = "Invented keep search",
  KEEP2 = "Invented second search";
const realDocs = () => {
  const d = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "empty3-store-ideal.json"), "utf8"));
  d["x.searches"].d.push({
    name: KEEP2,
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Done",
    need: 1,
    at: AT,
    fields: {
      titles: { inc: ["Reach truck driver"], exc: [], range: null },
      loc: { inc: ["Belgium"], exc: [], range: null }
    }
  });
  d["x.searches"].d.push({
    name: KEEP,
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Done",
    need: 1,
    at: AT,
    fields: {
      titles: { inc: ["Forklift driver"], exc: [], range: null },
      loc: { inc: ["Belgium"], exc: [], range: null }
    }
  });
  return d;
};
const ownerOf = id => {
  const n = +String(id).split("-").pop();
  return n < 100 ? 0 : n < 154 ? 1 : 2;
};
async function page(vp, base, { slow = 0, real = false, personDelay = 0, failStart = -1, firstDelay = 0 } = {}) {
  const pg = await b.newPage({ viewport: vp }),
    errs = [],
    outside = [],
    starts = [],
    goons = [],
    persons = [],
    preqs = [],
    reads = new Map(),
    earlierAsks = [],
    readIds = new Set();
  pg.setDefaultTimeout(6000);
  pg.setDefaultNavigationTimeout(30000);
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
    /* the run's read-out counts through the rows one each 650 ms (screen-searches.js READ_MS, the page's only 650 ms timer): here one each 15 ms,
       so a run of 154 rows ends in seconds; what it counts and shows is the same */
    const si = window.setInterval;
    window.setInterval = (f, ms, ...a) => si(f, ms === 650 ? 15 : ms, ...a);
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
            /* kept as it was */
          }
          return J(200, { ok: true, at: "t1" });
        } /* K10: a reload reads what the page saved */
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
  const rid = k => "run-inv-keep-" + k;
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
      if (/\/runs\/[^/]+$/.test(p)) {
        const k = RUNS.findIndex((_, j) => p.endsWith(rid(j)));
        earlierAsks.push(k);
        return send({
          runId: rid(Math.max(0, k)),
          runs: Array.from({ length: Math.max(0, k) }, (_, j) => rid(k - 1 - j))
        });
      } /* K10: the server's earlier runs of the same search, newest first */
      if (p.endsWith("/person")) {
        const ids = Array.isArray(body.ids) ? body.ids : [body.id],
          bad = ids.filter(x => rid(ownerOf(x)) !== body.runId);
        preqs.push({
          runId: body.runId,
          n: ids.length,
          bad: bad.length,
          contact: body.contact === true,
          ids: ids.slice(0, 3)
        });
        if (personDelay && starts.length === 1) await new Promise(z => setTimeout(z, personDelay));
        if (bad.length) return send({ error: { code: "not-found", message: "this person is not in this run" } }, 404);
        if (body.contact === true)
          return send({
            people: ids.map(id => ({
              ...RN(+String(id).split("-").pop(), true),
              workEmail: "invented.mail." + String(id).split("-").pop() + "@example.test",
              emailConfidence: "high",
              contactAsked: { email: "2026-12-08T00:00:00.000Z", phone: "2026-12-08T00:00:00.000Z" },
              contactAskedAt: "2026-12-08T00:00:00.000Z",
              phoneNumbers: []
            })),
            credits: { record: 0, email: 5, phone: 5 }
          });
        persons.push(ids.length);
        ids.forEach(x => readIds.add(String(x)));
        ids.forEach(x => {
          reads.set(String(x), (reads.get(String(x)) || 0) + 1);
        });
        return send({ people: ids.map(id => RN(+String(id).split("-").pop(), true)), credits: ids.length });
      }
      const answer = (k, people, done) => ({
        runId: rid(k),
        status: done ? "done" : "running",
        progress: {
          taken: RUNS[k].ids[1] - RUNS[k].ids[0],
          total: done ? RUNS[k].ids[1] - RUNS[k].ids[0] : null,
          done,
          pages: 1,
          found: null,
          max: 100,
          ...RUNS[k].p
        },
        people,
        from: 0,
        ranked: true,
        source: "renidly",
        notSearched: [],
        budget: { calls: 6, used: RUNS[k].p.calls },
        ...(RUNS[k].p.budgetStop && done
          ? {
              budgetStop: true,
              reason: "Moonshine stopped after 6 calls: most people read did not hold your keywords or languages"
            }
          : {})
      });
      if (p.endsWith("/stop")) return send({ ...answer(Math.max(0, run), [], true), status: "stopped" });
      if (m === "GET") {
        const k = Math.max(
          0,
          RUNS.findIndex((_, j) => p.endsWith(rid(j)))
        );
        return send(
          answer(
            k,
            Array.from({ length: RUNS[k].ids[1] - RUNS[k].ids[0] }, (_, j) =>
              RN(RUNS[k].ids[0] + j, readIds.has("inv-rn-" + (RUNS[k].ids[0] + j)))
            ),
            true
          )
        );
      } /* a person read is answered full, as the server lays its record over the line */
      if (body.runId) {
        goons.push(body.runId);
        await new Promise(z => setTimeout(z, slow));
        const k = RUNS.findIndex((_, j) => body.runId === rid(j));
        return send(answer(Math.max(0, k), [], true));
      }
      run = Math.min(run + 1, RUNS.length - 1);
      const k = run;
      starts.push({
        k,
        exclude: Array.isArray(body.exclude) ? body.exclude.length : null,
        key: body.key || null,
        at: Date.now()
      });
      await new Promise(z => setTimeout(z, (firstDelay && starts.length === 1 ? firstDelay : 0) || slow || 250));
      if (starts.length - 1 === failStart)
        return send({ error: { code: "unavailable", message: "invented failure of the people search" } }, 503);
      const ps = Array.from({ length: RUNS[k].ids[1] - RUNS[k].ids[0] }, (_, j) => RN(RUNS[k].ids[0] + j));
      return send(answer(k, ps, !slow)); /* slow: the first answer is still running; the page asks again (go-on) */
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
  const scope = "dsk-" + (Date.now() % 1000000) + "-" + Math.random().toString(36).slice(2, 6);
  if (!real) await sampleScope(pg, scope); /* the scope starts with the sample need */
  await pg.goto(
    real ? `${base}?view=o01-searches&chrome=0&nopdl=1` : `${base}?view=o01-search&chrome=0&store=${scope}&nopdl=1`,
    { waitUntil: "load" }
  );
  await pg.waitForTimeout(900);
  return { pg, errs, outside, starts, goons, persons, preqs, reads, earlierAsks, scope };
}
const shot = async (pg, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await pg.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: false });
};
/* real mode: open the stored search that never ran, then Run now (or Confirm and search when its criteria wait for a confirmation) */
const firstRunReal = async pg => {
  await pg.evaluate(name => {
    const x = [...document.querySelectorAll("#view [data-sr-open]")].find(e => e.innerText.includes(name));
    if (x) x.click();
  }, KEEP);
  await pg.waitForTimeout(700);
  if (await pg.locator("#view [data-c-run]").count()) await pg.click("#view [data-c-run]");
  else await pg.click("#view [data-sr-runnow]");
  for (let t = 0; t < 20 && (await pg.locator("#view [data-c-run]").count()); t++) {
    await pg.click("#view [data-c-run]").catch(() => {});
    await pg.waitForTimeout(300);
  }
};
const firstRun = async (pg, real) => {
  if (real) return firstRunReal(pg);
  await pg.fill("[data-s-q]", "Forklift driver in Belgium");
  await pg.locator("[data-s-q]").dispatchEvent("input");
  await pg.waitForTimeout(400);
  await pg.click(".o01bx [data-s-run]");
  for (let t = 0; t < 40 && !(await pg.locator("[data-s-go]").count()); t++) await pg.waitForTimeout(250);
  await pg.waitForTimeout(700);
  await pg.click("[data-s-go]");
  if (await pg.locator("[data-s-gook]").count()) await pg.click("[data-s-gook]");
};
/* held: the people of the search's table under the tab All, drawn or not (window.moonshine.O01SRT.all(): the list in the list and the group
   "Out of the list" folded under it). The foot "Lines a to b of N" counts, once scrolled, only the lines in the list: the sample need's
   must-haves fold the people read in full into "Out of the list", so the foot is no count of the people a search holds. */
const state = pg =>
  pg.evaluate(() => {
    const t = s => ((document.querySelector("#view " + s) || {}).innerText || "").replace(/\s+/g, " ").trim();
    return {
      held:
        document.querySelector("#view .o01tb.ppl") && window.moonshine.O01SRT
          ? window.moonshine.O01SRT.all().length
          : 0,
      out: t("[data-out-group]"),
      lines: t("[data-sr-lines]"),
      done: t("[data-run-done]"),
      rd: t("[data-rd-end]"),
      rdOn: !!document.querySelector("#view [data-rd-line]"),
      miss: t("[data-pdl-miss]"),
      counts: t("[data-o01sk-counts]"),
      nm: t("[data-o01sk-nm]"),
      runnow: !!document.querySelector("#view [data-sr-runnow]"),
      rows: [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].map(e =>
        e.innerText.replace(/\s+/g, " ").trim().slice(0, 40)
      )
    };
  });
/* waits until the run is over: Run now is back and no reading round is going */
const settle = async pg => {
  for (let t = 0; t < 600; t++) {
    const s = await state(pg);
    if (s.runnow && !s.rdOn && s.lines) break;
    await pg.waitForTimeout(200);
  }
  await pg.waitForTimeout(500);
  return state(pg);
};

const JOBS = []; /* one async block per check group, mode and size: (say, log) => ...; run at the end */
for (const mode of MODES)
  for (const vp of SIZES) {
    const base = mode === "real" ? REALB : BASE,
      Z = `${mode} ${W(vp)}`;
    /* "evening": three runs of one search */
    if (want("evening"))
      JOBS.push(async (say, log) => {
        const { pg, errs, outside, starts, persons, earlierAsks, scope } = await page(vp, base, {
          real: mode === "real"
        });
        try {
          await firstRun(pg, mode === "real");
          const s1 = await settle(pg);
          say(starts.length === 1 && s1.held === 100, `K1 ${Z} run 1 keeps 100`, {
            s1: { ...s1, rows: s1.rows.length },
            starts
          });
          await pg.click("#view [data-sr-runnow]");
          const s2 = await settle(pg);
          say(
            starts.length === 2 && starts[1].exclude === 100 && s2.held === 154,
            `K1 K2 ${Z} run 2 is sent the 100 people the search holds and adds 54: 154 in the list`,
            { held: s2.held, lines: s2.lines, out: s2.out, starts }
          );
          say(
            /154 lines? read|300 lines read/.test(s2.counts) &&
              /54 new people kept/.test(s2.counts) &&
              /12 already in this search/.test(s2.counts) &&
              /234 left out by the filter \(200 keywords, 34 languages\)/.test(s2.counts),
            `K3 ${Z} run 2's numbers on the page: lines read, new kept, already in this search, left out by rule`,
            s2.counts
          );
          await shot(pg, `${mode}-after-run2-${W(vp)}`);
          await pg.click("#view [data-sr-runnow]");
          const s3 = await settle(pg);
          say(
            starts.length === 3 && starts[2].exclude === 154,
            `K2 ${Z} run 3 is sent the 154 people this search holds (no other search's)`,
            starts.map(x => x.exclude)
          );
          say(s3.held === 154, `K1 ${Z} after run 3 (only held people) the list still shows 154 people`, {
            held: s3.held,
            lines: s3.lines,
            out: s3.out
          });
          say(
            /^No new person: the 66 people this run read are already in this search\./.test(s3.miss) &&
              !/found nobody/.test(s3.miss),
            `K5 ${Z} run 3's sentence: "No new person: the 66 people this run read are already in this search."`,
            s3.miss
          );
          say(
            /Moonshine stopped after 6 calls, before 'Take at most' \(100\)/.test(s3.miss),
            `K5 ${Z} run 3 stopped on its call budget: how many calls and what to do`,
            s3.miss
          );
          say(!s3.done, `K4b ${Z} a run that kept nobody writes no "0 people read" in the head`, { done: s3.done });
          say(
            !(s3.done && /read and scored/.test(s3.rd)),
            `K4 ${Z} one count in the head: no "read and scored" of an earlier round beside the new run's count`,
            { done: s3.done, rd: s3.rd }
          );
          say(
            /stopped on its call budget \(6 of 6 calls\)/.test(s3.counts) &&
              /66 already in this search/.test(s3.counts),
            `K3 ${Z} run 3's numbers: 66 already in this search, stopped on its call budget`,
            s3.counts
          );
          await shot(pg, `${mode}-after-run3-${W(vp)}`);
          /* K7: five people of run 2 whose full record misses a required language */
          say(/^5 not matching$/.test(s3.nm), `K7 ${Z} the chip "5 not matching" in the People bar`, s3.nm);
          const order = await pg.evaluate(() => {
            const seg = document.querySelector("#view [data-sr-filters]");
            const kids = seg
              ? [...seg.querySelectorAll("button")].map(e => e.innerText.replace(/\s+/g, " ").trim())
              : [];
            return kids;
          });
          const iNeed = order.findIndex(x => /^In the need/.test(x)),
            iOut = order.findIndex(x => /^Out\b/.test(x)),
            iNm = order.findIndex(x => /not matching$/.test(x));
          say(
            iNeed >= 0 && iOut === iNeed + 1 && iNm === iOut + 1,
            `K7 ${Z} the chip stands right after the tabs (All, New, In the need, Out)`,
            order
          );
          /* the list draws a window of its rows: scroll every scrolling box around it to the end, then read the last rows drawn; the rows keep
         their order while a round of full records still reads, and take the new order at its end: read again for up to 20 s */
          let s3e = null,
            last5 = false;
          for (let t = 0; t < 40 && !last5; t++) {
            await pg.evaluate(() => {
              let e = document.querySelector("#view .o01tb.ppl");
              while (e) {
                if (e.scrollHeight > e.clientHeight + 2) e.scrollTop = e.scrollHeight;
                e = e.parentElement;
              }
              window.scrollTo(0, document.body.scrollHeight);
            });
            await pg.waitForTimeout(500);
            s3e = await state(pg);
            last5 = s3e.rows.slice(-5).every(r => /Invented Driver 10[0-4](?!\d)/.test(r));
          }
          say(last5, `K7 ${Z} the people not matching are ranked after the others`, s3e.rows.slice(-6));
          if (await pg.locator("#view [data-o01sk-nm]").count()) {
            await pg.click("#view [data-o01sk-nm]");
            await pg.waitForTimeout(400);
          }
          const s4 = await state(pg);
          say(
            s4.rows.length === 5 && s4.rows.every(r => /Invented Driver 10[0-4](?!\d)/.test(r)),
            `K7 ${Z} a click on the chip shows the 5 alone`,
            s4.rows
          );
          await shot(pg, `${mode}-not-matching-${W(vp)}`);
          /* K10: the page is reloaded after run 3; the search is saved as a page of before this change saved it (no run.prev), so the earlier runs
         can only come from the server's GET people-search/runs/:id of the latest run */
          if (await pg.locator("#view [data-o01sk-nm].on").count()) await pg.click("#view [data-o01sk-nm]");
          const prevKept = await pg.evaluate(async () => {
            const X = window.moonshine.O01X;
            let n = 0;
            (X.searches || []).forEach(it => {
              if (it && it.run && Array.isArray(it.run.prev)) {
                n += it.run.prev.length;
                delete it.run.prev;
              }
            });
            X.save("searches");
            if (window.moonshine.AppStore && window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
            return n;
          });
          const nP = persons.length,
            nS = starts.length,
            nE = earlierAsks.length;
          await pg.goto(
            mode === "real"
              ? `${base}?view=o01-searches&chrome=0&nopdl=1`
              : `${base}?view=o01-searches&chrome=0&store=${scope}&nopdl=1`,
            { waitUntil: "load" }
          );
          await pg.waitForTimeout(900);
          await pg.evaluate(
            name => {
              const x = [...document.querySelectorAll("#view [data-sr-open]")].find(e => e.innerText.includes(name));
              if (x) x.click();
            },
            mode === "real" ? KEEP : "Forklift driver in Belgium"
          );
          let s5 = await state(pg);
          for (let t = 0; t < 60 && s5.held !== 154; t++) {
            await pg.waitForTimeout(200);
            s5 = await state(pg);
          }
          await pg.waitForTimeout(800);
          s5 = await state(pg);
          say(
            prevKept === 2,
            `K10 ${Z} before the reload the page had kept 2 earlier runs; they are taken out of the saved search (a search saved before this change)`,
            prevKept
          );
          say(
            s5.held === 154,
            `K10 ${Z} after a reload the search whose latest run kept nobody shows its 154 people again`,
            { held: s5.held, lines: s5.lines, out: s5.out }
          );
          say(
            earlierAsks.length > nE && earlierAsks.slice(nE).every(k => k === 2),
            `K10 ${Z} the page asked the server for the earlier runs of the latest run`,
            earlierAsks
          );
          say(
            persons.length === nP && starts.length === nS,
            `K10 ${Z} no new paid call: no full record asked, no run started after the reload`,
            { persons: persons.length - nP, starts: starts.length - nS }
          );
          say(
            /^No new person: the 66 people this run read are already in this search\./.test(s5.miss),
            `K10 K5 ${Z} after the reload the sentence of run 3 stays`,
            s5.miss
          );
          await shot(pg, `${mode}-after-reload-${W(vp)}`);
          say(!outside.length, `${Z} no address outside this machine was opened`, outside);
          say(!errs.length, `${Z} 0 page errors (evening)`, errs);
          log(`INFO ${Z} person reads: ${persons.length} calls, ${persons.reduce((a, x) => a + x, 0)} people`);
        } catch (e) {
          say(false, `evening ${Z}`, String(e).slice(0, 300));
        }
        await pg.close();
      });
    /* K6: a double click on Run now, and a click during a run, start one run */
    if (want("K6"))
      JOBS.push(async (say, log) => {
        const { pg, errs, starts, goons } = await page(vp, base, { slow: 1500, real: mode === "real" });
        try {
          await firstRun(pg, mode === "real");
          for (let t = 0; t < 60 && !starts.length; t++) await pg.waitForTimeout(100);
          for (let t = 0; t < 60 && !goons.length; t++)
            await pg.waitForTimeout(100); /* the first answer came (still running): the page asks again */
          await pg.waitForTimeout(200);
          const n0 = starts.length;
          const btn = await pg.evaluate(() => {
            const x = document.querySelector("#view [data-sr-runnow]");
            if (x) x.click();
            return !!x;
          });
          await pg.waitForTimeout(2600);
          say(
            n0 === 1 && starts.length === 1,
            `K6 ${Z} a click during a run starts nothing more (button there: ${btn})`,
            { n0, starts: starts.length, goons: goons.length }
          );
          await settle(pg);
          const n1 = starts.length;
          await pg.dblclick("#view [data-sr-runnow]");
          await pg.waitForTimeout(4000);
          say(starts.length - n1 === 1, `K6 ${Z} a double click on Run now starts one run`, {
            before: n1,
            after: starts.length
          });
          say(!errs.length, `${Z} 0 page errors (K6)`, errs);
        } catch (e) {
          say(false, `K6 ${Z}`, String(e).slice(0, 300));
        }
        await pg.close();
      });
  }
const openByName = async (pg, name) => {
  await pg.evaluate(n => {
    const x = [...document.querySelectorAll("#view [data-sr-open]")].find(e => e.innerText.includes(n));
    if (x) x.click();
  }, name);
  await pg.waitForTimeout(600);
};
/* back to the list of searches: the crumb when drawn (chrome=0 draws none), else Escape (the page's own back key) */
const toList = async pg => {
  const c = await pg.locator("[data-sr-back]").count();
  if (c)
    await pg
      .locator("[data-sr-back]")
      .first()
      .click()
      .catch(() => {});
  else await pg.keyboard.press("Escape");
  await pg.waitForTimeout(400);
};
const startOpen = async pg => {
  if (await pg.locator("#view [data-c-run]").count()) await pg.click("#view [data-c-run]");
  else await pg.click("#view [data-sr-runnow]");
};
for (const mode of MODES)
  for (const vp of SIZES) {
    const base = mode === "real" ? REALB : BASE,
      Z = `${mode} ${W(vp)}`;
    /* F1: run 2 starts while run 1's round of full records is still reading; every person is then read with the run that found it */
    if (want("F1"))
      JOBS.push(async (say, log) => {
        const { pg, errs, preqs, reads } = await page(vp, base, { real: mode === "real", personDelay: 2500 });
        try {
          await firstRun(pg, mode === "real");
          for (let t = 0; t < 60 && (await state(pg)).held !== 100; t++) await pg.waitForTimeout(150);
          await pg.waitForTimeout(400);
          await pg.click("#view [data-sr-runnow]");
          const s2 = await settle(pg);
          await pg.waitForTimeout(3000);
          const bad = preqs.filter(x => x.bad),
            early = preqs.filter(x => x.runId === "run-inv-keep-0").length;
          for (let t = 0; t < 60 && reads.size < 154; t++) await pg.waitForTimeout(250);
          const twice = [...reads].filter(([, n]) => n > 1).length;
          say(
            !bad.length && reads.size === 154 && !twice,
            `F1 ${Z} after run 2 every full record is asked with the run that found the person (run 1's people with run 1's id): 154 read, none twice`,
            { bad: bad.slice(0, 3), nBad: bad.length, run1Asks: early, read: reads.size, twice }
          );
          if (mode === "real") {
            await pg.fill("#view [data-sr-find]", "Invented Driver 50");
            await pg.locator("#view [data-sr-find]").dispatchEvent("input");
            await pg.waitForTimeout(500);
            await pg.evaluate(() => {
              const r = [...document.querySelectorAll("#view .o01tb.ppl [data-sr-person]")].find(e =>
                /Invented Driver 50(?!\d)/.test(e.innerText)
              );
              if (r) r.click();
            });
            await pg.waitForTimeout(700);
            const n0 = preqs.length;
            if (await pg.locator("[data-rn-ask]").count()) await pg.locator("[data-rn-ask]").first().click();
            await pg.waitForTimeout(400);
            if (await pg.locator("[data-rn-pgo]").count()) await pg.locator("[data-rn-pgo]").first().click();
            await pg.waitForTimeout(1500);
            const ask = preqs.slice(n0).find(x => x.contact),
              txt = await pg.evaluate(() => (document.querySelector("#view") || {}).innerText || "");
            say(
              !!ask && ask.runId === "run-inv-keep-0" && !ask.bad && /invented\.mail\.50@example\.test/.test(txt),
              `F1 ${Z} "Get full info" on a run 1 person after run 2: asked with run 1's id, the record shows`,
              { ask, mail: /invented\.mail\.50/.test(txt) }
            );
            await shot(pg, `${mode}-F1-full-info-${W(vp)}`);
          }
          say(!errs.length, `${Z} 0 page errors (F1)`, errs);
        } catch (e) {
          say(false, `F1 ${Z}`, String(e).slice(0, 300));
        }
        await pg.close();
      });
    /* F3: an error at a new run of a search that holds people keeps the list; the error stands above it */
    if (want("F3"))
      JOBS.push(async (say, log) => {
        const { pg, errs } = await page(vp, base, { real: mode === "real", failStart: 1 });
        try {
          await firstRun(pg, mode === "real");
          await settle(pg);
          await pg.click("#view [data-sr-runnow]");
          const s3 = await settle(pg);
          const above = await pg.evaluate(() => {
            const e = document.querySelector("#view [data-pdl-miss]"),
              t = document.querySelector("#view .o01tb.ppl");
            return !!(e && t && e.getBoundingClientRect().top < t.getBoundingClientRect().top);
          });
          say(
            s3.held === 100 && /invented failure of the people search/.test(s3.miss) && above,
            `F3 ${Z} an error at run 2 keeps the 100 people and shows the error above the list`,
            { held: s3.held, lines: s3.lines, miss: s3.miss, above }
          );
          await shot(pg, `${mode}-F3-error-${W(vp)}`);
          say(!errs.length, `${Z} 0 page errors (F3)`, errs);
        } catch (e) {
          say(false, `F3 ${Z}`, String(e).slice(0, 300));
        }
        await pg.close();
      });
    if (mode !== "real") continue; /* F4 and F9 need two stored searches: real mode */
    /* F4: search B starts while search A waits for its first answer: A keeps its run, its people and, once done, Run now */
    if (want("F4"))
      JOBS.push(async (say, log) => {
        const { pg, errs, starts } = await page(vp, base, { real: true, firstDelay: 2500 });
        try {
          await openByName(pg, KEEP);
          await startOpen(pg);
          await pg.waitForTimeout(300);
          await toList(pg);
          await pg.waitForTimeout(500);
          await openByName(pg, KEEP2);
          await startOpen(pg);
          await pg.waitForTimeout(4500);
          await toList(pg);
          await pg.waitForTimeout(500);
          await openByName(pg, KEEP);
          const sA = await settle(pg);
          const names = await pg.evaluate(() => (document.querySelector("#view h1") || {}).innerText || "");
          const btn = await pg.evaluate(() => ({
            runnow: !!document.querySelector("#view [data-sr-runnow]"),
            going: !!document.querySelector("#view [data-o01sk-going]")
          }));
          say(
            starts.length === 2 && btn.runnow && !btn.going && sA.held === 100,
            `F4 ${Z} A started, then B: A lists its 100 people and shows Run now, not B's Stop`,
            { starts: starts.map(x => x.k), btn, held: sA.held, lines: sA.lines, open: names }
          );
          await shot(pg, `${mode}-F4-search-A-${W(vp)}`);
          say(!errs.length, `${Z} 0 page errors (F4)`, errs);
        } catch (e) {
          say(false, `F4 ${Z}`, String(e).slice(0, 300));
        }
        await pg.close();
      });
    /* F9: a double click on "Confirm and search" starts one run */
    if (want("F9"))
      JOBS.push(async (say, log) => {
        const { pg, errs, starts } = await page(vp, base, { real: true, slow: 1500 });
        try {
          await openByName(pg, KEEP);
          const conf = await pg.locator("#view [data-c-run]").count();
          if (conf) await pg.dblclick("#view [data-c-run]");
          else await pg.dblclick("#view [data-sr-runnow]");
          await pg.waitForTimeout(3500);
          say(
            starts.length === 1,
            `F9 ${Z} a double click on ${conf ? "Confirm and search" : "Run now"} starts one run`,
            { starts: starts.length, conf }
          );
          say(!errs.length, `${Z} 0 page errors (F9)`, errs);
        } catch (e) {
          say(false, `F9 ${Z}`, String(e).slice(0, 300));
        }
        await pg.close();
      });
  }
/* the blocks run side by side, JOBS_AT_ONCE at a time, each on its own page (its own scope in sample mode, its own answered store in real
   mode); each block's lines are printed together when it ends */
const AT_ONCE = Math.max(1, Math.min(10, Number(process.env.JOBS_AT_ONCE || 8)));
{
  let next = 0;
  const lane = async () => {
    while (next < JOBS.length) {
      const j = JOBS[next++],
        out = [];
      const say = (ok, l, x) => {
        if (!ok) bad++;
        out.push((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 700)));
      };
      try {
        await j(say, s => out.push(s));
      } catch (e) {
        say(false, "a block stopped", String(e).slice(0, 300));
      }
      console.log(out.join("\n"));
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, lane));
}
await b.close();
clearTimeout(kill);
console.log(`exit=${bad}`);
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
process.exit(bad ? 1 : 0);
