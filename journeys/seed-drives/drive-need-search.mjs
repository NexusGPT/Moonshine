// happening from here and the user can select to have it full screen or not"; his pick "A read + C results": the sentence is read in the box where it
// was typed; on "Run the search" the tab becomes that search, with a link back; the four start windows open over the need; Full screen and back.
// Two modes: sample (SAMPLE_BASE, default http://localhost:5296/...) and real (REAL_BASE, default http://localhost:5297/..., the store answered in the
// page from invented fixtures, a stored search of 100 invented people). Every /api route is answered inside the page (the store from memory in
// sample mode with nostore=1; in real mode the state route answers the invented documents, every AI and people-search call answers 503); a request to
// another host is aborted and counted. Every address carries nopdl=1. SIZES=1440x900,1280x800  MODES=sample,real  SHOTS=<folder> (captures).
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const SAMPLE = process.env.SAMPLE_BASE || "http://localhost:5296/app/ui/index.html",
  REALB = process.env.REAL_BASE || "http://localhost:5297/app/ui/index.html";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const MODES = (process.env.MODES || "sample,real").split(",");
const SHOTS = process.env.SHOTS || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 900000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const errs = [],
  outside = [],
  SPEED = [];
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(3) +
      " " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 360))
  );
};
const clone = v => JSON.parse(JSON.stringify(v));
const FIX = f => JSON.parse(fs.readFileSync(path.join(here, "fixtures", f), "utf8"));
const IDEAL = FIX("empty3-store-ideal.json"),
  ME = { userId: "u-test", email: "invented.reader@example.test" };
const AT = "2026-12-06T09:00:00.000Z",
  OK = { at: AT, by: "Judge" },
  N100 = 100;
