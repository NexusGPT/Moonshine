// A click on a person's line of a need page opens the person beside the table. The panel is docked as on the People page and the clients list:
// from the top bar to the window's foot, flush with the window's right edge, square, one grey line on its left (no line on top, no shadow).
// Steps NP1 to NP5 (contract lines 1 to 5) run in sample mode (APP_BASE, the sample front) and in real mode (APP_REAL, a real-mode front whose
// store is answered inside the page from the invented fixtures/need-real-people-store.json, as drive-need-real-people.mjs does), at 1440x900 and
// 1280x800. NP6 (contract line 6) opens a person on a need of 200 invented people made in the page and writes the time. Every address carries nopdl=1.
// NP_FILES=<folder> serves screen-need.js and lane-need.css from that folder (the red run). NP_OUT=<folder> writes the text of each opened panel there (to compare the panel's content before and after a change) and the pictures.
// Prints one line per step (OK / BAD) and a last line "RESULT all N steps OK" or "RESULT k of N steps BAD"; exits 1 on a bad step.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE = process.env.APP_BASE || "http://localhost:5225/app/ui/index.html";
const REALB = process.env.APP_REAL || "http://localhost:5226/app/ui/index.html";
const OUT = process.env.NP_OUT || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const b = await chromium.launch({ headless: true });
const docs = JSON.parse(fs.readFileSync(path.join(here, "fixtures/need-real-people-store.json"), "utf8"));
let bad = 0,
  n = 0;
const errs = [];
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500)));
};
const ROWS = "#view .o01tb.ppl [data-t-row]";
const PN = "#view .o01nd aside.o01pn.person";
const shot = (pg, f) => (OUT ? pg.screenshot({ path: path.join(OUT, f) }).catch(() => {}) : null);

async function page(mode, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  pg.on("pageerror", e => errs.push(mode + " " + w + " PAGEERROR " + String(e).slice(0, 200)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  /* NP_FILES=<folder> serves the two files of this lane (screen-need.js, lane-need.css) from that folder, e.g. those of commit 73dbdfa, to see the steps red first */
  if (process.env.NP_FILES)
    await pg.route(/\/app\/app\/ui\/(screen-need\.js|lane-need\.css)(\?|$)/, r => {
      const f = new URL(r.request().url()).pathname.split("/").pop();
      r.fulfill({
        body: fs.readFileSync(path.join(process.env.NP_FILES, f), "utf8"),
        contentType: f.endsWith(".css") ? "text/css" : "text/javascript"
      });
    });
  if (mode === "real")
    await pg.route(
      u => new URL(u).pathname.startsWith("/api/"),
      async r => {
        const q = r.request(),
          p = new URL(q.url()).pathname,
          m = q.method(),
          J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
        if (p === "/api/v3/boot") return J(404, {});
        if (p === "/api/v3/state" && m === "GET")
          return J(200, { docs, at: {}, me: { userId: "u-test", email: "test.inv@example.test" } });
        if (p.startsWith("/api/v3/state/") && m === "GET") {
          const k = decodeURIComponent(p.split("/").pop());
          return k in docs ? J(200, { value: docs[k], at: "t0" }) : J(404, {});
        }
        if (p.startsWith("/api/v3/state/") && m === "PUT") return J(200, { ok: true, at: "t1" });
        if (p.startsWith("/api/v3/crm"))
          return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
        if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [] });
        return J(503, {});
      }
    );
  return { ctx, pg };
}
async function openNeed(pg, mode) {
  if (mode === "sample")
    await pg.goto(SAMPLE + "?view=o01-need&tab=people&chrome=0&nostore=1&nopdl=1", { waitUntil: "load" });
  else {
    await pg.goto(REALB + "?view=o01-need&real=1&chrome=0&nopdl=1&store=needpanel1", { waitUntil: "load" });
    await pg.waitForTimeout(1500);
    await pg.evaluate(() => {
      const X = window.moonshine.O01X,
        i = X.needs.findIndex(q => (q.people || []).length >= 2);
      X.ui.open = i;
      X.open = X.needs[i];
      X.critReload && X.critReload();
      window.moonshine.APP.go("o01-needs");
      window.moonshine.APP.go("o01-need");
    });
    await pg.waitForTimeout(800);
    await pg.click('#view [data-s-tab="people"]', { timeout: 4000 }).catch(() => {});
  }
  await pg.waitForFunction(s => document.querySelectorAll(s).length >= 2, ROWS, { timeout: 20000 });
  await pg.waitForTimeout(700);
}
/* the measure of step R6-Q6 of drive-people-r6.mjs, on the need page's panel; plus the colour of the left line and the shadow */
const shape = pg =>
  pg.evaluate(PN => {
    const p = document.querySelector(PN);
    if (!p) return null;
    const r = p.getBoundingClientRect(),
      cs = getComputedStyle(p),
      top = document.querySelector(".main > .top"),
      tb = top ? top.getBoundingClientRect().bottom : 0;
    const probe = document.createElement("i");
    probe.style.color = "var(--line)";
    p.appendChild(probe);
    const line = getComputedStyle(probe).color;
    probe.remove();
    return {
      top: Math.round(r.top),
      bar: Math.round(tb),
      right: Math.round(r.right),
      win: innerWidth,
      bottom: Math.round(r.bottom),
      wh: innerHeight,
      rad: [
        cs.borderTopLeftRadius,
        cs.borderTopRightRadius,
        cs.borderBottomLeftRadius,
        cs.borderBottomRightRadius
      ].join(" "),
      bl: cs.borderLeftWidth + " " + cs.borderLeftStyle,
      blc: cs.borderLeftColor,
      line,
      bt: cs.borderTopWidth,
      br: cs.borderRightWidth,
      bb: cs.borderBottomWidth,
      sh: cs.boxShadow
    };
  }, PN);
