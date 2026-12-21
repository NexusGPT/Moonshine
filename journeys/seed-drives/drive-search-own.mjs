// of a need in real mode ranks the firm's own people by the measured model (POST /api/v3/copy/match) or by words (today's search).
// Every /api address is answered INSIDE the page (the store with invented needs and searches; the match route with invented people in the
// route's real answer shape, server/app/routes/v3/copy-match.mjs); any address that leaves localhost is refused; no vendor, AI or paid call.
// REAL_BASE: the real-mode front (default http://localhost:5352). OWNFILES=<folder>: screen-searches.js and index.html served from that
// folder (the base commit's), to see each step red. SHOTS=<folder>: pictures. Each part at 1440x900 and 1280x800. Every address carries nopdl=1.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const app = v => (/^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v);
const REAL = app(process.env.REAL_BASE || "http://localhost:5352"),
  SHOTS = process.env.SHOTS || "",
  OWN = process.env.OWNFILES || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 290000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(2) +
      " " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))
  );
};
const clone = v => JSON.parse(JSON.stringify(v));
const IDEAL = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "empty3-store-ideal.json"), "utf8"));
const ME = { userId: "u-test", email: "invented.reader@example.test" };
/* the store: need 1 with an invented job text, a client company and a CRM request; search 3: a new CRM search of need 1 (never run);
   search 4: a CRM search of need 1 stored before this change (its words list, no mode) */
