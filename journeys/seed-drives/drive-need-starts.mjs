// N1: on a need with no job, the Job card's start "From a CRM request" shows the open requests with Use under the tile; Use fills the need
//     and "Filled from the CRM request" sits in the Job card; Undo empties it; Use on another request fills from that one. The two other
//     starts (Paste, Write) put the cursor in the Job text, as today.
// N2: "New need" opens EMPTY; a draft the store holds is offered by one line (Continue, Discard); Clear on a picked request leaves no tick.
// Real mode: every /api address answered INSIDE the page (invented store, invented requests of the copy); sample mode: nostore=1.
// REAL_BASE (default http://localhost:5382) and SAMPLE_BASE (default http://localhost:5381); 1440x900 and 1280x800; every address carries nopdl=1.
// SHOTS=<folder>: pictures.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const app = v => (/^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v);
const REAL = app(process.env.REAL_BASE || "http://localhost:5382"),
  SAMPLE = app(process.env.SAMPLE_BASE || "http://localhost:5381"),
  SHOTS = process.env.SHOTS || "";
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
const REQS = [
  {
    id: "opportunity:501",
    title: "Invented harbour planner",
    client: { name: "Invented Client Aster" },
    team: "Invented Port team",
    received: "2026-12-01",
    place: "Ghent"
  },
  {
    id: "opportunity:502",
    title: "Invented rail tester",
    client: { name: "Invented Client Birch" },
    team: "",
    received: "2026-12-02",
    place: "Antwerp"
  }
];
const TEXT = {
  "opportunity:501": "Invented job text of the harbour planner.",
  "opportunity:502": "Invented job text of the rail tester."
};
function store(draft) {
  const d = clone(IDEAL);
  d["x.needs"].d.push({
    ...clone(d["x.needs"].d[0]),
    need: "Untitled need",
    client: "No client",
    clientTeam: "",
    jobText: undefined,
    boId: undefined,
    started: false,
    people: [],
    found: 0,
    critMade: false,
    i: 3
  });
  delete d["x.needs"].d[3].jobText;
  delete d["x.needs"].d[3].boId;
  d["x.ui"].d.open = 3;
  /* as New need leaves it (the review's "Untitled need"): one search set and never run, so the page mounts the need's document */
  d["x.searches"].d.push({
    name: "Invented first search",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Scheduled",
    need: 3,
    at: "2026-12-08T07:00:00.000Z"
  });
  if (draft)
    d["ui.newneed"] = {
      v: 1,
      d: {
        d: {
          title: "Invented draft title",
          client: "Invented Client Aster",
          team: null,
          max: 2,
          tab: "paste",
          jd: "Invented draft text",
          src: ["LinkedIn", "CRM"],
          days: [1, 2, 3, 4, 5]
        }
      }
    };
  return d;
}
async function page(size, real, docs) {
  const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = { pg, ctx, errs: [], outside: [], reqAsk: 0, docs };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      P.outside.push(r.request().url().slice(0, 60));
      r.abort();
    }
  );
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/v3/ai") || new URL(u).pathname.startsWith("/api/v3/people-search"),
    r => {
      P.outside.push(new URL(r.request().url()).pathname);
      r.fulfill({
        status: 503,
        contentType: "application/json",
        body: '{"error":{"code":"unavailable","message":"not reached in this test"}}'
      });
    }
  );
  if (real)
    await pg.route(
      u => new URL(u).pathname.startsWith("/api/"),
      async r => {
        const q = r.request(),
          p = new URL(q.url()).pathname,
          m = q.method(),
          J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
        if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
        if (p === "/api/v3/state" && m === "GET") return J(200, { docs: P.docs, at: {}, me: ME });
        if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
        if (p.startsWith("/api/v3/state/") && m === "PUT") {
          const k = decodeURIComponent(p.split("/").pop());
          try {
            P.docs[k] = JSON.parse(q.postData()).value;
          } catch (e) {
            /* not json */
          }
          return J(200, { ok: true, at: "t1" });
        }
        if (p === "/api/v3/copy/requests") {
          P.reqAsk++;
          return J(200, { mode: "real", available: true, total: REQS.length, requests: clone(REQS) });
        }
        if (p === "/api/v3/copy/request") {
          const id = new URL(q.url()).searchParams.get("id");
          return J(200, { mode: "real", available: true, request: { id, text: TEXT[id] || null } });
        }
        if (p === "/api/v3/crm") return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
        if (p.startsWith("/api/v3/crm/") || p.startsWith("/api/v3/copy/"))
          return J(200, { mode: "real", available: false, reason: "not reached in this test" });
        if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
        if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
        return J(404, { error: { code: "not-found" } });
      }
    );
  return P;
}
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
const card = P =>
  ev(P, () => {
    const j = [...document.querySelectorAll("#view .ned-b")].find(x => x.querySelector(".ned-job"));
    if (!j) return null;
    const t = j.querySelector(".ned-job");
    return {
      uses: j.querySelectorAll("[data-s-use]").length,
      reqs: [...j.querySelectorAll("[data-s-rq] b")].map(x => x.textContent.trim()),
      filled: !!j.querySelector("[data-s-filled]"),
      fillIn: !!(j.querySelector("[data-s-filled]") && j.querySelector("[data-s-filled]").closest(".ned-b") === j),
      job: (t.textContent || "").trim(),
      starts: j.querySelectorAll(".ned-start").length,
      focus: document.activeElement === t,
      ph: t.dataset.ph || ""
    };
  });
