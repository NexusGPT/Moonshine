// P1 every need chip shows its need's name: whole, or at least 10 letters before an ellipsis, the whole name in its tip (also when a "+1" follows).
//    the whole name; a name that fits shows whole, with no ellipsis (as the clients list).
// P3 the CRM tile's time is never cut. P4 the tile "Furthest step" (first bar) and the view "In a need" count the same people.
// P5 the page says "the CRM": no "From CRM", "Gone from CRM", "In CRM" in its words, tips or labels.
// SAMPLE_BASE (sample, nostore=1&nopdl=1&copy=1) and REAL_BASE (real mode on the invented database, real=1&nopdl=1, read only); SHOTS=<folder> keeps a picture
// of each mode and size, TAG names them. READ8FILES=<folder> serves screen-people.js and lane-people.css from that folder (e.g. those of a189985b, to see the checks red). Every address carries nopdl=1; no call leaves localhost (a request to another host is counted and fails the run).
import "./lib/env.mjs";
import path from "node:path";
const app = v => (/^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v);
const SAMPLE = app(process.env.SAMPLE_BASE || "http://localhost:5521");
const REAL = app(process.env.REAL_BASE || "http://localhost:5522");
const SHOTS = process.env.SHOTS || "",
  TAG = process.env.TAG || "read8";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 280000);
const b = await chromium.launch({ headless: true });
const errs = [],
  outside = [];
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
      (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600))
  );
};
const MODES = [
  ["sample", SAMPLE + "?view=o01-people&chrome=0&nostore=1&nopdl=1&copy=1"],
  ["real", REAL + "?view=o01-people&chrome=0&real=1&nopdl=1"]
];
const SIZES = [
  [1440, 900],
  [1280, 800]
];
const BADWORD = /\b(?:from|in|into|to|of) CRM\b/i;

const look = pg =>
  pg.evaluate(BW => {
    const BADW = new RegExp(BW, "i"),
      page = document.querySelector(".o01pp-page"),
      head = page && page.querySelector(".o01tr.th:not(.grp)");
    if (!head) return { err: "no table head" };
    const hs = [...head.children],
      col = l => hs.findIndex(h => h.textContent.trim() === l),
      iO = col("Owner") > -1 ? col("Owner") : col("Manager"),
      iN = col("In needs");
    const rows = [...page.querySelectorAll("[data-t-row]:not(.o01pp-sk)")],
      vis = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const fits = (e, s) => {
      const c = document.createElement("canvas").getContext("2d"),
        cs = getComputedStyle(e);
      c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      return c.measureText(s).width;
    };
    /* P1: letters of the need's name a person can read in the chip */
    const P1 = { chips: 0, withPlus: 0, ok: 0, bad: [] };
    if (iN > -1)
      rows.forEach((row, ri) => {
        const c = row.children[iN];
        if (!c || !vis(c)) return;
        const plus = [...c.querySelectorAll(".o01pp-more")].some(vis);
        [...c.querySelectorAll(".o01pp-nd")].filter(vis).forEach(x => {
          P1.chips++;
          if (plus) P1.withPlus++;
          const t = x.getAttribute("data-pp-t") || "",
            e = x.querySelector(".e"),
            tip = x.getAttribute("data-tip") || "";
          let shown = 0;
          if (e && vis(e)) {
            if (e.scrollWidth <= e.clientWidth) shown = e.textContent.length;
            else {
              const w = e.clientWidth;
              let k = 0;
              while (k < t.length && fits(e, t.slice(0, k + 1) + "…") <= w + 0.5) k++;
              shown = k;
            }
          }
          const whole = e && vis(e) && e.scrollWidth <= e.clientWidth && e.textContent === t,
            ok =
              (whole || (shown >= Math.min(10, t.length) && getComputedStyle(e).textOverflow === "ellipsis")) &&
              tip.startsWith(t);
          if (ok) P1.ok++;
          else
            P1.bad.push({
              line: ri + 1,
              letters: t.length,
              shown,
              title: !!(e && vis(e)),
              plus,
              tipHasName: tip.startsWith(t)
            });
        });
      });
    /* P2: Owner cells, one line, whole up to 18 letters, else an ellipsis and a tip; the clients list's rule (one line, ellipsis) */
    const P2 = {
      cells: 0,
      none: 0,
      oneLine: 0,
      cut: 0,
      twoLines: [],
      fitBad: [],
      cutNoTip: [],
      longest: 0,
      ws: "",
      to: ""
    };
    if (iO > -1)
      rows.forEach((row, ri) => {
        const c = row.children[iO];
        if (!c || !vis(c)) return;
        const e = c.querySelector(".o01pp-own .e");
        if (!e) {
          if (c.querySelector(".o01na")) P2.none++;
          return;
        }
        P2.cells++;
        const cs = getComputedStyle(e),
          lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25,
          r = document.createRange();
        r.selectNodeContents(e);
        const lines = new Set([...r.getClientRects()].map(q => Math.round(q.top))).size;
        P2.ws = cs.whiteSpace;
        P2.to = cs.textOverflow;
        const t = e.textContent.trim(),
          cut = e.scrollWidth > e.clientWidth + 0.5;
        P2.longest = Math.max(P2.longest, t.length);
        if (lines <= 1 && e.getBoundingClientRect().height < lh * 1.5) P2.oneLine++;
        else
          P2.twoLines.push({ line: ri + 1, letters: t.length, lines, h: Math.round(e.getBoundingClientRect().height) });
        if (cut) P2.cut++;
        else if (/…/.test(t) || (e.getAttribute("data-tip") || t) !== t)
          P2.fitBad.push({ line: ri + 1, letters: t.length });
        if (cut && ((e.getAttribute("data-tip") || "") !== t || cs.textOverflow !== "ellipsis"))
          P2.cutNoTip.push({ line: ri + 1, letters: t.length, to: cs.textOverflow });
      });
    /* P3: the CRM tile's second line */
    const tile = page.querySelector("[data-pp-copy] .o01pp-t > small"),
      P3 = tile ? { text: tile.textContent, sw: tile.scrollWidth, cw: tile.clientWidth } : null,
      paused = !!page.querySelector("[data-pp-copy][data-pp-paused]");
    /* P4: the first bar of "Furthest step" */
    const st = [...page.querySelectorAll(".o01pp-steps > span")],
      P4 = st.length
        ? {
            first: st[0].querySelector("b").textContent.trim(),
            tip: st[0].getAttribute("data-tip"),
            head: (st[0].closest(".o01pp-k").querySelector(".o01pp-kh small") || {}).textContent
          }
        : null;
    /* P5: every word, tip and label of the page */
    const P5 = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const v = walk.currentNode.nodeValue;
      if (BADW.test(v)) P5.push("text: " + v.trim().slice(0, 80));
    }
    document.querySelectorAll("[data-tip],[title],[aria-label],[placeholder]").forEach(el =>
      ["data-tip", "title", "aria-label", "placeholder"].forEach(a => {
        const v = el.getAttribute(a);
        if (v && BADW.test(v)) P5.push(a + ": " + v.slice(0, 80));
      })
    );
    const bw = page.querySelector(".o01bw");
    return {
      rows: rows.length,
      iO,
      iN,
      P1,
      P2,
      P3,
      paused,
      P4,
      P5: [...new Set(P5)],
      side: bw ? { sw: bw.scrollWidth, cw: bw.clientWidth } : null
    };
  }, BADWORD.source);

