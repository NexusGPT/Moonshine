// Bar: at 1440x900 and 1280x800, sample and real mode: no skill chip in the table is cut (scrollWidth against clientWidth), the cut-off skills
// sit whole in one "+N" whose tip lists them, a whole hidden skill would not have fitted, a need chip shows its title whole or cut with at
// Checked on the first lines, again after scrolling down (new lines),
// after the window changes size in the same page, and after the shown columns change (Location hidden, then shown).
// SAMPLE_BASE (sample, nostore=1&nopdl=1&copy=1) and REAL_BASE (real mode on the invented database, real=1&nopdl=1); SHOTS=<folder> keeps a picture
// of each mode and size; TAG names them. No call leaves localhost.
import "./lib/env.mjs";
import path from "node:path";
const app = v => (/^https?:\/\/[^/]+\/?$/.test(v) ? v.replace(/\/?$/, "/app/ui/index.html") : v);
const SAMPLE = app(process.env.SAMPLE_BASE || "http://localhost:5601");
const REAL = app(process.env.REAL_BASE || "http://localhost:5602");
const SHOTS = process.env.SHOTS || "",
  TAG = process.env.TAG || "run";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 280000);
const b = await chromium.launch({ headless: true });
const errs = [];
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
      (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))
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

/* everything the checks read, measured in the page: the skills cells and the needs cells of the lines on screen */
const look = pg =>
  pg.evaluate(() => {
    const page = document.querySelector(".o01pp-page"),
      head = page && page.querySelector(".o01tr.th:not(.grp)");
    if (!head) return { err: "no table head" };
    const hs = [...head.children],
      col = l => hs.findIndex(h => h.textContent.trim() === l);
    const iS = col("Skills"),
      iN = col("In needs"),
      rows = [...page.querySelectorAll("[data-t-row]:not(.o01pp-sk)")];
    const vis = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const inner = c => {
      const cs = getComputedStyle(c),
        r = c.getBoundingClientRect();
      return {
        l: r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth),
        r: r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth)
      };
    };
    const S = { cells: 0, chips: 0, cut: [], ex: [], tipOff: [], plusBad: [], loose: [], over: [], plus: 0, alone: 0 };
    if (iS > -1)
      rows.forEach(row => {
        const c = row.children[iS];
        if (!c || !vis(c)) return;
        const cps = [...c.querySelectorAll(".o01cp")].filter(vis);
        if (!cps.length) return;
        S.cells++;
        const box = inner(c),
          m = cps.find(x => x.classList.contains("m")),
          whole = cps.filter(x => !x.classList.contains("m")),
          name = (row.querySelector(".who b") || {}).textContent || row.dataset.tRow;
        const mW = m
          ? m.getBoundingClientRect().width + (parseFloat(getComputedStyle(m.parentElement).columnGap) || 0)
          : 0;
        whole.forEach(x => {
          S.chips++;
          if (x.scrollWidth > x.clientWidth) {
            const it = {
              name,
              t: x.textContent,
              sw: x.scrollWidth,
              cw: x.clientWidth,
              room: Math.round(box.r - box.l)
            };
            /* design point 1: the first skill shown alone, too wide for the cell beside its "+N" (or alone), may end with an ellipsis, its full text in its tip */
            if (
              whole.length === 1 &&
              x === whole[0] &&
              x.scrollWidth + (x.offsetWidth - x.clientWidth) + mW > box.r - box.l
            )
              S.ex.push(it); /* the chip's whole width: its text and its border */
            else S.cut.push(it);
          }
          if ((x.getAttribute("data-tip") || "") !== x.textContent)
            S.tipOff.push({ name, t: x.textContent, tip: x.getAttribute("data-tip") });
          const r = x.getBoundingClientRect();
          if (r.right > box.r + 0.5 || r.left < box.l - 0.5)
            S.over.push({ name, t: x.textContent, right: Math.round(r.right), box: Math.round(box.r) });
        });
        if (whole.length === 1) S.alone++;
        if (m) {
          S.plus++;
          const k = +m.textContent.replace(/[^\d]/g, ""),
            hid = String(m.getAttribute("data-tip") || "")
              .split(" · ")
              .filter(Boolean),
            mr = m.getBoundingClientRect();
          if (
            !/^\+\d+$/.test(m.textContent) ||
            hid.length !== k ||
            m.scrollWidth > m.clientWidth ||
            mr.right > box.r + 0.5
          )
            S.plusBad.push({ name, t: m.textContent, hid: hid.length, sw: m.scrollWidth, cw: m.clientWidth });
          /* packing: the first hidden skill, drawn as a chip in this cell, would not have fitted in the room left (with the "+N" gone when it was the only one) */
          const par = whole[0].parentElement,
            gap = parseFloat(getComputedStyle(par).columnGap) || 0,
            last = Math.max(...cps.map(x => x.getBoundingClientRect().right));
          const pr = document.createElement("span");
          pr.className = "o01cp";
          pr.textContent = hid[0] || "";
          pr.style.cssText = "position:absolute;visibility:hidden;flex:none;max-width:none";
          par.appendChild(pr);
          const pw0 = pr.getBoundingClientRect().width;
          pr.remove();
          const free = box.r - last + (k === 1 ? mr.width + gap : 0);
          if (hid[0] && free >= pw0 + gap)
            S.loose.push({ name, next: hid[0], free: Math.round(free), need: Math.round(pw0 + gap) });
        }
      });
    const N = {
      cells: 0,
      chips: 0,
      withTitle: 0,
      whole: 0,
      cut10: 0,
      noTitle: 0,
      cut: [],
      tipless: [],
      over: [],
      plus: 0,
      plusBad: [],
      roomy: []
    };
    if (iN > -1)
      rows.forEach(row => {
        const c = row.children[iN];
        if (!c || !vis(c)) return;
        const chips = [...c.querySelectorAll(".o01pp-nd")].filter(vis);
        if (!chips.length) return;
        N.cells++;
        const box = inner(c),
          name = (row.querySelector(".who b") || {}).textContent || row.dataset.tRow;
        chips.forEach(x => {
          N.chips++;
          const e = x.querySelector(".e"),
            tip = x.getAttribute("data-tip") || "",
            r = x.getBoundingClientRect();
          /* "10 letters" is measured: the first 10 letters and "…" drawn in the title's own font */
          const ttl = x.getAttribute("data-pp-t") || (e ? e.textContent : tip.split(", ")[0]),
            ten = (() => {
              const p = document.createElement("span");
              p.className = "e";
              p.textContent = ttl.length > 10 ? ttl.slice(0, 10) + "…" : ttl;
              p.style.cssText = "position:absolute;visibility:hidden;max-width:none;overflow:visible";
              x.appendChild(p);
              const w = p.getBoundingClientRect().width;
              p.remove();
              return w;
            })();
          if (e && vis(e)) {
            N.withTitle++;
            if (e.scrollWidth <= e.clientWidth) N.whole++;
            else {
              const ok =
                getComputedStyle(e).textOverflow === "ellipsis" &&
                e.getBoundingClientRect().width + 0.5 >= ten &&
                tip.startsWith(ttl);
              if (ok) N.cut10++;
              else N.cut.push({ name, t: e.textContent, sw: e.scrollWidth, cw: e.clientWidth, ten: Math.round(ten) });
            }
          } else {
            N.noTitle++;
            if (!tip.startsWith(ttl + ",")) N.tipless.push({ name, tip });
            /* dropped only when 10 letters and "…" would not fit: the room the title could take is the cell's room less the chip without it, its gap, and the "+N" with its gap */
            const cg = parseFloat(getComputedStyle(x).columnGap) || 0,
              m0 = [...c.querySelectorAll(".o01pp-more")].filter(vis)[0],
              pg0 = parseFloat(getComputedStyle(x.parentElement).columnGap) || 0;
            const roomT = box.r - box.l - r.width - cg - (m0 ? m0.getBoundingClientRect().width + pg0 : 0);
            if (roomT >= ten) N.roomy.push({ name, title: ttl, room: Math.round(roomT), ten: Math.round(ten) });
          }
          if (r.right > box.r + 0.5) N.over.push({ name, right: Math.round(r.right), box: Math.round(box.r) });
        });
        const m = [...c.querySelectorAll(".o01pp-more")].filter(vis)[0];
        if (m) {
          N.plus++;
          const mr = m.getBoundingClientRect();
          if (
            !/^Also in /.test(m.getAttribute("data-tip") || "") ||
            m.scrollWidth > m.clientWidth ||
            mr.right > box.r + 0.5
          )
            N.plusBad.push({ name, t: m.textContent });
        }
      });
    const bw = page.querySelector(".o01bw");
    return {
      rows: rows.length,
      iS,
      iN,
      S,
      N,
      side: bw ? { sw: bw.scrollWidth, cw: bw.clientWidth } : null,
      more: !!page.querySelector(".o01nt-mc")
    };
  });