const OLD_LINES = [
  { id: "candidate:9001", name: "Invented Older One", title: "Invented clerk", city: "Ghent", country: "Belgium" },
  { id: "candidate:9002", name: "Invented Older Two", title: "Invented clerk", city: "Ghent", country: "Belgium" }
];
function store() {
  const d = clone(IDEAL);
  const nd = d["x.needs"].d[1];
  Object.assign(nd, {
    jobText: "Invented job text: lead the invented harbour works.",
    clientId: "company:41",
    boId: "opportunity:77"
  });
  d["x.searches"].d.push({
    name: "CRM best",
    src: "CRM",
    ic: "database",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-06T09:00:00.000Z"
  });
  d["x.searches"].d.push({
    name: "CRM older",
    src: "CRM",
    ic: "database",
    sched: "Once",
    found: 2,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-05T09:00:00.000Z",
    blines: clone(OLD_LINES),
    btotal: 2,
    bpage: 1,
    bq: "invented clerk",
    bkind: "candidates",
    ok: { at: "2026-12-05T09:00:00.000Z", by: "Invented Reader" }
  });
  const fp = k => ({
    id: "pdl-inv-f" + k,
    pdl: true,
    name: "Invented Found " + k,
    short: "Invented F" + k,
    initials: "IF",
    headline: "Invented planner",
    current: "Invented planner at Invented Works",
    location: "Ghent, Belgium",
    linkedin: "https://www.linkedin.com/in/invented-found-" + k,
    years_total: 10 + k,
    positions: [{ title: "Invented planner", company: "Invented Works", from: 2014, to: null }],
    languages: [{ name: "French" }],
    skills: ["Invented skill A"],
    education: [],
    summary: "Invented.",
    cm: 1,
    ct: 0,
    score: null,
    computed: false,
    sig: ""
  });
  d["x.searches"].d.push({
    name: "LinkedIn bar",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 5,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-06T08:00:00.000Z",
    ok: { at: "2026-12-06T08:00:00.000Z", by: "Invented Reader" },
    pdlPeople: [1, 2, 3, 4, 5].map(fp),
    pdl: { n: 5, total: 5 },
    run: { id: "run-inv-4", status: "done", taken: 5, total: 5, running: false }
  });
  d["x.searches"].d.push({
    name: "CRM available",
    src: "CRM",
    ic: "database",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-06T07:00:00.000Z",
    bkind: "bench-soon",
    bdays: 30
  });
  d["x.searches"].d.push({
    name: "CRM best then soon",
    src: "CRM",
    ic: "database",
    sched: "Once",
    found: 2,
    fresh: 0,
    state: "Done",
    need: 1,
    at: "2026-12-06T06:00:00.000Z",
    ok: { at: "2026-12-06T06:00:00.000Z", by: "Invented Reader" },
    blines: clone(OLD_LINES),
    btotal: 2,
    bpage: 1,
    bkind: "soon",
    bdays: 20,
    omode: "best",
    omatch: { "candidate:9001": { r: 1, k: ["title_match"], cv: true }, "candidate:9002": { r: 2, k: [], cv: false } },
    oidx: { people: 25031, withCv: 4210 }
  });
  return d;
}
/* the route's answer: the line of copy/people (personLine) + rank, hasCv, reasons */
const person = k => ({
  id: "candidate:" + (100 + k),
  kind: "candidate",
  name: "Invented Match " + k,
  title: "Invented works lead " + k,
  city: "Ghent",
  country: "Belgium",
  doNotContact: k === 3,
  linkedin: null,
  linkedinFrom: null,
  state: { code: 1, label: "Available" },
  skills: ["invented skill"],
  languages: ["Dutch"],
  removedAt: null
});
const answer = (from, count, total, withCv) => ({
  mode: "real",
  available: true,
  tookMs: 12.5,
  building: false,
  indexed: { people: 25031, withCv: 4210, version: "v-inv", builtAt: "2026-12-08T03:00:00.000Z" },
  total,
  people: Array.from({ length: count }, (_, j) => ({
    ...person(from + j),
    rank: j + 1,
    hasCv: withCv || (from + j) % 2 === 0,
    reasons: (from + j) % 3 === 0 ? ["same_company", "title_match", "action_recent"] : ["title_match", "skills_match"]
  })),
  model: { name: "app", trainedOn: "invented" }
});
async function page(size, docs, mode) {
  const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = { pg, ctx, errs: [], calls: [], puts: {}, mode: mode || "ok", outside: [], crmPeople: 0 };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
  if (OWN)
    await pg.route(/\/app\/app\/ui\/(screen-searches\.js|index\.html)(\?|$)/, r => {
      const f = new URL(r.request().url()).pathname.split("/").pop();
      r.fulfill({
        body: fs.readFileSync(path.join(OWN, f), "utf8"),
        contentType: f.endsWith(".html") ? "text/html" : "text/javascript"
      });
    });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      P.outside.push(r.request().url().slice(0, 60));
      r.abort();
    }
  );
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        p = new URL(q.url()).pathname,
        m = q.method(),
        J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
      if (p === "/api/v3/copy/match" && m === "POST") {
        const bd = JSON.parse(q.postData() || "{}");
        P.calls.push(bd);
        if (P.mode === "building" && P.calls.length === 1)
          return J(200, { mode: "real", available: true, building: true, retryAfterMs: 300 });
        if (P.mode === "empty") return J(200, { ...answer(0, 0, 0, false) });
        if (P.mode === "error") return J(500, { error: { code: "internal", message: "invented failure" } });
        const ex = (bd.exceptIds || []).length;
        return J(200, answer(ex, Math.min(50, 120 - ex), 120 - ex, !!bd.withCv));
      }
      if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/state" && m === "GET") return J(200, { docs: P.docs || docs, at: {}, me: ME });
      if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
      if (p.startsWith("/api/v3/state/") && m === "PUT") {
        const k = decodeURIComponent(p.split("/").pop());
        try {
          P.puts[k] = JSON.parse(q.postData()).value;
        } catch (e) {
          P.puts[k] = "NOT JSON";
        }
        return J(200, { ok: true, at: "t1" });
      }
      if (p === "/api/v3/crm") return J(200, { mode: "real", available: true });
      if (p === "/api/v3/crm/people") {
        P.crmPeople++;
        (P.words = P.words || []).push(JSON.parse(q.postData() || "{}"));
        return J(200, { mode: "real", available: true, total: 2, people: clone(OLD_LINES) });
      }
      if (p.startsWith("/api/v3/crm/")) {
        return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      } /* crmPeople: the Words search's own list call */
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
      if (p.startsWith("/api/v3/copy/"))
        return J(200, { mode: "real", available: false, reason: "not reached in this test" });
      if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      if (p.startsWith("/api/v3/ai") || p.startsWith("/api/v3/people-search")) {
        P.outside.push(p);
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      }
      return J(404, { error: { code: "not-found" } });
    }
  );
  return P;
}
const open = async (P, at) => {
  await P.pg.goto(REAL + `?view=o01-searches&state=one&s=${at}&nopdl=1`, { waitUntil: "load" });
  await P.pg.waitForTimeout(1500);
};
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
const shot = async (P, name) => {
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await P.pg.screenshot({ path: path.join(SHOTS, name + ".png") });
  }
};
const tap = async (P, sel) => {
  try {
    await P.pg.click(sel, { timeout: 4000 });
    return true;
  } catch (e) {
    return false;
  }
};
const runIt = async P => {
  const ok = await tap(P, "[data-c-run]");
  await P.pg.waitForTimeout(1200);
  return ok;
};
const view = P =>
  ev(P, () => {
    const q = s => document.querySelector(s),
      t = s => (q(s) || {}).textContent || null;
    const rows = [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")];
    return {
      sw: [...document.querySelectorAll("[data-so-sw] button")].map(
        x => x.textContent.trim() + (x.classList.contains("on") ? "*" : "")
      ),
      cv: !!q("[data-so-cv]"),
      box: !!q("[data-c-q]"),
      rows: rows.length,
      names: rows.slice(0, 4).map(r => ((r.querySelector(".nm .e") || {}).textContent || "").trim()),
      ranks: rows.slice(0, 4).map(r => ((r.querySelector("[data-so-rank]") || {}).textContent || "").trim()),
      reasons:
        rows[0] && rows[0].querySelector("[data-so-reasons]")
          ? [...rows[0].querySelectorAll("[data-so-reason]")].map(x => x.textContent.trim()).join(" · ")
          : null,
      nulls: [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].filter(r =>
        /(^|\s)null(\s|$)/.test(r.innerText)
      ).length,
      noscore: document.querySelectorAll(".o01tb.ppl [data-sr-person] [data-noscore]").length,
      cvchips: document.querySelectorAll(".o01tb.ppl [data-so-cvchip]").length,
      dnc: document.querySelectorAll(".o01tb.ppl [data-dnc]").length,
      matchHead: !!q('.o01tb.ppl [data-col="match"]'),
      from: t("[data-so-from]"),
      foot: t("[data-so-foot]"),
      more: !!q("[data-so-more]"),
      building: !!q("[data-so-building]"),
      fail: t("[data-so-fail]"),
      none: t("[data-so-none]"),
      words: !!q("[data-so-none] [data-so-mode=words]"),
      text: (q("#view") || {}).innerText || ""
    };
  });
const SIZES = [
  [1440, 900],
  [1280, 800]
];
for (const size of SIZES) {
  const Z = size.join("x");
  /* M1 M2 M3 M4 M6: a new CRM search of a need: the switch, Best matches by default; Run: one call with the need's fields; the list in rank order */
  {
    const P = await page(size, store());
    await open(P, 3);
    const v0 = await view(P);
    say(
      v0.sw.join("|") === "Best matches*|Words" && v0.cv && !v0.box,
      `M1 M2 ${Z}: a new CRM search of a need shows "Best matches | Words" with Best matches on, the toggle "Only with a CV", no words box`,
      v0.sw.concat([v0.cv, v0.box])
    );
    await runIt(P);
    await P.pg.waitForSelector("[data-so-foot]", { timeout: 6000 }).catch(() => {});
    await P.pg.waitForTimeout(500);
    const v1 = await view(P),
      c = P.calls[0] || {};
    say(
      P.calls.length === 1 &&
        c.title === "Invented role B" &&
        /invented harbour works/.test(c.text || "") &&
        c.companyId === "company:41" &&
        c.needId === "opportunity:77" &&
        c.kind === "candidate" &&
        c.withCv === false &&
        c.limit === 50 &&
        c.spec &&
        typeof c.spec === "object" &&
        !Array.isArray(c.spec) &&
        !isNaN(Date.parse(c.date)) &&
        P.crmPeople === 0,
      `M3 ${Z}: Run sends ONE call to the match route with the need's title, job text, company, CRM request, kind candidate, withCv false, limit 50, a date and a spec object; no words search`,
      { calls: P.calls.length, c, crm: P.crmPeople }
    );
    say(
      v1.rows === 50 &&
        v1.ranks.join(",") === "1,2,3,4" &&
        v1.names[0] === "Invented Match 0" &&
        v1.matchHead &&
        /Proposed to this client · Same job title words · In touch this year/.test(v1.reasons || "") &&
        v1.cvchips === 25 &&
        v1.dnc >= 1 &&
        !/same_company|title_match|action_recent/.test(v1.text),
      `M4 ${Z}: 50 people in rank order (1 to 4 first), a Match column with reasons in words, a CV chip for the 25 with a CV, the do-not-contact mark; no reason code shown`,
      {
        rows: v1.rows,
        ranks: v1.ranks,
        names: v1.names,
        reasons: v1.reasons,
        cv: v1.cvchips,
        dnc: v1.dnc,
        head: v1.matchHead
      }
    );
    say(
      /^Ranked from 25,031 people in your database$/.test((v1.from || "").trim()) &&
        /50 of 120 best matches/.test(v1.foot || "") &&
        v1.more,
      `M6 M5 ${Z}: "Ranked from 25,031 people in your database"; the foot "50 of 120 best matches" with Show more`,
      { from: v1.from, foot: v1.foot }
    );
    await shot(P, `list-${Z}`);
    const r1 = await ev(P, () => {
      const st = document.querySelector("[data-o01sk-strip]"),
        kids = st ? [...st.children] : [],
        idx = s => kids.findIndex(x => x.matches(s));
      const foot = document.querySelector("[data-so-foot]"),
        tb = document.querySelector(".o01tb.ppl");
      return {
        inStrip: !!(
          st &&
          st.querySelector("[data-so-sw]") &&
          st.querySelector("[data-so-cvl]") &&
          st.querySelector("[data-so-from]")
        ),
        order: [idx("[data-so-sw]"), idx("[data-so-cvl]"), idx("[data-so-from]")],
        fromLook: !!(st && st.querySelector("[data-so-from].o01sk-c")),
        footAbove:
          !!(foot && tb && foot.getBoundingClientRect().bottom <= tb.getBoundingClientRect().top + 1) &&
          !!(st && foot.compareDocumentPosition(st) & 4),
        oldTop: !!document.querySelector("[data-so-top]")
      };
    });
    say(
      r1.inStrip &&
        r1.order[0] === 0 &&
        r1.order[1] === 1 &&
        r1.order[2] === 2 &&
        r1.fromLook &&
        r1.footAbove &&
        !r1.oldTop,
      `R1 ${Z}: Best matches | Words, Only with a CV and the counter "Ranked from ..." lead the strip of small counters, in that order, in the counter look; "n of N best matches" stays above the table where the listed line is`,
      r1
    );
    say(
      v1.nulls === 0 && v1.noscore === 50,
      `R2 ${Z}: no row prints "null"; each of the 50 people with no score shows the quiet mark`,
      { nulls: v1.nulls, noscore: v1.noscore }
    );
    const r3 = await ev(P, () => {
      const row = document.querySelector(".o01tb.ppl [data-sr-person]"),
        m = row.querySelector("[data-so-match]"),
        rk = m.querySelector("[data-so-rank]"),
        cv = m.querySelector("[data-so-cvchip]"),
        rs = [...m.querySelectorAll("[data-so-reason]")];
      const cell = m.closest(".bc"),
        cr = cell.getBoundingClientRect(),
        rr = row.getBoundingClientRect(),
        kr = rk.getBoundingClientRect(),
        vr = cv ? cv.getBoundingClientRect() : null,
        who = row.querySelector(".bs1 .t") || row.querySelector(".bs1"),
        wr = who.getBoundingClientRect();
      const lines = rs.map(x => x.getBoundingClientRect()),
        cut = rs.some(x => x.scrollWidth > x.clientWidth + 0.5 || x.getBoundingClientRect().right > cr.right + 0.5);
      return {
        round: parseFloat(getComputedStyle(rk).borderTopLeftRadius) >= kr.height / 2 - 0.5,
        rkH: Math.round(kr.height),
        beside: !!vr && Math.abs((vr.top + vr.bottom) / 2 - (kr.top + kr.bottom) / 2) <= 2 && vr.left > kr.right,
        n: rs.length,
        onePerLine: lines.every((l, i) => i === 0 || l.top >= lines[i - 1].bottom - 0.5),
        cut,
        rowH: Math.round(rr.height),
        whoMid: Math.round(Math.abs((wr.top + wr.bottom) / 2 - (rr.top + rr.bottom) / 2) * 10) / 10,
        words: rs.map(x => x.textContent.trim().split(/\s+/).length)
      };
    });
    say(
      r3.round && r3.beside && r3.n === 3 && r3.onePerLine && !r3.cut && r3.whoMid <= 2 && r3.words.every(w => w <= 4),
      `R3 ${Z}: the rank in a round badge, the CV chip beside it, three reasons one a line, none cut, at most 4 words each; the row is ${r3.rowH} px tall and the person cell stays centred`,
      r3
    );
    if (SHOTS) {
      const row = await P.pg.$(".o01tb.ppl [data-sr-person]");
      if (row) await row.screenshot({ path: path.join(SHOTS, `row-three-reasons-${Z}.png`) });
    }
    /* M5: Show more: the next 50 with the shown ids left out */
    await tap(P, "[data-so-more]");
    await P.pg.waitForTimeout(1200);
    const v2 = await view(P),
      c2 = P.calls[1] || {};
    say(
      P.calls.length === 2 &&
        (c2.exceptIds || []).length === 50 &&
        c2.exceptIds[0] === "candidate:100" &&
        v2.rows === 100 &&
        /100 of 120 best matches/.test(v2.foot || "") &&
        v2.ranks[0] === "1",
      `M5 ${Z}: Show more asks the next 50 with the 50 shown ids as exceptIds; 100 rows, "100 of 120 best matches"`,
      { calls: P.calls.length, ex: (c2.exceptIds || []).length, rows: v2.rows, foot: v2.foot }
    );
    await shot(P, `more-${Z}`);
    /* M3 M6: the toggle: one call with withCv true; the line names the people with a CV */
    await tap(P, "[data-so-cv]");
    await P.pg.waitForTimeout(1300);
    const v3 = await view(P),
      c3 = P.calls[2] || {};
    say(
      P.calls.length === 3 &&
        c3.withCv === true &&
        !(c3.exceptIds || []).length &&
        /Ranked from 25,031 people in your database · 4,210 with a CV/.test(v3.from || "") &&
        v3.cvchips === v3.rows,
      `M3 M6 ${Z}: "Only with a CV" asks once with withCv true; the line adds "4,210 with a CV"; every row has its CV chip`,
      { calls: P.calls.length, c3: { withCv: c3.withCv }, from: v3.from, cv: v3.cvchips, rows: v3.rows }
    );
    await shot(P, `toggle-${Z}`);
    /* M7: a reload shows the same list with NO call */
    const docs2 = store();
    for (const k of Object.keys(P.puts)) docs2[k] = clone(P.puts[k]);
    const calls0 = P.calls.length;
    P.docs = docs2;
    await open(P, 3);
    await P.pg.waitForTimeout(600);
    const v4 = await view(P);
    say(
      P.calls.length === calls0 &&
        v4.rows === v3.rows &&
        v4.ranks.join(",") === v3.ranks.join(",") &&
        v4.reasons === v3.reasons &&
        /4,210 with a CV/.test(v4.from || "") &&
        v4.sw.join("|") === "Best matches*|Words",
      `M7 ${Z}: after a reload the same list, ranks, reasons and line show with NO call`,
      {
        calls: P.calls.length - calls0,
        rows: [v4.rows, v3.rows],
        ranks: v4.ranks,
        sw: v4.sw,
        reasons: [v4.reasons, v3.reasons],
        from: [v4.from, v3.from],
        oidx: P.puts["x.searches"] && P.puts["x.searches"].d[3].oidx,
        foot: v4.foot
      }
    );
    /* M2 M9: Words: today's box and search, unchanged */
    await tap(P, "[data-so-mode=words]");
    await P.pg.waitForTimeout(700);
    const v5 = await view(P);
    say(
      v5.sw.join("|") === "Best matches|Words*" &&
        !v5.cv &&
        !v5.matchHead &&
        !v5.from &&
        P.puts["x.searches"] &&
        P.puts["x.searches"].d[3].omode === "words",
      `M2 M9 ${Z}: "Words": no toggle, no Match column, no ranked line; the choice is stored on the item`,
      { sw: v5.sw, cv: v5.cv, head: v5.matchHead }
    );
    {
      const d3 = store();
      for (const k of Object.keys(P.puts)) d3[k] = clone(P.puts[k]);
      P.docs = d3;
    }
    await P.pg.goto(REAL + `?view=o01-searches&state=confirm&s=3&nopdl=1`, { waitUntil: "load" });
    await P.pg.waitForTimeout(1200);
    const v6 = await view(P);
    say(
      v6.box && v6.sw.join("|") === "Best matches|Words*",
      `M2 M9 ${Z}: in Words the confirm head shows today's words box again`,
      { box: v6.box, sw: v6.sw }
    );
    say(P.errs.length === 0 && P.outside.length === 0, `${Z}: no page error, no outside, AI or people-search call`, {
      errs: P.errs,
      outside: P.outside
    });
    await P.ctx.close();
  }
  /* M3: building, then ready */
  {
    const P = await page(size, store(), "building");
    await open(P, 3);
    await tap(P, "[data-c-run]");
    await P.pg.waitForTimeout(150);
    const w0 = await view(P);
    await P.pg.waitForSelector("[data-so-foot]", { timeout: 8000 }).catch(() => {});
    const w1 = await view(P);
    say(
      w0.building &&
        /Preparing your database for the first search/.test(w0.text) &&
        P.calls.length === 2 &&
        w1.rows === 50,
      `M3 ${Z}: while the route answers building: "Preparing your database for the first search", asked again after retryAfterMs, then the list`,
      { building: w0.building, calls: P.calls.length, rows: w1.rows }
    );
    await P.ctx.close();
  }
  /* M8: empty, then error keeps the list */
  {
    const P = await page(size, store(), "empty");
    await open(P, 3);
    await tap(P, "[data-c-run]");
    await P.pg.waitForTimeout(1300);
    const e0 = await view(P);
    say(
      /No match in your database for this need/.test(e0.none || "") && e0.words,
      `M8 ${Z}: total 0 says "No match in your database for this need" with a link to Words`,
      { none: e0.none, words: e0.words }
    );
    await shot(P, `empty-${Z}`);
    await tap(P, "[data-so-none] [data-so-mode=words]");
    await P.pg.waitForTimeout(600);
    const e1 = await view(P);
    say(e1.sw.join("|") === "Best matches|Words*" && !e1.none, `M8 ${Z}: the link switches to Words`, e1.sw);
    await P.ctx.close();
  }
  {
    const P = await page(size, store());
    await open(P, 3);
    await tap(P, "[data-c-run]");
    await P.pg.waitForTimeout(1300);
    P.mode = "error";
    await tap(P, "[data-so-more]");
    await P.pg.waitForTimeout(1200);
    const f0 = await view(P);
    say(
      f0.rows === 50 &&
        /Your database did not answer/.test(f0.fail || "") &&
        !!(await P.pg.$("[data-so-fail] [data-so-retry]")),
      `M8 ${Z}: an error says "Your database did not answer" with Try again and keeps the 50 rows shown`,
      { rows: f0.rows, fail: f0.fail }
    );
    await P.ctx.close();
  }
  /* M7 M9: a search stored before this change opens as Words with its list, no call */
  {
    const P = await page(size, store());
    await open(P, 4);
    const o0 = await view(P);
    const kept = await ev(P, () => {
      const S = window.moonshine.O01X.searches[4];
      return (S.blines || []).length;
    });
    say(
      o0.sw.join("|") === "Best matches|Words*" && o0.rows === 2 && kept === 2 && P.calls.length === 0 && !o0.matchHead,
      `M7 M9 ${Z}: a CRM search stored before this change opens as Words with its 2 lines and no call`,
      { sw: o0.sw, rows: o0.rows, kept, calls: P.calls.length }
    );
    say(
      o0.rows === 2 && o0.nulls === 0 && o0.noscore === 2,
      `R2 ${Z}: the Words list never prints "null" in a row: a person with no score shows the quiet mark (2 of 2)`,
      { nulls: o0.nulls, noscore: o0.noscore }
    );
    await shot(P, `noscore-words-${Z}`);
    await P.ctx.close();
  }
}
const barInfo = P =>
  ev(P, () => {
    const mh = document.querySelector(".o01sr-res .mh");
    if (!mh) return null;
    const kids = [...mh.children].filter(x => x.getBoundingClientRect().width > 0),
      r = kids.map(x => x.getBoundingClientRect()),
      hit = [];
    for (let i = 0; i < r.length; i++)
      for (let j = i + 1; j < r.length; j++)
        if (
          r[i].left < r[j].right - 0.5 &&
          r[j].left < r[i].right - 0.5 &&
          r[i].top < r[j].bottom - 0.5 &&
          r[j].top < r[i].bottom - 0.5
        )
          hit.push(kids[i].className + " x " + kids[j].className);
    const ph = mh.querySelector('[data-sr-tg="tel"]'),
      fd = mh.querySelector("label.o01pf"),
      a = ph && ph.getBoundingClientRect(),
      f = fd && fd.getBoundingClientRect();
    const phoneHit = !!(a && f && a.left < f.right - 0.5 && f.left < a.right - 0.5);
    /* every filter button against every other part of the bar (a button can run past its own group's box) */
    [...mh.querySelectorAll("[data-sr-filters] button")]
      .filter(x => x.offsetWidth)
      .forEach(x => {
        const q = x.getBoundingClientRect();
        kids
          .filter(k => !k.contains(x))
          .forEach(k => {
            const z = k.getBoundingClientRect();
            if (
              z.width &&
              q.left < z.right - 0.5 &&
              z.left < q.right - 0.5 &&
              q.top < z.bottom - 0.5 &&
              z.top < q.bottom - 0.5
            )
              hit.push((x.dataset.srTg || x.dataset.srSeg || "button") + " x " + k.className);
          });
      });
    const whole = [
      ...mh.querySelectorAll(
        "[data-sr-filters] button, [data-sr-cols], [data-sr-export], [data-sr-colsout]:not([hidden])"
      )
    ].filter(x => x.offsetWidth && x.scrollWidth > x.clientWidth + 0.5).length;
    return {
      hit,
      phoneHit,
      cutParts: whole,
      folded: !!(fd && fd.classList.contains("o01so-fcol")),
      note: (mh.querySelector("[data-sr-colsout]:not([hidden])") || {}).textContent || ""
    };
  });
for (const [w, h] of [
  [1280, 800],
  [1366, 768],
  [1440, 900]
])
  for (const kind of ["crm", "linkedin"])
    for (const panel of [false, true]) {
      const P = await page([w, h], store());
      await open(P, kind === "crm" ? 3 : 5);
      if (kind === "crm") {
        await tap(P, "[data-c-run]");
        await P.pg.waitForSelector("[data-so-foot]", { timeout: 8000 }).catch(() => {});
        await P.pg.waitForTimeout(600);
      }
      if (panel) {
        await tap(P, "[data-o01sk-strip] [data-sr-setcrit]");
        await P.pg.waitForTimeout(900);
      }
      const bi = await barInfo(P);
      say(
        !!bi && !bi.hit.length && !bi.phoneHit && !bi.cutParts,
        `R6b ${w}x${h} ${kind} panel ${panel ? "open" : "closed"}: no two parts of the People bar overlap, Phone and Find a person apart, every part whole (Find a person ${bi && bi.folded ? "folded to its icon" : "shown"}${bi && bi.note ? ", note: " + bi.note : ""})`,
        bi
      );
      if (SHOTS && !panel && (w === 1440 ? kind === "crm" : w === 1280)) {
        const mh = await P.pg.$(".o01sr-res .mh");
        if (mh) await mh.screenshot({ path: path.join(SHOTS, `bar-${w}-${kind}.png`) });
      }
      if (kind === "crm" && !panel) {
        /* a docked panel hides the box by the page's own rule (lane-searches.css .o01sr-split.dock .o01pf): the box is tried with the panel closed */
        const n0 = await ev(P, () => document.querySelectorAll(".o01tb.ppl [data-sr-person]:not([hidden])").length);
        const f0 = await ev(P, () =>
          document.querySelector(".o01sr-res .mh label.o01pf").classList.contains("o01so-fcol")
        );
        await tap(P, ".o01sr-res .mh label.o01pf");
        await P.pg.waitForTimeout(300);
        await P.pg.keyboard.type("Match 1", { delay: 20 });
        await P.pg.waitForTimeout(500);
        const o = await ev(P, () => {
          const l = document.querySelector(".o01sr-res .mh label.o01pf"),
            i = l.querySelector("input");
          return {
            open: l.classList.contains("o01so-fon"),
            w: Math.round(i.getBoundingClientRect().width),
            focus: document.activeElement === i,
            rows: document.querySelectorAll(".o01tb.ppl [data-sr-person]:not([hidden])").length
          };
        });
        const cover = await ev(P, () => {
          const mh = document.querySelector(".o01sr-res .mh"),
            i = mh.querySelector("label.o01pf input"),
            cb = mh.querySelector("[data-sr-cols]"),
            ex = mh.querySelector("[data-sr-export]"),
            m = mh.getBoundingClientRect(),
            ir = i.getBoundingClientRect();
          const whole = b => {
            const r = b.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.left >= m.left - 0.5 &&
              r.right <= m.right + 0.5 &&
              b.scrollWidth <= b.clientWidth + 0.5 &&
              !(ir.left < r.right - 0.5 && r.left < ir.right - 0.5)
            );
          };
          return {
            boxR: Math.round(ir.right),
            colsL: Math.round(cb.getBoundingClientRect().left),
            clear: ir.right <= cb.getBoundingClientRect().left + 0.5,
            colsWhole: whole(cb),
            exportWhole: whole(ex)
          };
        });
        say(
          cover.clear && cover.colsWhole && cover.exportWhole,
          `R6c ${w}x${h} crm: the opened box ends at or left of Columns (${cover.boxR} <= ${cover.colsL}); Columns and Export fully visible`,
          cover
        );
        if (SHOTS && w !== 1440) {
          const mh = await P.pg.$(".o01sr-res .mh");
          if (mh) await mh.screenshot({ path: path.join(SHOTS, `bar-${w}-crm-open.png`) });
        }
        await P.pg.keyboard.press("Escape");
        await P.pg.waitForTimeout(400);
        const c = await ev(P, () => {
          const l = document.querySelector(".o01sr-res .mh label.o01pf");
          return {
            folded: l.classList.contains("o01so-fcol"),
            open: l.classList.contains("o01so-fon"),
            rows: document.querySelectorAll(".o01tb.ppl [data-sr-person]:not([hidden])").length
          };
        });
        say(
          (f0 ? o.open && o.w >= 150 && c.rows === n0 : true) &&
            o.focus &&
            o.rows < n0 &&
            o.rows >= 1 &&
            c.folded === f0 &&
            !c.open,
          /* a box shown as today keeps today's width and its text on Escape */ `R6b ${w}x${h} crm panel closed: a click opens the box (folded or not), typing filters the list as today (${n0} -> ${o.rows}), Escape folds it again with the list whole`,
          { n0, o, c }
        );
      }
      await P.ctx.close();
    }