const line = k => ({
  id: "pdl-inv-" + k,
  pdl: true,
  name: "Invented Person " + k,
  short: "Invented Person " + k,
  initials: "IP",
  headline: "Invented planner " + k,
  current: "Invented planner at Invented Works " + k,
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/invented-person-" + k,
  years_total: 3 + (k % 12),
  positions: [{ title: "Invented planner", company: "Invented Works " + k, website: "", from: 2015, to: null }],
  languages: [{ name: "Dutch" }],
  skills: ["Invented skill A"],
  education: [],
  summary: "Invented.",
  cm: 1,
  ct: 0,
  score: null,
  computed: false,
  sig: ""
});
/* the real documents: the invented ideal store; need 1 is open; its search B gets 100 invented people; a fourth search of need 1 never ran (Run now) */
const store = () => {
  const d = clone(IDEAL);
  d["x.searches"].d[1] = {
    ...d["x.searches"].d[1],
    ok: {
      at: d["x.searches"].d[1].at,
      by: "Invented Reader"
    } /* a dated search shows its people once its criteria are confirmed (data.ts searchOK) */,
    src: "LinkedIn",
    ic: "linkedin",
    found: N100,
    state: "Done",
    pdlPeople: Array.from({ length: N100 }, (_, i) => line(i + 1)),
    pdl: { n: N100, total: N100 },
    run: { id: "run-inv-100", status: "done", taken: N100, total: N100, running: false }
  };
  d["x.searches"].d.push({
    name: "Invented search never run",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 0,
    fresh: 0,
    state: "Running",
    need: 1,
    at: AT,
    fields: { titles: { inc: ["Invented planner"], exc: [], range: null } }
  });
  d["ui.needpage"] = { v: 1, d: { fold: false, cal: {} } };
  return d;
};
async function open(mode, size, extra) {
  const [w, h] = size,
    ctx = await b.newContext({ viewport: { width: w, height: h }, ...(extra || {}) }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push(mode + " " + String(e.message).slice(0, 200)));
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await pg.addInitScript(() => {
    window.__reqs = [];
    const o = window.fetch;
    window.fetch = function (u) {
      try {
        window.__reqs.push(String((u && u.url) || u));
      } catch (e) {
        /* gauge only */
      }
      return o.apply(this, arguments);
    };
    window.__t = {
      click: async sel => {
        const el = document.querySelector(sel);
        if (!el) return -1;
        const t0 = performance.now();
        el.click();
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        return performance.now() - t0;
      }
    };
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  const DOCS = store();
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        u = new URL(q.url()),
        p = u.pathname,
        m = q.method(),
        J = (s, v) =>
          r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) }).catch(() => {});
      if (mode === "sample") return J(503, { error: { code: "unavailable", message: "sample test: no server" } });
      if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/state" && m === "GET") return J(200, { docs: DOCS, at: {}, me: ME });
      if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
      if (p.startsWith("/api/v3/state/") && m === "PUT") return J(200, { ok: true, at: "t1" });
      if (p === "/api/v3/crm") return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p.startsWith("/api/v3/crm/"))
        return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
      if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
    }
  );
  return {
    pg,
    ctx,
    base: mode === "sample" ? SAMPLE : REALB,
    q: mode === "sample" ? "&nopdl=1&nostore=1" : "&nopdl=1"
  };
}
const SENT = "Contract managers in Brussels or Antwerp, 8+ years in rail or energy, FIDIC, Dutch";
const T = 'html body #view [data-tp="searches"]';
const at = pg =>
  pg.evaluate(T0 => {
    const q = s => document.querySelector(s),
      t = s => {
        const e = q(s);
        return e ? e.innerText.replace(/\s+/g, " ").trim() : null;
      };
    return {
      cur: document.body.dataset.cur,
      url: location.search,
      tab: (q(".o01nt-tabs [data-s-tab].on") || { dataset: {} }).dataset.sTab || "",
      h1: t("#view .o01nh h1"),
      tabs: !!q("#view .o01nt-tabs"),
      typing: !!q(T0 + " [data-s-sq]"),
      ta: (q(T0 + " [data-s-sq]") || {}).value,
      wait: !!q(T0 + " [data-s-wait]"),
      read: !!q(T0 + " [data-nsx-s1] [data-s-read]"),
      sent: t(T0 + " [data-nsx-s1] [data-s-sent]"),
      rows: document.querySelectorAll(
        T0 + " [data-nsx-s1] [data-s-read] [data-cl-add]," + T0 + " [data-nsx-s1] [data-s-read] [data-kw-add]"
      ).length,
      go: !!q(T0 + " [data-nsx-s1] [data-s-go]"),
      open: !!q(T0 + " [data-nsx-open] .o01sr-one"),
      back: t(T0 + " [data-nsx-list]"),
      full: !!q(T0 + " [data-nsx-full]"),
      list: !!q(T0 + " .o01nt-sl"),
      box: !!q(T0 + " .o01nt-sx[data-s-run]"),
      title: t(T0 + " [data-nsx-open] .o01sr-hd2 h1"),
      fold: !!q("#view .o01flow.need.fold"),
      people: document.querySelectorAll(T0 + " [data-nsx-open] .o01tb.ppl [data-sr-person]").length,
      ov: !!q(".o01ov:popover-open"),
      sheet: !!q(".o01sheet"),
      fsBack: q("#view [data-nsx-back]")
        ? q("#view [data-nsx-back]").getAttribute("aria-label") || t("#view [data-nsx-back]")
        : null,
      fsRead: !!q("#view .v-o01-search [data-s-read]"),
      fsOne: !!q("#view .scr.v-o01-searches .o01sr-one"),
      focus: document.activeElement
        ? document.activeElement.closest("[data-s-read]")
          ? "read"
          : document.activeElement.closest(".o01sr-hd2")
            ? "title"
            : document.activeElement.tagName + "." + document.activeElement.className
        : ""
    };
  }, T);
const until = async (pg, f, ms) => {
  const t0 = Date.now();
  let v;
  while (Date.now() - t0 < ms) {
    v = await at(pg);
    if (f(v)) return v;
    await pg.waitForTimeout(50);
  }
  return v;
};
const shot = async (pg, name) => {
  if (!SHOTS) return;
  await pg.waitForTimeout(450);
  await pg.screenshot({ path: path.join(SHOTS, name + ".png") });
};
const toSearches = async P => {
  await P.pg.goto(`${P.base}?view=o01-need&tab=searches${P.q}`, { waitUntil: "load" });
  await P.pg.waitForSelector(T + " [data-s-sq]");
  await P.pg.waitForTimeout(300);
};
const typeRun = async (pg, text) => {
  await pg.fill(T + " [data-s-sq]", text);
  await pg.click(T + " [data-s-runsearch]");
};
const step = async (name, f) => {
  try {
    await f();
  } catch (e) {
    say(false, name, String(e).slice(0, 260));
  }
};