const needOf = (P, real) =>
  ev(P, () => {
    const n = window.moonshine.O01X.open;
    return { need: n.need, client: n.client, boId: n.boId || null, jobText: n.jobText || null };
  });
async function openNeed(P, real) {
  if (real) {
    await P.pg.goto(REAL + "?view=o01-need&nopdl=1", { waitUntil: "load" });
  } else {
    await P.pg.goto(SAMPLE + "?view=o01-home&nostore=1&nopdl=1", { waitUntil: "load" });
    await P.pg.waitForTimeout(800);
    await ev(P, () => {
      const X = window.moonshine.O01X;
      const n0 = X.needs[0],
        n = Object.assign(JSON.parse(JSON.stringify(n0)), {
          need: "Untitled need",
          client: "No client",
          clientTeam: "",
          started: false,
          people: [],
          found: 0,
          i: X.needs.length
        });
      delete n.jobText;
      delete n.boId;
      delete n.added;
      delete n.gone;
      X.needs.push(n);
      X.ui.open = X.needs.length - 1;
      X.open = n;
      X.searches.push({
        name: "Invented first search",
        src: "LinkedIn",
        ic: "linkedin",
        sched: "Once",
        found: 0,
        fresh: 0,
        state: "Scheduled",
        need: X.needs.length - 1,
        at: "2026-12-08T07:00:00.000Z"
      });
      window.moonshine.APP.go("o01-need");
    });
  }
  await P.pg.waitForTimeout(1800);
}
for (const real of [true, false])
  for (const size of [
    [1440, 900],
    [1280, 800]
  ]) {
    const Z = (real ? "real " : "sample ") + size.join("x");
    /* N1: From a CRM request, Use, Undo, Use another */
    {
      const P = await page(size, real, store(false));
      await openNeed(P, real);
      const c0 = await card(P);
      await tap(P, '#view .ned-start[data-way="crm"]');
      await P.pg.waitForTimeout(900);
      const c1 = await card(P);
      say(
        !!c0 && c0.starts === 3 && !!c1 && c1.uses >= 2,
        `N1 ${Z}: "From a CRM request" shows the open requests with Use under the tile`,
        { c0, c1 }
      );
      await shot(P, `n1-list-${Z.replace(" ", "-")}`);
      const first = c1 && c1.reqs[0];
      await tap(P, "#view .ned-b [data-s-use]");
      await P.pg.waitForTimeout(1500);
      const c2 = await card(P),
        n2 = await needOf(P, real);
      say(
        !!c2 &&
          c2.filled &&
          c2.fillIn &&
          n2.need === first &&
          (!real || /Invented job text/.test(n2.jobText || "")) &&
          n2.boId,
        `N1 ${Z}: Use fills the need from that request ("${first}") and "Filled from the CRM request" sits inside the Job card`,
        { c2, n2 }
      );
      await shot(P, `n1-filled-${Z.replace(" ", "-")}`);
      const other = c2 && c2.reqs[0];
      await tap(P, "#view [data-s-undo]");
      await P.pg.waitForTimeout(1500);
      const c3 = await card(P),
        n3 = await needOf(P, real);
      say(
        !!c3 &&
          !c3.filled &&
          c3.job === "" &&
          c3.starts === 3 &&
          n3.need === "Untitled need" &&
          !n3.boId &&
          !n3.jobText,
        `N1 ${Z}: Undo empties the need and its Job (the three starts again)`,
        { c3, n3 }
      );
      await tap(P, '#view .ned-start[data-way="crm"]');
      await P.pg.waitForTimeout(800);
      const pick = await ev(P, () => {
        const rs = [...document.querySelectorAll("#view .ned-b [data-s-rq]")];
        return rs.length > 1 ? 1 : 0;
      });
      const name = await ev(
        P,
        k => ([...document.querySelectorAll("#view .ned-b [data-s-rq] b")][k] || {}).textContent,
        pick
      );
      await tap(P, `#view .ned-b [data-s-use="${pick}"]`);
      await P.pg.waitForTimeout(1500);
      const n4 = await needOf(P, real),
        c4 = await card(P);
      say(
        !!name && n4.need === name && name !== first && c4 && c4.filled,
        `N1 ${Z}: Use on another request fills from that one ("${name}")`,
        { name, first, other, n4 }
      );
      /* takeover-a: "Use another" straight from the filled Job card, with no Undo before it: the line under "Or use another request" */
      const more = await ev(P, () => {
        const s = document.querySelector(
          "#view .ned-b [data-s-filled] ~ [data-s-rqslot], #view .ned-b [data-s-rqslot]"
        );
        return s
          ? {
              label: ((s.querySelector(".o01rf-more") || {}).textContent || "").trim(),
              names: [...s.querySelectorAll("[data-s-rq] b")].map(x => x.textContent.trim())
            }
          : null;
      });
      const usedMore = await tap(P, "#view .ned-b [data-s-rqslot] [data-s-use]");
      await P.pg.waitForTimeout(1500);
      const n5 = await needOf(P, real),
        c5 = await card(P);
      say(
        !!more &&
          more.label === "Or use another request" &&
          more.names.length >= 1 &&
          !more.names.includes(name) &&
          usedMore &&
          n5.need === more.names[0] &&
          c5 &&
          c5.filled,
        `N1 ${Z}: after Use, "Or use another request" lists the other requests; its Use fills from that one at once, "Filled from" and Undo stay`,
        { more, usedMore, n5 }
      );
      say(P.errs.length === 0 && P.outside.length === 0, `N1 ${Z}: no page error, no outside or AI call`, {
        errs: P.errs,
        outside: P.outside
      });
      await P.ctx.close();
    }
    /* N1: the other two starts, as today: the cursor in the Job text (Paste: its own hint) */
    for (const way of ["paste", "write"]) {
      const P = await page(size, real, store(false));
      await openNeed(P, real);
      await tap(P, `#view .ned-start[data-way="${way}"]`);
      await P.pg.waitForTimeout(500);
      const c = await card(P);
      say(
        !!c && c.focus && c.uses === 0 && (way !== "paste" || c.ph === "Paste the job description here"),
        `N1 ${Z}: "${way === "paste" ? "Paste a job description" : "Write it yourself"}" puts the cursor in the Job text${way === "paste" ? " with the hint to paste" : ""}, no request list`,
        c
      );
      await P.ctx.close();
    }
  }
