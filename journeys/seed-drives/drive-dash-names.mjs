// dash-names: the Dashboard gives names their room and leaves no empty band.
// node drive-dash-names.mjs   APP_BASE sets the app address; REAL=1 leaves out nostore=1 (real mode); SHOTS (a folder) saves one picture per width.
// At 1440x900 a name of 20 letters shows whole in "Per member" and "Per client"; at 1280x800 a name of 16 letters does.
// A longer name ends with an ellipsis and carries its full text in its title. Lines keep one height (a "Per member" line) and sit at
// the top of their card; "This week" puts its figures right under the card's head. The names are invented.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const SHOTS = process.env.SHOTS || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 150000);
const b = await chromium.launch({ headless: true });
let bad = 0;
const errs = [];
const say = (ok, name, r) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r)));
};
/* invented names: 20 letters (1440) and 16 letters (1280), spaces not counted; a name of 34 letters for the ellipsis */
const NAMES = {
  1440: {
    m: ["Maximilian Vercruysse", "Annabelle Wouterswijk", "Gwendoline Hazebrouck", "Bartholomew Lindqvist"],
    c: ["Northbridge Logistics", "Silvermoor Pharmacies", "Copperfield Insurance"]
  },
  1280: {
    m: ["Camille Verhaegen", "Florian Dewachter", "Isabelle Marchand", "Benedikta Wouters"],
    c: ["Brightwater Foods", "Lindenhof Energie", "Kestrel Logistics"]
  }
};
const FIVE = [
  "Wolverhampton Moorland Waterworks",
  "Bramblewood Agricultural Cooperative",
  "Silvermoor Pharmacies International",
  "Copperfield Insurance Brokerage",
  "Northbridge Logistics and Warehousing"
];
const LONG = { m: "Maximiliana Vandenbroucke-Ostergaard", c: "Northbridge Logistics and Warehousing" };
/* cut: the name's own width (a hidden copy beside it, same styles, max-content) is wider than its box, to the subpixel (scrollWidth and clientWidth round to whole pixels and miss a cut under 1 px) */
const CUT =
  "window.__cut = e => { const t = e.firstChild; if (!t) return false; const c = document.createElement(e.tagName); c.className = e.className; c.textContent = t.textContent; c.style.cssText = 'position:absolute;visibility:hidden;width:max-content;max-width:none;white-space:nowrap;overflow:visible'; e.parentNode.appendChild(c); const w = c.getBoundingClientRect().width; c.remove(); return w > e.getBoundingClientRect().width + 0.05; };";
const letters = s => s.replace(/[^A-Za-z]/g, "").length;

/* The title and the text beside it are whole; each legend entry shows 8 letters or more of its client
   (all of a shorter name), its full name in the tip and its figure; the legend never runs under the Client / Source switch; when it goes to a
   second line it sits at the left under the title and the switch stays on the first line, at the right. */
const head = pg =>
  pg.evaluate(() => {
    const B = e => e.getBoundingClientRect(),
      c = document.querySelector(".t-funnel"),
      h = c.querySelector(".mh"),
      t = h.querySelector("h3"),
      m = h.querySelector(".o01ds-hm"),
      l = h.querySelector(".o01ds-leg"),
      sw = h.querySelector(".o01ds-sp");
    if (!c) return { noCard: true };
    if (!l || !sw || !m)
      return {
        noLegend: true,
        empty: !!c.querySelector(".o01ds-empty"),
        text: c.innerText.replace(/\s+/g, " ").trim(),
        title: t ? t.textContent : "",
        titleCut: t ? window.__cut(t) : true,
        fitClass: h.classList.contains("o01ds-h2"),
        needs: ((window.moonshine.O01X && window.moonshine.O01X.needs) || []).length,
        real: !!(window.moonshine.O01X && window.moonshine.O01X.real)
      };
    const w8 = (e, txt) => {
      const x = document.createElement(e.tagName);
      x.className = e.className;
      x.textContent = txt;
      x.style.cssText =
        "position:absolute;visibility:hidden;width:max-content;max-width:none;min-width:0;white-space:nowrap;overflow:visible";
      e.parentNode.appendChild(x);
      const w = B(x).width;
      x.remove();
      return w;
    };
    const ent = [...l.querySelectorAll(":scope > span")].map(s => {
      const nm = s.querySelector(".nm"),
        b = s.querySelector("b"),
        full = nm ? nm.textContent : s.textContent.replace(/\d+$/, ""),
        box = nm || s;
      const need = nm ? w8(nm, full.slice(0, 8)) : 0,
        rb = B(b),
        rl = B(l),
        rc = B(c);
      return {
        name: full,
        tip: nm ? nm.getAttribute("data-tip") || nm.title || "" : "",
        shown: Math.round(B(box).width * 10) / 10,
        need8: Math.round(need * 10) / 10,
        cut: window.__cut(box),
        fig: b ? b.textContent : "",
        figIn:
          !!b &&
          rb.width > 0 &&
          (rb.right <= rl.right + 0.5 ||
            !(rb.right > B(sw).left && rb.left < B(sw).right && rb.bottom > B(sw).top && rb.top < B(sw).bottom)) &&
          rb.right <= rc.right - 1 &&
          rb.left >= rl.left - 0.5
      };
    });
    const rt = B(t),
      rm = B(m),
      rl = B(l),
      rs = B(sw),
      rh = B(h);
    return {
      title: t.textContent,
      titleCut: window.__cut(t),
      hm: m.textContent,
      hmCut: window.__cut(m) || B(m).width < 4,
      ent,
      two: rl.top >= rt.bottom - 1,
      legLeft: Math.round(rl.left - rt.left),
      swTop: Math.round((rs.top + rs.bottom) / 2 - (rt.top + rt.bottom) / 2),
      swRight: Math.round(rh.right - rs.right),
      overlap: !(rl.right <= rs.left + 0.5 || rl.top >= rs.bottom - 0.5 || rl.bottom <= rs.top + 0.5),
      legOver: Math.round(rl.right - rs.left),
      legRight: Math.round(rl.right),
      headRight: Math.round(rh.right),
      swW: Math.round(rs.width),
      swNeed: sw.scrollWidth,
      swIn: rs.right <= B(c).right - 1 && rs.width >= sw.scrollWidth - 0.5 && rs.width > 40
    };
  });