async function checks(pg, where) {
  const r = await look(pg);
  if (r.err) {
    say(false, where + ": the table is there", r.err);
    return;
  }
  say(
    r.iS > -1 && r.S.cells > 0 && r.S.chips > 0,
    where +
      ": skills cells read (" +
      r.rows +
      " lines, " +
      r.S.cells +
      " cells, " +
      r.S.chips +
      " skill chips, " +
      r.S.plus +
      " +N)",
    r.iS > -1 && r.S.cells ? undefined : { iS: r.iS, cells: r.S.cells }
  );
  say(
    r.S.cut.length === 0,
    where +
      ": no skill chip is cut (scrollWidth <= clientWidth), apart from " +
      r.S.ex.length +
      " first chip(s) too wide for the cell (design point 1)" +
      (r.S.ex.length ? " " + JSON.stringify(r.S.ex.slice(0, 3)) : ""),
    r.S.cut.length ? { n: r.S.cut.length, first: r.S.cut.slice(0, 4) } : undefined
  );
  say(
    r.S.tipOff.length === 0,
    where + ": each skill chip's text equals its full text (its tip)",
    r.S.tipOff.length ? r.S.tipOff.slice(0, 3) : undefined
  );
  say(
    r.S.over.length === 0,
    where + ": every skill chip sits inside its cell",
    r.S.over.length ? r.S.over.slice(0, 3) : undefined
  );
  say(
    r.S.plusBad.length === 0,
    where + ": each skills +N is whole and its tip lists exactly the N hidden skills",
    r.S.plusBad.length ? r.S.plusBad.slice(0, 3) : undefined
  );
  say(
    r.S.loose.length === 0,
    where + ": no hidden skill would have fitted whole in the room left",
    r.S.loose.length ? { n: r.S.loose.length, first: r.S.loose.slice(0, 3) } : undefined
  );
  say(
    r.N.cut.length === 0 && r.N.roomy.length === 0,
    where +
      ": each need title is whole or cut with at least 10 letters, and dropped only without room for 10 (" +
      r.N.chips +
      " need chips: " +
      r.N.whole +
      " whole, " +
      r.N.cut10 +
      " cut with 10 letters or more, " +
      r.N.noTitle +
      " in the tip only)",
    r.N.cut.length || r.N.roomy.length ? { cut: r.N.cut.slice(0, 3), roomy: r.N.roomy.slice(0, 3) } : undefined
  );
  say(
    r.N.tipless.length === 0 && r.N.over.length === 0 && r.N.plusBad.length === 0,
    where + ": a need chip without its title carries it in the tip; need chips and +N sit inside the cell",
    r.N.tipless.length || r.N.over.length || r.N.plusBad.length
      ? { tipless: r.N.tipless.slice(0, 2), over: r.N.over.slice(0, 2), plusBad: r.N.plusBad.slice(0, 2) }
      : undefined
  );
  /* At 1280 the table's own design scrolls sideways (fitCols step 3, "N more
     columns"); the list box's scrollWidth must equal the fork point's, measured in logs/fork-chips.log: 1190 at 1440 wide, 1370 at 1280 wide */
  const vw = await pg.evaluate(() => innerWidth),
    FORK = / Location hidden/.test(where)
      ? { 1440: 1190, 1280: 1030 }[vw]
      : { 1440: 1190, 1280: 1370 }[
          vw
        ]; /* with Location hidden every column fits at 1280 on the fork: 1030, no scroll */
  say(
    r.side && r.side.sw === FORK,
    where +
      ": no new sideways scroll (scrollWidth " +
      (r.side && r.side.sw) +
      ", fork point " +
      FORK +
      ", clientWidth " +
      (r.side && r.side.cw) +
      ")",
    r.side && r.side.sw === FORK ? undefined : r.side
  );
  return r;
}