const swInfo = P =>
  ev(P, () => {
    const bs = [...document.querySelectorAll("[data-so-sw] button")];
    return {
      sw: bs.map(x => x.textContent.trim() + (x.classList.contains("on") ? "*" : "") + (x.disabled ? "(off)" : "")),
      tip: (document.querySelector("[data-so-noav]") || { dataset: {} }).dataset.tip || null,
      box: !!document.querySelector("[data-c-q]"),
      match: !!document.querySelector('.o01tb.ppl [data-col="match"]'),
      rows: document.querySelectorAll(".o01tb.ppl [data-sr-person]").length
    };
  });
for (const size of SIZES) {
  const Z = size.join("x");
  {
    const P = await page(size, store());
    await open(P, 6);
    const a0 = await swInfo(P);
    await runIt(P);
    await P.pg.waitForTimeout(1200);
    const w = (P.words || [])[0] || {},
      a1 = await swInfo(P);
    say(
      a0.sw.join("|") === "Best matches(off)|Words*" &&
        a0.tip === "Best matches does not use availability yet" &&
        a0.box &&
        P.calls.length === 0 &&
        P.crmPeople === 1 &&
        w.kind === "bench-soon" &&
        w.withinDays === 30 &&
        a1.rows === 2 &&
        !a1.match,
      `A1 ${Z}: with "Now or in 30 days" the switch shows Words, Best matches not available with its tip; Run sends the Words search with the choice (kind bench-soon, within 30 days), no match call`,
      { a0, a1, calls: P.calls.length, words: P.words }
    );
    await P.ctx.close();
  }
  {
    const P = await page(size, store());
    await open(P, 3);
    await runIt(P);
    await P.pg.waitForSelector("[data-so-foot]", { timeout: 8000 }).catch(() => {});
    const c0 = P.calls.length;
    await P.pg.goto(REAL + `?view=o01-searches&state=confirm&s=3&nopdl=1`, { waitUntil: "load" });
    await P.pg.waitForTimeout(1200);
    {
      const d3 = store();
      for (const k of Object.keys(P.puts)) d3[k] = clone(P.puts[k]);
      P.docs = d3;
    }
    await P.pg.goto(REAL + `?view=o01-searches&state=confirm&s=3&nopdl=1`, { waitUntil: "load" });
    await P.pg.waitForTimeout(1200);
    const b0 = await swInfo(P),
      w0 = P.crmPeople;
    await tap(P, '[data-c-kind="bench"]');
    await P.pg.waitForTimeout(1500);
    const b1 = await swInfo(P),
      w = (P.words || [])[P.words ? P.words.length - 1 : 0] || {};
    say(
      b0.sw.join("|") === "Best matches*|Words" &&
        P.crmPeople === w0 + 1 &&
        w.kind === "bench" &&
        P.calls.length === c0 &&
        b1.sw.join("|") === "Best matches(off)|Words*",
      `A3 ${Z}: a Best matches search set to "On the bench" (available now) becomes a Words search and runs ONCE as one, with no second click and no match call`,
      { b0: b0.sw, b1: b1.sw, words: P.crmPeople - w0, kind: w.kind, calls: P.calls.length - c0 }
    );
    const w1 = P.crmPeople,
      c1 = P.calls.length;
    await tap(P, '[data-c-kind="candidates"]');
    await P.pg.waitForTimeout(1200);
    const b2 = await swInfo(P);
    say(
      b2.sw.join("|") === "Best matches|Words*" && P.crmPeople === w1 && P.calls.length === c1,
      `A3 ${Z}: back to "Any time" (Candidates) the switch offers Best matches again, Words stays chosen, nothing runs by itself`,
      { b2: b2.sw, words: P.crmPeople - w1, calls: P.calls.length - c1 }
    );
    await P.ctx.close();
  }
  {
    const P = await page(size, store());
    await open(P, 7);
    const s7 = await swInfo(P);
    say(
      s7.sw.join("|") === "Best matches(off)|Words*" && !s7.match && s7.rows === 2 && P.calls.length === 0,
      `A4 ${Z}: a stored Best matches search with an availability choice opens as Words (no Match column, its 2 lines, no call)`,
      { s7, calls: P.calls.length }
    );
    await P.ctx.close();
  }
}
clearTimeout(kill);
await b.close();
console.log(`${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