/* the count on the view "In a need": a tab at 1440, an item of "More" at 1280 */
async function inNeedView(pg) {
  let t = await pg.evaluate(() => {
    const v = document.querySelector('.o01pp-page [data-t-view="inneed"]');
    return v && v.getClientRects().length ? v.textContent : null;
  });
  if (t === null) {
    const more = pg.locator(".o01pp-page button", { hasText: /^More/ }).first();
    if (await more.count()) {
      await more.click();
      await pg.waitForTimeout(400);
      t = await pg.evaluate(() => {
        const v = document.querySelector('.o01pp-page [data-t-view="inneed"]');
        return v ? v.textContent : null;
      });
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(300);
    }
  }
  const m = t && t.replace(/\s+/g, " ").match(/In a need\s*([\d,]+)/);
  return { text: t, n: m ? +m[1].replace(/,/g, "") : null };
}

for (const [mode, url] of MODES)
  for (const [w, h] of SIZES) {
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    pg.setDefaultTimeout(8000);
    pg.on("request", r => {
      const u = new URL(r.url());
      if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(u.hostname);
    });
    await pg.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, r => r.abort());
    pg.on("pageerror", e => errs.push(mode + " " + w + " PAGEERROR " + String(e).slice(0, 200)));
    if (process.env.READ8FILES) {
      const fs = await import("node:fs");
      await pg.route(/\/app\/app\/ui\/(screen-people\.js|lane-people\.css)(\?|$)/, r => {
        const f = new URL(r.request().url()).pathname.split("/").pop();
        r.fulfill({
          body: fs.readFileSync(path.join(process.env.READ8FILES, f), "utf8"),
          contentType: f.endsWith(".css") ? "text/css" : "text/javascript"
        });
      });
    }
    const at = mode + " " + w + "x" + h;
    try {
      await pg.goto(url, { waitUntil: "load" });
      await pg.waitForFunction(() => document.querySelector(".o01pp-page [data-t-row]:not(.o01pp-sk)"), null, {
        timeout: 15000
      });
      await pg.waitForTimeout(1500);
      const r = await look(pg);
      if (r.err) {
        say(false, at + ": the table is there", r.err);
        await pg.close();
        continue;
      }
      if (mode === "sample")
        say(
          r.P1.chips > 0 && r.P1.bad.length === 0,
          `P1 ${at}: every need chip shows its name whole or with 10 letters or more before an ellipsis, its tip holds the name (${r.P1.chips} chips, ${r.P1.withPlus} beside a "+N", ${r.P1.ok} good)`,
          r.P1.bad.length || !r.P1.chips ? { bad: r.P1.bad.length, first: r.P1.bad.slice(0, 4) } : undefined
        );
      /* real mode on the sample app: its CRM copy names no owner (every Owner cell reads "Not stated") and its import is paused (the tile has no time line) */
      if (mode === "real" && !r.P2.cells && r.P2.none)
        console.log(
          `CANNOT-SHOW P2 ${at}: every Owner cell reads "Not stated" (${r.P2.none} cells): the CRM copy names no owner (not a pass)`
        );
      else
        say(
          r.P2.cells > 0 && !r.P2.twoLines.length && !r.P2.fitBad.length && !r.P2.cutNoTip.length,
          `P2 ${at}: every Owner cell is one line high, a cut name ends with an ellipsis and its tip holds the whole name, a name that fits shows whole (${r.P2.cells} cells, ${r.P2.oneLine} on one line, ${r.P2.cut} cut, longest ${r.P2.longest} letters, white-space ${r.P2.ws}, overflow ${r.P2.to})`,
          r.P2.twoLines.length || r.P2.fitBad.length || r.P2.cutNoTip.length
            ? {
                twoLines: r.P2.twoLines.length,
                first: r.P2.twoLines.slice(0, 3),
                fitBad: r.P2.fitBad.slice(0, 3),
                cutNoTip: r.P2.cutNoTip.slice(0, 3)
              }
            : undefined
        );
      if (mode === "real" && !r.P3 && r.paused)
        console.log(`CANNOT-SHOW P3 ${at}: the import is paused, the CRM tile shows no time (not a pass)`);
      else if (mode === "real")
        say(
          r.P3 && r.P3.sw <= r.P3.cw,
          `P3 ${at}: the CRM tile's time is whole ("${r.P3 && r.P3.text}", scrollWidth ${r.P3 && r.P3.sw}, clientWidth ${r.P3 && r.P3.cw})`,
          r.P3 && r.P3.sw <= r.P3.cw ? undefined : r.P3
        );
      const v = await inNeedView(pg);
      say(
        r.P4 && v.n !== null && +r.P4.first.replace(/,/g, "") === v.n,
        `P4 ${at}: the tile "Furthest step" (first bar ${r.P4 && r.P4.first}, tip "${r.P4 && r.P4.tip}", "${r.P4 && r.P4.head}") and the view "In a need" (${v.n}) count the same people`,
        r.P4 && v.n !== null && +r.P4.first.replace(/,/g, "") === v.n ? undefined : { tile: r.P4, view: v.text }
      );
      /* P5 also reads the Removed pop-up (sample only: real mode is read only, the pop-up is opened and closed with Escape there too, nothing is changed) */
      let pop = [];
      const rm = pg.locator('[data-pp-open="removed"]');
      if (await rm.count()) {
        await rm.click();
        await pg.waitForTimeout(500);
        pop = await pg.evaluate(BW => {
          const B = new RegExp(BW, "i"),
            o = [];
          const wk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (wk.nextNode())
            if (B.test(wk.currentNode.nodeValue)) o.push(wk.currentNode.nodeValue.trim().slice(0, 80));
          document.querySelectorAll("[data-tip],[title],[aria-label]").forEach(el =>
            ["data-tip", "title", "aria-label"].forEach(a => {
              const x = el.getAttribute(a);
              if (x && B.test(x)) o.push(a + ": " + x.slice(0, 80));
            })
          );
          return o;
        }, BADWORD.source);
        await pg.keyboard.press("Escape");
        await pg.waitForTimeout(400);
      }
      const all = [...new Set([...r.P5, ...pop])];
      say(
        !all.length,
        `P5 ${at}: the page and its Removed pop-up say "the CRM" (no "From CRM", "Gone from CRM", "In CRM"; ${all.length} found)`,
        all.length ? all.slice(0, 8) : undefined
      );
      console.log(`INFO ${at} lines ${r.rows} side ${JSON.stringify(r.side)}`);
      if (SHOTS) {
        const f = path.join(SHOTS, TAG + "-" + mode + "-" + w + ".png");
        await pg.screenshot({ path: f });
        console.log("SHOT " + f);
      }
    } catch (e) {
      say(false, at + ": the run reached its end", String(e).slice(0, 300));
    }
    await pg.close();
  }
say(
  !outside.length,
  "no request left localhost (" + outside.length + ")",
  outside.length ? [...new Set(outside)] : undefined
);
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK"));
clearTimeout(kill);
await b.close();
process.exit(bad || errs.length ? 1 : 0);