for (const mode of MODES)
  for (const size of SIZES) {
    const Z = mode + " " + size.join("x"),
      z = mode + "-" + size.join("x");
    const P = await open(mode, size);
    const pg = P.pg;
    await toSearches(P);
    const h1 = (await at(pg)).h1,
      url0 = (await at(pg)).url;
    /* N1: Run search with a sentence: no page change, the waiting state, then the read sentence in the same card */
    await step(`${Z} N1 step 1`, async () => {
      await typeRun(pg, SENT);
      const w = await until(pg, v => v.wait || v.read, 3000);
      const v = await until(pg, v => v.read, 25000);
      say(
        v.cur === "o01-need" &&
          v.h1 === h1 &&
          v.tab === "searches" &&
          v.read &&
          v.sent === SENT &&
          v.rows > 0 &&
          v.go &&
          !v.typing &&
          !v.list === false,
        `${Z} N1: Run search reads the sentence in the need's card (no page change, sentence, criteria rows, run line)`,
        { w: { wait: w.wait, read: w.read }, v }
      );
      say(v.focus === "read", `${Z} N10: the focus is on the read sentence at step 1`, v.focus);
      say(
        !/s=\d/.test(v.url) && /view=o01-need/.test(v.url) && /tab=searches/.test(v.url),
        `${Z} N6: step 1 is not in the address`,
        v.url
      );
      await shot(pg, `a1-read-${z}`);
    });
    await step(`${Z} N1 Change`, async () => {
      await pg.click(T + " [data-nsx-s1] [data-s-edit]");
      const v = await until(pg, v => v.typing, 3000);
      say(
        v.cur === "o01-need" && v.typing && v.ta === SENT && !v.read,
        `${Z} N1: Change returns to the typing state with the sentence`,
        v
      );
    });
    await step(`${Z} N1 Escape`, async () => {
      await pg.click(T + " [data-s-runsearch]");
      await until(pg, v => v.read, 25000);
      await pg.keyboard.press("Escape");
      const v = await until(pg, v => v.typing, 3000);
      say(
        v.cur === "o01-need" && v.typing && v.ta === SENT && !v.read,
        `${Z} N1: Escape returns to the typing state with the sentence`,
        v
      );
    });
    await step(`${Z} N1 mod Enter`, async () => {
      await pg.focus(T + " [data-s-sq]");
      await pg.keyboard.press("Control+Enter");
      const v = await until(pg, v => v.read, 25000);
      say(v.cur === "o01-need" && v.read, `${Z} N1: Cmd or Ctrl with Enter reads it in the card too`, v);
    });
    /* N5 step 1: Full screen opens New search with the same reading; Back to the need returns to step 1; the browser's Back too */
    await step(`${Z} N5 full 1`, async () => {
      await pg.click(T + " [data-nsx-s1] [data-nsx-full]");
      const v = await until(pg, v => v.cur === "o01-search" && v.fsRead, 3000);
      say(
        v.cur === "o01-search" && v.fsRead && /Back to the need/.test(v.fsBack || ""),
        `${Z} N5: Full screen at step 1 opens New search with the same reading and "Back to the need"`,
        v
      );
      await shot(pg, `s2-full-step1-${z}`);
      await pg.click("#view [data-nsx-back]");
      const a = await until(pg, v => v.cur === "o01-need" && v.read, 3000);
      say(
        a.cur === "o01-need" && a.read && a.sent === SENT && /tab=searches/.test(a.url),
        `${Z} N5: Back to the need returns to step 1 in the tab`,
        a
      );
      await pg.click(T + " [data-nsx-s1] [data-nsx-full]");
      await until(pg, v => v.cur === "o01-search", 3000);
      await pg.goBack();
      const c = await until(pg, v => v.cur === "o01-need" && v.read, 3000);
      say(c.cur === "o01-need" && c.read, `${Z} N5: the browser's Back from full screen returns to step 1`, c);
    });
    /* N2: Run the search: the tab becomes that search; N8: the first frame */
    let sAt = null;
    await step(`${Z} N2 step 2`, async () => {
      await pg.evaluate(() => (window.__reqs.length = 0));
      const ms = await pg.evaluate(T0 => window.__t.click(T0 + " [data-nsx-s1] [data-s-go]"), T);
      const v = await until(pg, v => v.open, 3000);
      sAt = (v.url.match(/[?&]s=(\d+)/) || [])[1];
      say(
        v.cur === "o01-need" &&
          v.h1 === h1 &&
          v.tabs &&
          v.open &&
          /All searches of this need/.test(v.back || "") &&
          v.full &&
          !v.box &&
          !v.list &&
          v.fold &&
          sAt != null,
        `${Z} N2: Run the search turns the tab into that search (title, funnel folded, tabs, back link with count, Full screen, no box, no list)`,
        v
      );
      say(v.focus === "title", `${Z} N10: the focus is on the search's title at step 2`, v.focus);
      SPEED.push(`${Z} Run the search to the first frame of step 2: ${ms.toFixed(1)} ms`);
      await shot(pg, `c2-results-${z}`);
    });
    /* N6: a reload with a search open reopens it (a stored search of the need: the search made above lives only in this page, nostore) */
    await step(`${Z} N6 reload`, async () => {
      await pg.click(T + " [data-nsx-list]");
      await until(pg, v => v.list, 3000);
      await pg.click(`${T} [data-s-sline="0"]`);
      const o = await until(pg, v => v.open, 3000);
      sAt = (o.url.match(/[?&]s=(\d+)/) || [])[1];
      await pg.reload({ waitUntil: "load" });
      const v = await until(pg, v => v.open, 8000);
      say(
        v.cur === "o01-need" &&
          v.open &&
          /tab=searches/.test(v.url) &&
          sAt != null &&
          new RegExp("[?&]s=" + sAt + "(&|$)").test(v.url) &&
          v.title === o.title,
        `${Z} N6: a reload with a search open reopens it`,
        { o: o.url, v }
      );
    });
    /* N5 step 2: Full screen and back, the browser's Back */
    await step(`${Z} N5 full 2`, async () => {
      await pg.click(T + " [data-nsx-full]");
      const v = await until(pg, v => v.cur === "o01-searches" && v.fsOne, 4000);
      const first = await pg.evaluate(() => {
        const h = document.querySelector("#view .o01sr-hd2");
        return h && h.firstElementChild ? h.firstElementChild.matches("[data-nsx-back]") : false;
      });
      say(
        v.cur === "o01-searches" && v.fsOne && /Back to the need/.test(v.fsBack || "") && first,
        `${Z} N5: Full screen at step 2 opens the page of that search, "Back to the need" first in the head`,
        v
      );
      await shot(pg, `s2-full-${z}`);
      await pg.click("#view [data-nsx-back]");
      const a = await until(pg, v => v.cur === "o01-need" && v.open, 4000);
      say(
        a.cur === "o01-need" && a.open && new RegExp("[?&]s=" + sAt + "(&|$)").test(a.url),
        `${Z} N5: Back to the need returns to the search in the tab`,
        a
      );
      await pg.click(T + " [data-nsx-full]");
      await until(pg, v => v.cur === "o01-searches", 4000);
      await pg.goBack();
      const c = await until(pg, v => v.cur === "o01-need" && v.open, 4000);
      say(
        c.cur === "o01-need" && c.open,
        `${Z} N5: the browser's Back from the full page returns to the search in the tab`,
        c
      );
    });
    /* N2: the back link returns to the list, the funnel to the form it had */
    await step(`${Z} N2 back`, async () => {
      await pg.evaluate(() => (window.__reqs.length = 0));
      await pg.click(T + " [data-nsx-list]");
      const v = await until(pg, v => v.list && !v.open, 3000);
      say(
        v.cur === "o01-need" && v.list && v.box && !v.open && !v.fold && !/[?&]s=/.test(v.url),
        `${Z} N2: "All searches of this need" returns to the box and the list, funnel unfolded as before`,
        v
      );
    });
    /* N3: a line of the list opens that search the same way; N8 speed and requests */
    await step(`${Z} N3 line`, async () => {
      const k = await pg.locator(T + " [data-s-sline]").count();
      const last = mode === "real" ? 0 : k - 1;
      await pg.waitForTimeout(1500);
      await pg.evaluate(
        () => (window.__reqs.length = 0)
      ); /* the saves of the earlier steps land first (the store writes after a pause) */
      const ms = await pg.evaluate(s => window.__t.click(s), `${T} [data-s-sline="${last}"]`);
      const v = await until(pg, v => v.open, 3000);
      const reqs = await pg.evaluate(() => window.__reqs.slice());
      say(
        v.cur === "o01-need" && v.open && v.fold && /tab=searches/.test(v.url),
        `${Z} N3: a line of the list opens that search in the tab`,
        v
      );
      SPEED.push(
        `${Z} a line of the list to the first frame of step 2 (${v.people} people drawn): ${ms.toFixed(1)} ms`
      );
      if (mode === "real")
        say(ms < 150 && v.people > 0, `${Z} N8: a search of 100 people opens in the tab in under 150 ms`, {
          ms,
          people: v.people
        });
      await pg.click(T + " [data-nsx-list]");
      await until(pg, v => v.list, 3000);
      const reqs2 = await pg.evaluate(() => window.__reqs.slice());
      /* the same search opened on today's page of a search, in the same page */
      await pg.evaluate(() => (window.__reqs.length = 0));
      const sq = (v.url.match(/[?&]s=(\d+)/) || [])[1];
      await pg.evaluate(s => {
        window.moonshine.APP.go("o01-searches", null, "state=one&s=" + s);
        window.moonshine.APP.setState("one");
      }, sq);
      await pg.waitForTimeout(900);
      const today = await pg.evaluate(() => window.__reqs.slice());
      const pth = u => {
        try {
          return new URL(u, location.href).pathname;
        } catch (e) {
          return u;
        }
      };
      const extra = reqs2.map(pth).filter(p => !today.map(pth).includes(p));
      say(
        extra.length === 0,
        `${Z} N8: opening and closing a search in the tab makes no request today's page of a search does not make`,
        { tab: reqs2.map(pth), today: today.map(pth) }
      );
      await pg.goBack();
      await until(pg, v => v.cur === "o01-need", 3000);
    });
    /* N3: Run now on a search that never ran opens it there and starts its run there (real mode: the invented search never run) */
    if (mode === "real")
      await step(`${Z} N3 run now`, async () => {
        await toSearches(P);
        const has = await pg.locator(T + " [data-s-runnow]").count();
        if (!has) return say(false, `${Z} N3: a Run now button on the search that never ran`, { has });
        await pg.click(T + " [data-s-runnow]");
        const v = await until(pg, v => v.open, 3000);
        const st = await pg.evaluate(T0 => {
          const e = document.querySelector(T0 + " [data-nsx-open] .o01sr-hd2");
          return e ? e.innerText.replace(/\s+/g, " ") : "";
        }, T);
        say(v.cur === "o01-need" && v.open, `${Z} N3: Run now opens the search in the tab`, { v, st });
        await pg.click(T + " [data-nsx-list]");
        await until(pg, v => v.list, 3000);
      });
    /* N4: the four start windows open over the need, one backdrop; four ways to close; typed text kept; Run search leads to step 1 with the way's label */
    const WAYS = [
      ["similar", "Find similar"],
      ["jd", "Job description"],
      ["boolean", "Boolean"],
      ["manual", "Select manually"]
    ];
    const CLOSES = [
      ["Cancel", async () => pg.click(".o01sheet footer [data-s-close]")],
      ["the cross", async () => pg.click(".o01sheet header button[data-s-close]")],
      ["a click beside the window", async () => pg.mouse.click(6, 300)],
      [
        "Escape",
        async () => {
          await pg.evaluate(
            () => document.activeElement && document.activeElement.blur && document.activeElement.blur()
          );
          await pg.keyboard.press("Escape");
        }
      ]
    ];
    await toSearches(P);
    await pg.fill(T + " [data-s-sq]", "Planner in Ghent");
    for (const [w, label] of WAYS)
      for (const [cn, close] of CLOSES)
        await step(`${Z} N4 ${label} ${cn}`, async () => {
          await pg.click(`${T} [data-s-way="${w}"]`);
          const o = await until(pg, v => v.ov && v.sheet, 3000);
          const cover = await pg.evaluate(() => {
            const ov = document.querySelector(".o01ov:popover-open");
            if (!ov) return null;
            const r = ov.getBoundingClientRect(),
              bd = getComputedStyle(ov, "::backdrop");
            return {
              w: Math.round(r.width),
              h: Math.round(r.height),
              blur: bd.backdropFilter || bd.webkitBackdropFilter,
              bg: bd.backgroundColor
            };
          });
          if (cn === "Cancel" && SHOTS) await shot(pg, `s1-window-${w}-${z}`);
          await close();
          const v = await until(pg, v => !v.sheet, 2000);
          say(
            o.cur === "o01-need" &&
              o.ov &&
              o.url === v.url &&
              cover &&
              cover.w === size[0] &&
              cover.h === size[1] &&
              /blur/.test(cover.blur || "") &&
              v.cur === "o01-need" &&
              !v.sheet &&
              v.ta === "Planner in Ghent" &&
              v.tab === "searches",
            `${Z} N4: ${label} opens over the need (one blurred backdrop over the whole window), ${cn} closes it, the need as it was, typed text kept`,
            { o: { cur: o.cur, ov: o.ov }, cover, v: { cur: v.cur, sheet: v.sheet, ta: v.ta } }
          );
        });
    await step(`${Z} N4 run`, async () => {
      await pg.click(`${T} [data-s-way="manual"]`);
      await until(pg, v => v.sheet, 3000);
      await pg.click(".o01sheet [data-s-run]");
      const v = await until(pg, v => v.read, 6000);
      say(
        v.cur === "o01-need" && v.read && !v.sheet && /Select manually/.test(v.sent || ""),
        `${Z} N4: Run search in Select manually leads to step 1 in the box, with that way's label`,
        v
      );
      await pg.click(T + " [data-nsx-s1] [data-s-edit]");
      await until(pg, v => v.typing, 3000);
    });
    /* N10: Tab reaches the back link and Full screen at step 2 */
    await step(`${Z} N10 keys`, async () => {
      await toSearches(P);
      await pg.click(`${T} [data-s-sline="0"]`);
      await until(pg, v => v.open, 3000);
      await pg.evaluate(T0 => document.querySelector(T0 + " [data-nsx-list]").focus(), T);
      const a = await pg.evaluate(() => document.activeElement && document.activeElement.matches("[data-nsx-list]"));
      await pg.keyboard.press("Tab");
      const c = await pg.evaluate(() => document.activeElement && document.activeElement.matches("[data-nsx-full]"));
      const tabbable = await pg.evaluate(
        T0 =>
          [...document.querySelectorAll(T0 + " [data-nsx-list]," + T0 + " [data-nsx-full]")].every(
            e => e.tabIndex >= 0 && !e.disabled
          ),
        T
      );
      say(a && c && tabbable, `${Z} N10: Tab reaches the back link, then Full screen`, { a, c, tabbable });
    });
    /* N7: the motion's end states; with reduce motion there is none */
    await step(`${Z} N7 motion`, async () => {
      await pg.waitForTimeout(450); /* the end state: after the fold's own motion (0.22 s) */
      const e = await pg.evaluate(() => {
        const f = document.querySelector("#view .o01flow.need");
        return { h: f ? Math.round(f.getBoundingClientRect().height) : 0, fold: f && f.classList.contains("fold") };
      });
      say(e.fold && e.h < 80, `${Z} N7: the funnel's end state at step 2 is its one-line form`, e);
      await pg.click(T + " [data-nsx-list]");
      await pg.waitForTimeout(600);
      const u = await pg.evaluate(() => {
        const f = document.querySelector("#view .o01flow.need");
        return { h: f ? Math.round(f.getBoundingClientRect().height) : 0, fold: f && f.classList.contains("fold") };
      });
      say(!u.fold && u.h > 120, `${Z} N7: the funnel's end state back on the list is the form it had`, u);
    });
    await P.ctx.close();
    await step(`${Z} N7 reduce`, async () => {
      const R = await open(mode, size, { reducedMotion: "reduce" });
      await toSearches(R);
      await R.pg.click(`${T} [data-s-sline="0"]`);
      const live = await R.pg.evaluate(() =>
        document
          .getAnimations()
          .filter(a => a.playState === "running" && a.effect && a.effect.getComputedTiming().duration > 1)
          .map(
            a =>
              ((a.effect.target && a.effect.target.className) || "") +
              ":" +
              (a.animationName || a.transitionProperty || "")
          )
          .slice(0, 6)
      );
      const v = await until(R.pg, v => v.open, 3000);
      say(v.open && live.length === 0, `${Z} N7: with reduce motion, opening a search plays no motion`, {
        open: v.open,
        live
      });
      await R.ctx.close();
    });
  }
/* N11: the New search screen from the top bar works as today (no back button, its own box) */
await step("N11 top bar", async () => {
  const P = await open("sample", SIZES[0]);
  await P.pg.goto(`${P.base}?view=o01-search${P.q}`, { waitUntil: "load" });
  await P.pg.waitForSelector("#view .o01box");
  const v = await at(P.pg);
  say(
    v.cur === "o01-search" && !v.fsBack,
    "N11: New search from the top bar shows its own box and no Back to the need",
    v
  );
  await P.ctx.close();
});
SPEED.forEach(s => console.log("SPEED " + s));
say(errs.length === 0, "no page error", errs.slice(0, 4));
say(outside.length === 0, "no request left localhost", outside.slice(0, 3));
clearTimeout(kill);
await b.close();
console.log(`RESULT ${bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK"}, ${errs.length} page errors`);
process.exit(bad ? 1 : 0);