const headSay = (W, what, r) => {
  if (r.noCard) {
    say(false, `${W}, ${what}: the funnel card is on the page`, r);
    return;
  }
  if (r.noLegend) {
    console.log(`FACT ${W}, ${what}: the funnel card draws no legend: ${JSON.stringify(r)}`);
    say(
      r.empty && r.title === "Team funnel" && !r.titleCut && !r.fitClass,
      `${W}, ${what}: with no legend the card shows its empty state, its title whole, and the head is left as it is`,
      r
    );
    return;
  }
  say(r.title === "Team funnel" && !r.titleCut, `${W}, ${what}: the title "Team funnel" is whole`, {
    title: r.title,
    cut: r.titleCut
  });
  say(/needs · /.test(r.hm) && !r.hmCut, `${W}, ${what}: the text beside the title is whole`, {
    hm: r.hm,
    cut: r.hmCut
  });
  say(
    r.ent.length >= 2 && r.ent.every(e => e.fig !== "" && e.figIn),
    `${W}, ${what}: each legend entry shows its figure`,
    r.ent
  );
  say(
    r.ent.every(e => !e.cut || e.shown + 0.5 >= e.need8),
    `${W}, ${what}: a cut client name shows 8 letters or more`,
    r.ent
  );
  say(
    r.ent.every(e => e.tip === e.name),
    `${W}, ${what}: each client name carries its full name in its tip`,
    r.ent.map(e => e.name + " | tip=" + e.tip)
  );
  say(r.swIn, `${W}, ${what}: the Client / Source switch shows whole inside the card`, { w: r.swW, need: r.swNeed });
  say(
    !r.overlap && (r.two ? Math.abs(r.legLeft) <= 2 && Math.abs(r.swTop) <= 3 && r.swRight <= 20 : r.legOver <= 0),
    `${W}, ${what}: the legend stays clear of the switch (${r.two ? "second line, at the left" : "one line"})`,
    r
  );
};
for (const [W, H] of [
  [1440, 900],
  [1280, 800]
]) {
  const N = NAMES[W],
    want = W === 1440 ? 20 : 16;
  if (![...N.m, ...N.c].every(s => letters(s) === want)) {
    console.log("BAD the test's names are not " + want + " letters");
    bad++;
  }
  const pg = await b.newPage({ viewport: { width: W, height: H } });
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  pg.on("console", m => {
    if (m.type() === "error") errs.push(m.text().slice(0, 200));
  });
  if (process.env.REAL === "1")
    await pg.route("**/api/**", r =>
      r.request().method() === "GET"
        ? r.continue()
        : r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
    );
  const u = new URL(APP_BASE);
  u.searchParams.set("view", "o01-dash");
  u.searchParams.set("chrome", "0");
  if (process.env.REAL !== "1")
    u.searchParams.set("nostore", "1"); /* REAL=1: real mode on the invented database, nopdl=1 only */
  u.searchParams.set("nopdl", "1");
  await pg.goto(u.toString(), { waitUntil: "load" });
  await pg.waitForTimeout(1400);
  await pg.evaluate(CUT);
  if (W === 1440) console.log("ADDRESS " + u.toString());
  /* the words, numbers and order of the three tiles, with the names of the data, so a run before and after can be compared */
  const words = await pg.evaluate(() =>
    ["member", "client", "week"].map(
      id =>
        id + ": " + (document.querySelector(".t-" + id) || { innerText: "none" }).innerText.replace(/\s+/g, " ").trim()
    )
  );
  words.forEach(w => console.log(`TEXT ${W} ${w}`));
  headSay(W, "the data's names", await head(pg));
  /* the names of the data show whole */
  /* a name of the data that has no more letters than the width allows shows whole; a longer one may end in an ellipsis and carries its full text in its title */
  const cut0 = await pg.evaluate(
    ([want]) =>
      [...document.querySelectorAll(".o01ds-mr:not(.th) .who b, .o01ds-cr .t b")]
        .filter(e => window.__cut(e))
        .map(e => ({
          t: e.textContent,
          n: e.textContent.replace(/[^A-Za-z]/g, "").length,
          title: e.getAttribute("title") || e.getAttribute("data-tip") || (e.closest("[title]") || {}).title || ""
        }))
        .filter(x => x.n <= want || x.title !== x.t),
    [want]
  );
  say(
    cut0.length === 0,
    `${W}: the names of the data of ${want} letters or fewer show whole in Per member and Per client, a longer cut one carries its full name in its title`,
    cut0
  );
  /* the names of the test, each in its row */
  const set = names =>
    pg.evaluate(([m, c]) => {
      const K = window.moonshine.APP,
        X = window.moonshine.O01X;
      let j = 0;
      K.T.members.forEach(x => {
        if (!x.me && j < m.length) x.n = m[j++];
      });
      const old = [...new Set(X.needs.map(n => n.client))];
      X.needs.forEach(n => {
        const k = old.indexOf(n.client);
        if (k > -1 && k < c.length) n.client = c[k];
      });
      K.redraw();
      return {
        m: j,
        c: Math.min(old.length, c.length),
        needs: X.needs.length,
        count: X.count(X.needs),
        real: !!X.real,
        open: X.needs.map(n => (X.needOpen ? X.needOpen(n) : null)),
        filter: (document.querySelector("[data-s-cli]") || {}).textContent || ""
      };
    }, names);
  const look = () =>
    pg.evaluate(() => {
      const box = e => e.getBoundingClientRect();
      const nm = [...document.querySelectorAll(".o01ds-mr:not(.th) .who b, .o01ds-cr .t b")].map(e => ({
        t: e.firstChild ? e.firstChild.textContent : "",
        cut: window.__cut(e),
        w: Math.round(e.getBoundingClientRect().width * 10) / 10,
        sw: e.scrollWidth,
        title: e.getAttribute("title") || (e.closest("[title]") || { title: "" }).title,
        ell: getComputedStyle(e).textOverflow
      }));
      const rows = sel =>
        [...document.querySelectorAll(sel)].map(e => {
          const r = box(e);
          return { top: Math.round(r.top), bot: Math.round(r.bottom), h: Math.round(r.height) };
        });
      const mr = rows(".o01ds-mr:not(.th)"),
        cr = rows(".o01ds-cr");
      const cols = [...document.querySelectorAll(".o01ds-mr:not(.th)")].map(r =>
        [...r.children].slice(1, 5).map(c => Math.round(box(c).width))
      );
      const hid = [...document.querySelectorAll(".o01ds-mr > *")].filter(
        c => getComputedStyle(c).display === "none"
      ).length;
      const th = [...document.querySelectorAll(".o01ds-mr.th > span")].map(s => ({
        t: s.textContent,
        cut: s.scrollWidth > s.clientWidth + 0.5
      }));
      const card = sel => {
        const c = document.querySelector(sel);
        return c
          ? {
              top: Math.round(box(c).top),
              bot: Math.round(box(c).bottom),
              head: Math.round(box(c.querySelector(".mh")).bottom)
            }
          : null;
      };
      const wk = [...document.querySelectorAll(".o01ds-wk > a")].map(a => {
        const r = box(a.querySelector("small"));
        return { top: Math.round(r.top) };
      });
      const wkb = [...document.querySelectorAll(".o01ds-wk > a")].map(a => Math.round(box(a).bottom));
      return {
        nm,
        mr,
        cr,
        cols,
        hid,
        th,
        mcard: card(".t-member"),
        ccard: card(".t-client"),
        wcard: card(".t-week"),
        wk,
        wkb
      };
    });
  /* The test first shows all clients, as a person would, then renames */
  for (let k = 0; k < 6 && !(await pg.locator("[data-s-cli]").innerText()).includes("All clients"); k++) {
    await pg.click("[data-s-cli]");
    await pg.waitForTimeout(500);
  }
  console.log(`FILTER ${W} ${(await pg.locator("[data-s-cli]").innerText()).trim()}`);
  const did = await set([N.m, N.c]);
  await pg.waitForTimeout(900);
  console.log(`RENAMED ${W} ${JSON.stringify(did)}`);
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `dash-names-${W}-renamed.png`) });
  const r = await look();
  headSay(W, "long names", await head(pg));
  const mine = r.nm.filter(x => [...N.m, ...N.c].includes(x.t));
  say(
    mine.length === did.m + did.c && mine.length > 0 && mine.every(x => !x.cut),
    `${W}: names of ${want} letters show whole in Per member and Per client`,
    mine.filter(x => x.cut || 1).map(x => `${x.t} ${x.w}/${x.sw}`)
  );
  say(
    r.nm.every(x => x.title === x.t),
    `${W}: every name carries its full text in its title`,
    r.nm.filter(x => x.title !== x.t).map(x => x.t + " | title=" + x.title)
  );
  say(
    r.th.length === 5 &&
      r.th.map(x => x.t).join(",") === "Member,Needs,Selected,Waiting,Interviews" &&
      r.th.every(x => !x.cut) &&
      r.hid === 0,
    `${W}: no column of figures is removed or cut`,
    { th: r.th, hidden: r.hid }
  );
  say(
    r.cols.every(c => c[1] >= 40 && c[3] >= 40),
    `${W}: each column with a small bar (Selected, Interviews) keeps 40 px or more`,
    r.cols[0]
  );
  const hm = r.mr.map(x => x.h),
    hc = r.cr.map(x => x.h),
    h0 = hm[0];
  say(
    hm.every(h => Math.abs(h - h0) <= 1) && hc.every(h => Math.abs(h - h0) <= 1),
    `${W}: every line of Per member and Per client has the height of a Per member line`,
    { member: hm, client: hc }
  );
  const tight = rs => rs.every((x, i) => !i || x.top - rs[i - 1].bot <= 4);
  say(tight(r.mr) && tight(r.cr), `${W}: the lines sit one under the other, none stretched apart`, {
    member: r.mr,
    client: r.cr
  });
  say(
    r.ccard && r.cr.length && r.ccard.bot - r.cr[r.cr.length - 1].bot >= 40 && r.cr[0].top - r.ccard.head <= 30,
    `${W}: Per client keeps its lines at the top, the room left at the bottom`,
    { card: r.ccard, rows: r.cr }
  );
  const gap = r.wk.length ? Math.min(...r.wk.map(x => x.top)) - r.wcard.head : 999;
  say(
    r.wk.length === 5 && gap <= 12 && r.wcard.bot - Math.max(...r.wkb) >= 8,
    `${W}: This week puts its figures right under the head (gap ${gap} px), the room left at the bottom`,
    { card: r.wcard, figures: r.wk, bottoms: r.wkb }
  );
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `dash-names-${W}.png`) });
  const five = await pg.evaluate(names => {
    const K = window.moonshine.APP,
      X = window.moonshine.O01X;
    if (X.needs.length < 5) return { needs: X.needs.length };
    X.needs.forEach((n, i) => {
      n.client = names[i % names.length];
    });
    K.redraw();
    return { needs: X.needs.length };
  }, FIVE);
  if (five.needs < 5) console.log(`SKIP ${W}: five clients need five needs; this mode has ${five.needs}`);
  else {
    await pg.waitForTimeout(900);
    const r5 = await head(pg);
    headSay(W, "five long clients", r5);
    say(
      !r5.noLegend && r5.two === true && r5.ent.length === 5,
      `${W}, five long clients: the legend sits on the second line (five entries)`,
      { two: r5.two, n: r5.ent && r5.ent.length, legLeft: r5.legLeft, swTop: r5.swTop, swRight: r5.swRight }
    );
    if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `dash-names-${W}-five.png`) });
  }
  /* a name longer than the room ends with an ellipsis and keeps its full text in its title */
  const dl = await set([[LONG.m], [LONG.c]]);
  await pg.waitForTimeout(
    900
  ); /* real mode on the invented database: one member, the signed-in person, whose name the test leaves */
  const l = (await look()).nm.filter(x => x.t === LONG.m || x.t === LONG.c);
  say(
    l.length === dl.m + dl.c && l.length > 0 && l.every(x => x.cut && x.ell === "ellipsis" && x.title === x.t),
    `${W}: a longer name ends with an ellipsis and carries its full text in its title`,
    l
  );
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `dash-names-${W}-long.png`) });
  await pg.close();
}
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad || errs.length ? 1 : 0);