const shapeOk = q =>
  !!q &&
  q.top === q.bar &&
  q.right === q.win &&
  q.bottom === q.wh &&
  /^0px 0px 0px 0px$/.test(q.rad) &&
  /^1px solid$/.test(q.bl) &&
  q.blc === q.line &&
  q.bt === "0px" &&
  q.br === "0px" &&
  q.bb === "0px" &&
  q.sh === "none";
/* the table: every head cell's width, the box of the table, the mark "N more columns", sideways scroll */
const table = pg =>
  pg.evaluate(PN => {
    const bw = document.querySelector("#view .o01nd .o01bw"),
      p = document.querySelector(PN),
      scr = document.querySelector("#view .scr"),
      m = document.querySelector("#view [data-t-mc]");
    const R = bw.getBoundingClientRect(),
      hs = [...document.querySelectorAll("#view .o01tb.ppl .o01tr.th:not(.grp) > .bc")];
    return {
      widths: hs.map(x => Math.round(x.getBoundingClientRect().width)).join(","),
      bwR: Math.round(R.right),
      bwL: Math.round(R.left),
      pnL: p ? Math.round(p.getBoundingClientRect().left) : null,
      mark: m && !m.hidden && m.getClientRects().length ? m.textContent.trim() : null,
      markR: m && !m.hidden ? Math.round(m.getBoundingClientRect().right) : null,
      sx: document.scrollingElement.scrollWidth > innerWidth || (scr ? scr.scrollWidth > scr.clientWidth + 1 : false)
    };
  }, PN);
const rowIds = pg => pg.evaluate(s => [...document.querySelectorAll(s)].map(r => r.dataset.tRow), ROWS);
const openRow = async (pg, k) => {
  const ids = await rowIds(pg);
  await pg.click(`${ROWS.replace("[data-t-row]", `[data-t-row="${ids[k]}"]`)} .bc:nth-child(4)`);
  return ids[k];
};
const anims = pg =>
  pg.evaluate(PN => {
    const p = document.querySelector(PN);
    if (!p) return null;
    return p.getAnimations().map(a => ({
      d: a.effect.getTiming().duration,
      props: [
        ...new Set(
          a.effect
            .getKeyframes()
            .flatMap(k => Object.keys(k))
            .filter(x => !["offset", "easing", "composite", "computedOffset"].includes(x))
        )
      ]
        .sort()
        .join("+"),
      name: a.animationName || ""
    }));
  }, PN);