for (const [mode, url] of MODES)
  for (const [w, h] of SIZES) {
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    pg.setDefaultTimeout(8000);
    await pg.route("**/api/v3/ai-reasons**", r => r.abort());
    /* CHIPSFILES=<folder>: screen-people.js and lane-people.css are served from that folder (e.g. those of the fork point), to see the checks red first */
    if (process.env.CHIPSFILES) {
      const fs = await import("node:fs");
      await pg.route(/\/app\/app\/ui\/(screen-people\.js|lane-people\.css)(\?|$)/, r => {
        const f = new URL(r.request().url()).pathname.split("/").pop();
        r.fulfill({
          body: fs.readFileSync(path.join(process.env.CHIPSFILES, f), "utf8"),
          contentType: f.endsWith(".css") ? "text/css" : "text/javascript"
        });
      });
    }
    pg.on("pageerror", e => errs.push(mode + " " + w + " PAGEERROR " + String(e).slice(0, 200)));
    const where = mode + " " + w + "x" + h;
    try {
      await pg.goto(url, { waitUntil: "load" });
      await pg.waitForFunction(() => document.querySelector(".o01pp-page [data-t-row]:not(.o01pp-sk)"), null, {
        timeout: 15000
      });
      await pg.waitForTimeout(900);
      await checks(pg, where);
      if (SHOTS) {
        const f = path.join(SHOTS, TAG + "-" + mode + "-" + w + ".png");
        await pg.screenshot({ path: f });
        console.log("SHOT " + f);
      }
      /* new lines: scroll the list down, the lines drawn there are measured too */
      await pg.evaluate(() => {
        const bw = document.querySelector(".o01pp-page .o01bw");
        if (bw) bw.scrollTop = 2600;
      });
      await pg.waitForTimeout(1200);
      await checks(pg, where + " scrolled");
      await pg.evaluate(() => {
        const bw = document.querySelector(".o01pp-page .o01bw");
        if (bw) bw.scrollTop = 0;
      });
      await pg.waitForTimeout(500);
      /* the shown columns change: Location hidden, then shown again */
      const colTog = async () => {
        await pg.click('[data-t-menu="cols"]');
        await pg.waitForTimeout(250);
        await pg.click('[data-t-col="loc"]');
        await pg.waitForTimeout(300);
        await pg.keyboard.press("Escape");
        await pg.waitForTimeout(700);
      };
      await colTog();
      const hid = await pg.evaluate(() =>
        [...document.querySelectorAll(".o01pp-page .o01tr.th:not(.grp)>.bc")].some(
          h => h.textContent.trim() === "Location"
        )
      );
      say(!hid, where + ": Location hidden from the Columns menu", hid ? "still shown" : undefined);
      await checks(pg, where + " Location hidden");
      await colTog();
      /* the window changes size in the same page */
      const [w2, h2] = w === 1440 ? [1280, 800] : [1440, 900];
      await pg.setViewportSize({ width: w2, height: h2 });
      await pg.waitForTimeout(1200);
      await checks(pg, where + " resized to " + w2 + "x" + h2);
    } catch (e) {
      say(false, where + ": the run reached its end", String(e).slice(0, 300));
    }
    await pg.close();
  }
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK"));
clearTimeout(kill);
await b.close();
process.exit(bad || errs.length ? 1 : 0);