/* N2: New need (key N on the Needs list) opens empty; a held draft is offered by one line; Clear leaves no tick */
const wiz = P =>
  ev(P, () => {
    const q = s => document.querySelector(s);
    return {
      title: (q("[data-s-title]") || {}).value || "",
      htitle: ((q("[data-s-htitle]") || {}).textContent || "").trim(),
      client: document.querySelectorAll("#view [data-s-client].on").length,
      ticks: [...document.querySelectorAll("#view .o01nn-st .o01nn-ck")].length,
      draft: ((q("[data-rf-draft]") || {}).textContent || "").replace(/\s+/g, " ").trim(),
      jd: (q("[data-s-jd]") || {}).value || "",
      step: (q("#view .o01nn") || { dataset: {} }).dataset.step
    };
  });
for (const real of [true, false])
  for (const size of [
    [1440, 900],
    [1280, 800]
  ]) {
    const Z = (real ? "real " : "sample ") + size.join("x");
    {
      const P = await page(size, real, store(true));
      await P.pg.goto((real ? REAL : SAMPLE) + "?view=o01-needs&nopdl=1" + (real ? "" : "&nostore=1"), {
        waitUntil: "load"
      });
      await P.pg.waitForTimeout(1500);
      await P.pg.keyboard.press("n");
      await P.pg.waitForTimeout(1200);
      const w0 = await wiz(P);
      say(
        w0.step === "start" &&
          !w0.title &&
          w0.htitle === "New need" &&
          w0.client === 0 &&
          w0.ticks === 0 &&
          (real ? /^You started a need: Invented draft title ?Continue ?Discard$/.test(w0.draft) : true),
        `N2 ${Z}: key N opens New need EMPTY (no title, no client, no tick)${real ? ' with ONE line "You started a need: Invented draft title" (Continue, Discard)' : ""}`,
        w0
      );
      await shot(P, `n2-empty-${Z.replace(" ", "-")}`);
      if (real) {
        await tap(P, "[data-rf-continue]");
        await P.pg.waitForTimeout(800);
        const w1 = await wiz(P);
        say(
          w1.htitle === "Invented draft title" && w1.ticks >= 1 && !w1.draft,
          `N2 ${Z}: Continue loads the draft (its title in the head, its steps)`,
          w1
        );
        await P.pg.goto(REAL + "?view=o01-needs&nopdl=1", { waitUntil: "load" });
        await P.pg.waitForTimeout(1200);
        await P.pg.keyboard.press("n");
        await P.pg.waitForTimeout(1200);
        await tap(P, "[data-rf-discard]");
        await P.pg.waitForTimeout(800);
        const w2 = await wiz(P);
        await P.pg.goto(REAL + "?view=o01-needs&nopdl=1", { waitUntil: "load" });
        await P.pg.waitForTimeout(1200);
        await P.pg.keyboard.press("n");
        await P.pg.waitForTimeout(1200);
        const w3 = await wiz(P);
        say(
          !w2.draft && !w2.title && !w3.draft && !w3.title && w3.ticks === 0,
          `N2 ${Z}: Discard removes the draft: the line is gone and stays gone on the next opening`,
          { w2, w3 }
        );
      }
      /* Clear on a picked request: no tick while nothing is filled */
      const picked = await tap(P, "#view [data-s-req]");
      await P.pg.waitForTimeout(1500);
      await tap(P, "#view [data-s-next]");
      await P.pg.waitForTimeout(900);
      await tap(P, '#view [data-s-step="start"]');
      await P.pg.waitForTimeout(800);
      const wb = await wiz(P);
      await tap(P, "#view [data-s-noreq]");
      await P.pg.waitForTimeout(800);
      const wc = await wiz(P);
      say(
        picked && wc.ticks === 0 && !wc.title && wc.client === 0,
        `N2 ${Z}: after Clear on a picked request no step carries a tick (before Clear: ${wb.ticks}), no title, no client`,
        { picked, wb, wc }
      );
      /* takeover-a: "Clear the text" empties the Job description, so Criteria (which depends on the text) loses its tick */
      const ck = () =>
        ev(P, () =>
          [...document.querySelectorAll("#view .o01nn-st")].map(
            s => (s.querySelector("b") || {}).textContent + (s.querySelector(".o01nn-ck") ? "+" : "")
          )
        );
      const pooled = await tap(P, "#view [data-s-pool]");
      await P.pg.waitForTimeout(600);
      await tap(P, "#view [data-s-next]");
      await P.pg.waitForTimeout(900);
      const typed = await P.pg
        .fill(
          "#view [data-s-jd]",
          "Invented job text: a harbour planner in Ghent, five years in port works, speaks Dutch."
        )
        .then(
          () => true,
          () => false
        );
      await P.pg.waitForTimeout(600);
      await tap(P, "#view [data-s-next]");
      await P.pg.waitForTimeout(1500);
      await tap(P, '#view [data-s-step="jd"]');
      await P.pg.waitForTimeout(900);
      const t0 = await ck();
      const cleared = await tap(P, "#view [data-s-clear]");
      await P.pg.waitForTimeout(800);
      const t1 = await ck(),
        jd1 = await ev(P, () => (document.querySelector("#view [data-s-jd]") || {}).value);
      say(
        pooled &&
          typed &&
          cleared &&
          t0.includes("Criteria+") &&
          jd1 === "" &&
          !t1.some(x => /^(Criteria|Calibration|Schedule|First search)\+$/.test(x)),
        `N2 ${Z}: "Clear the text" empties the Job description and the steps after it lose their ticks`,
        { pooled, typed, cleared, t0, t1, jd1 }
      );
      say(P.errs.length === 0 && P.outside.length === 0, `N2 ${Z}: no page error, no outside or AI call`, {
        errs: P.errs,
        outside: P.outside
      });
      await P.ctx.close();
    }
  }
clearTimeout(kill);
await b.close();
console.log(`${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