for (const mode of ["sample", "real"])
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const at = mode + " " + w + "x" + h;
    const { ctx, pg } = await page(mode, w, h);
    try {
      await openNeed(pg, mode);
      const R = Math.min(
        2,
        (await rowIds(pg)).length - 2
      ); /* the third line in sample mode; the first of two in real mode, so that j has a next person */
      const t0 = await table(pg);
      /* NP1 and NP5 entry: open a person */
      const id0 = await openRow(pg, R);
      await pg.waitForSelector(PN);
      const a0 = await anims(pg);
      await pg.waitForTimeout(80);
      const tMid = await table(pg);
      await pg.waitForTimeout(700);
      const q = await shape(pg),
        t1 = await table(pg);
      if (mode === "sample" || w === 1440) await shot(pg, `need-panel-${mode}-${w}.png`);
      /* the panel's content, as a hash of its text and of its parts (no name is written to a file) */
      if (OUT)
        fs.appendFileSync(
          path.join(OUT, "panel-content.txt"),
          `${mode} ${w} ` +
            (await pg
              .evaluate(PN => {
                const p = document.querySelector(PN);
                return JSON.stringify({
                  parts: [...p.children].map(c => c.tagName.toLowerCase() + "." + c.className),
                  buttons: p.querySelectorAll("button").length,
                  crit: p.querySelectorAll(".o01cr").length,
                  chars: p.innerText.length
                });
              }, PN)
              .then(j => j + " sha256=")) +
            crypto
              .createHash("sha256")
              .update(await pg.evaluate(PN => document.querySelector(PN).innerText, PN))
              .digest("hex")
              .slice(0, 16) +
            "\n"
        );
      say(
        shapeOk(q),
        `NP1 ${at} the panel runs from the top bar to the window's foot, flush right, square, a 1 px grey line on its left only, no shadow`,
        q
      );
      /* NP1b: the page scrolled to its foot, the panel stays docked */
      await pg.evaluate(() => {
        const s = document.querySelector("#view .scr");
        s.scrollTop = s.scrollHeight;
      });
      await pg.waitForTimeout(250);
      const qs = await shape(pg),
        sc = await pg.evaluate(() => {
          const s = document.querySelector("#view .scr");
          return { st: s.scrollTop, sh: s.scrollHeight, ch: s.clientHeight };
        });
      say(
        shapeOk(qs),
        `NP1b ${at} the page scrolled to its foot (${sc.st} px): the panel still runs from the top bar to the window's foot`,
        { ...qs, ...sc }
      );
      await pg.evaluate(() => {
        document.querySelector("#view .scr").scrollTop = 0;
      });
      await pg.waitForTimeout(200);
      /* NP2 the columns keep their widths; the mark; no sideways scroll; the table ends left of the panel's line */
      say(
        t1.widths === t0.widths &&
          !!t1.mark &&
          /more column/.test(t1.mark) &&
          !t1.sx &&
          t1.bwR <= t1.pnL &&
          t1.markR <= t1.pnL &&
          !t0.sx,
        `NP2 ${at} with the panel open every column keeps its width, the mark "N more columns" shows left of the panel, the page never scrolls sideways`,
        { noPanel: t0, open: t1 }
      );
      /* NP3 header and footer stay, the body scrolls; one .o01pn on the page */
      const n3 = await pg.evaluate(PN => {
        const p = document.querySelector(PN),
          P = p.getBoundingClientRect(),
          hd = p.querySelector(":scope > header"),
          ft = p.querySelector(":scope > footer"),
          bd = p.querySelector(":scope > .o01pb");
        const box = () => ({
          h: Math.round(hd.getBoundingClientRect().top),
          f: ft ? Math.round(ft.getBoundingClientRect().bottom) : null
        });
        const before = box();
        bd.scrollTop = bd.scrollHeight;
        const after = box(),
          moved = bd.scrollTop;
        return {
          all: document.querySelectorAll("#view .o01pn").length,
          before,
          after,
          pTop: Math.round(P.top),
          pBot: Math.round(P.bottom),
          win: innerHeight,
          oy: getComputedStyle(bd).overflowY,
          moved,
          over: bd.scrollHeight > bd.clientHeight
        };
      }, PN);
      say(
        n3.all === 1 &&
          n3.before.h === n3.after.h &&
          n3.before.f === n3.after.f &&
          n3.before.h >= n3.pTop &&
          n3.after.f != null &&
          n3.after.f <= n3.win &&
          n3.after.f >= n3.win - 1 &&
          n3.after.f >= n3.pBot - 1 &&
          n3.oy === "auto",
        `NP3 ${at} the panel's header stays at its top and its footer at the window's foot while its body scrolls; the panel is the page's only .o01pn`,
        n3
      );
      /* NP5 entry: the clients list's motion (0.2 s, transform and opacity only); the columns do not move after it */
      say(
        !!a0 &&
          a0.length === 1 &&
          a0[0].d === 200 &&
          a0[0].props === "opacity+transform" &&
          tMid.widths === t1.widths &&
          tMid.bwR === t1.bwR,
        `NP5 ${at} the panel enters in 0.2 s by transform and opacity only, and the table's columns do not move after the entry`,
        { a0, mid: tMid.widths === t1.widths, bwMid: tMid.bwR, bwEnd: t1.bwR }
      );
      /* NP4 what worked before: the place mark, j and k (no entry on a change of person), s and x, the cross, Escape, the expand button; the panel keeps its shape */
      const pg0 = await pg.evaluate(PN => (document.querySelector(PN + " .o01nt-pg") || {}).textContent || null, PN);
      await pg.keyboard.press("j");
      await pg.waitForTimeout(60);
      const aj = await anims(pg);
      await pg.waitForTimeout(500);
      const pj = await pg.evaluate(PN => (document.querySelector(PN + " .o01nt-pg") || {}).textContent || null, PN),
        qj = await shape(pg);
      await pg.keyboard.press("k");
      await pg.waitForTimeout(500);
      const pk = await pg.evaluate(PN => (document.querySelector(PN + " .o01nt-pg") || {}).textContent || null, PN);
      const nOf = s => (s ? +s.split(" of ")[0] : null);
      say(
        /^\d+ of \d+$/.test(pg0 || "") && nOf(pj) === nOf(pg0) + 1 && nOf(pk) === nOf(pg0) && shapeOk(qj),
        `NP4a ${at} the place mark shows, j moves to the next person and k back, in the docked panel`,
        { pg0, pj, pk, qj }
      );
      say(
        Array.isArray(aj) && aj.length === 0,
        `NP5b ${at} a change of person inside the open panel plays no entry`,
        aj
      );
      const foot0 = await pg.evaluate(
        PN =>
          document.querySelector(PN + " > footer").outerHTML.length +
          ":" +
          ((document.querySelector(PN + " .tt b") || {}).textContent || "").length,
        PN
      );
      await pg.keyboard.press("s");
      await pg.waitForTimeout(500);
      const s1 = await pg.evaluate(PN => {
          const p = document.querySelector(PN);
          return p
            ? {
                rs: !!p.querySelector("[data-s-rspanel]"),
                f:
                  p.querySelector(":scope > footer").outerHTML.length +
                  ":" +
                  ((p.querySelector(".tt b") || {}).textContent || "").length
              }
            : null;
        }, PN),
        qsS = await shape(pg);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(400);
      await pg.keyboard.press("x");
      await pg.waitForTimeout(500);
      const x1 = await pg.evaluate(PN => {
        const p = document.querySelector(PN);
        return p
          ? p.querySelector(":scope > footer").outerHTML.length +
              ":" +
              ((p.querySelector(".tt b") || {}).textContent || "").length +
              ":" +
              !!p.querySelector("[data-s-rspanel]")
          : "closed";
      }, PN);
      say(
        !!s1 && s1.rs && x1 !== foot0 + ":false" && shapeOk(qsS),
        `NP4b ${at} s asks for the reason of the selection of the open person in the docked panel's footer, x acts on the open person`,
        { foot0, s1, x1, qsS }
      );
      await openNeed(pg, mode);
      await openRow(pg, R);
      await pg.waitForSelector(PN);
      await pg.waitForTimeout(500);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(500);
      const e1 = { gone: !(await pg.locator(PN).count()), t: await table(pg) };
      await openRow(pg, R);
      await pg.waitForSelector(PN);
      await pg.waitForTimeout(500);
      const qc = await shape(pg);
      await pg.click(PN + " [data-s-close]");
      await pg.waitForTimeout(500);
      const c1 = { gone: !(await pg.locator(PN).count()), t: await table(pg) };
      say(
        e1.gone &&
          c1.gone &&
          e1.t.widths === t0.widths &&
          c1.t.widths === t0.widths &&
          e1.t.bwR === t0.bwR &&
          c1.t.bwR === t0.bwR &&
          shapeOk(qc),
        `NP4c ${at} Escape and the cross close the docked panel and the table gets its full width back`,
        { e1: { gone: e1.gone, bwR: e1.t.bwR }, c1: { gone: c1.gone, bwR: c1.t.bwR }, full: t0.bwR, qc }
      );
      await openRow(pg, R);
      await pg.waitForSelector(PN);
      await pg.waitForTimeout(500);
      const qx = await shape(pg);
      await pg.click(PN + ' [data-go="o01-profile"]');
      await pg.waitForTimeout(1200);
      const cur = await pg.evaluate(() => document.body.dataset.cur);
      say(
        cur === "o01-profile" && shapeOk(qx),
        `NP4d ${at} the expand button of the docked panel opens the full page of the person`,
        { cur, qx }
      );
      /* NP5c no entry under reduced motion, nor under html.still */
      await openNeed(pg, mode);
      await pg.emulateMedia({ reducedMotion: "reduce" });
      await openRow(pg, R);
      await pg.waitForSelector(PN);
      const ar = await anims(pg);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(300);
      await pg.emulateMedia({ reducedMotion: "no-preference" });
      await pg.evaluate(() => document.documentElement.classList.add("still"));
      await openRow(pg, R);
      await pg.waitForSelector(PN);
      const as = await anims(pg);
      await pg.evaluate(() => document.documentElement.classList.remove("still"));
      say(
        Array.isArray(ar) &&
          ar.length === 0 &&
          Array.isArray(as) &&
          as.length === 0 &&
          Array.isArray(a0) &&
          a0.length === 1,
        `NP5c ${at} no entry motion under prefers-reduced-motion: reduce nor under html.still (and one with motion allowed)`,
        { reduce: ar, still: as, allowed: a0 }
      );
    } catch (e) {
      say(false, `NP ${at} steps stopped`, String(e).slice(0, 300));
    }
    await ctx.close();
  }

/* NP6 speed: a need of 200 invented people made in the page; one click opens a person; the long frames are counted */
{
  const { ctx, pg } = await page("sample", 1440, 900);
  try {
    await openNeed(pg, "sample");
    await pg.evaluate(() => {
      const X = window.moonshine.O01X,
        K = window.moonshine.APP,
        base = K.P.length;
      for (let i = 0; K.P.length < 200; i++) {
        const src = K.P[i % base],
          c = JSON.parse(JSON.stringify(src));
        c.id = "np6-" + i;
        c.name = "Invented Person " + i;
        c.short = "Invented P. " + i;
        K.P.push(c);
      }
      const t = X.needs[0],
        z = {};
      Object.keys(t).forEach(k => {
        const v = t[k];
        z[k] = typeof v === "number" ? 0 : typeof v === "boolean" ? false : Array.isArray(v) ? [] : "";
      });
      const nn = Object.assign(z, {
        need: "Invented need of two hundred",
        client: "Invented Client",
        state: "running",
        mine: true,
        i: X.needs.length,
        g: 9,
        tone: "soft",
        col: "#aab2bd",
        own: [],
        people: K.P.slice(0, 200).map(p => K.idx(p))
      });
      X.needs.push(nn);
      X.open = nn;
      X.ui.open = nn.i;
      K.go("o01-need");
    });
    await pg.waitForTimeout(1500);
    await pg.click('#view [data-s-tab="people"]', { timeout: 4000 }).catch(() => {});
    await pg.waitForTimeout(800);
    const rowsN = await pg.evaluate(() => {
      const X = window.moonshine.O01X;
      return (X.open.people || []).length;
    });
    await pg.evaluate(() => {
      window.__lf = [];
      try {
        new PerformanceObserver(l => l.getEntries().forEach(e => window.__lf.push(Math.round(e.duration)))).observe({
          type: "long-animation-frame",
          buffered: false
        });
      } catch (e) {
        window.__lf = null;
      }
    });
    const ids = await rowIds(pg);
    const m = await pg.evaluate(
      ([s, id]) =>
        new Promise(res => {
          const cell = document.querySelector(`${s.replace("[data-t-row]", `[data-t-row="${id}"]`)} .bc:nth-child(4)`);
          const t0 = performance.now();
          cell.click();
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const t1 = performance.now();
              setTimeout(
                () =>
                  res({
                    paint: Math.round(t1 - t0),
                    open: !!document.querySelector("#view aside.o01pn.person"),
                    long: window.__lf
                  }),
                400
              );
            })
          );
        }),
      [ROWS, ids[5]]
    );
    const over = Array.isArray(m.long) ? m.long.filter(x => x > 50).length : null;
    console.log(
      "NP6 MEASURE people=" +
        rowsN +
        " clickToPaintMs=" +
        m.paint +
        " longFramesMs=" +
        JSON.stringify(m.long) +
        " framesOver50=" +
        over
    );
    say(
      rowsN === 200 && m.open && over != null && over <= 1,
      `NP6 a need of 200 invented people: one click opens a person with at most one frame over 50 ms`,
      { rowsN, ...m, over }
    );
  } catch (e) {
    say(false, "NP6 steps stopped", String(e).slice(0, 300));
  }
  await ctx.close();
}
say(errs.length === 0, "NP7 no page error in any step", errs.slice(0, 4));
console.log("RESULT " + (bad ? bad + " of " + n + " steps BAD" : "all " + n + " steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
