// node journeys/v3/drive-needs-late-card.mjs   the card of CRM requests on "No need yet", drawn as designed whatever the order.
// His picture: the block right of
// centre, the card's title on three lines, the first request on the head's line and cut at the right edge. After a reload: as designed.
// A FRESH page in real mode, no need in the store, at 1440x900 and 1280x800, in two orders:
//   late:  the requests route is held until "No need yet" is drawn, then answers three invented requests (the box joins the drawn screen);
//   early: the requests are already loaded when Needs is drawn again (Home, then Needs, in the page).
// Checks (the design): the block's centre within 4 px of the content area's (#view) centre; the card's head one line (under 60 px, the title one
// line); the three requests are rows under the head (each row's top below the head's bottom), none cut at the card's right edge; "See all" at the
// right end of the head. Every /api route is answered by this test from memory (the store too, so the address carries nopdl=1); a host that is not localhost is aborted. Invented data only.
// APP_REAL: the real-mode front (default http://localhost:5295/app/ui/index.html). OUT=<folder> writes the pictures.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const REALB = process.env.APP_REAL || "http://localhost:5295/app/ui/index.html";
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number)),
  ORDERS = (process.env.ORDERS || "late,early").split(",");
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 300000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(3) +
      " " +
      l +
      (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700))
  );
};
const RQ = [
  {
    id: "opportunity:910001",
    title: "Invented Request North",
    client: { name: "Invented Client Five" },
    received: "2026-12-02"
  },
  {
    id: "opportunity:910002",
    title: "Invented Request South",
    client: { name: "Invented Client Six" },
    received: "2026-11-28"
  },
  {
    id: "opportunity:910003",
    title: "Invented Request East",
    client: { name: "Invented Client Seven" },
    received: "2026-11-21"
  }
];
async function world(order, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }),
    p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  let open;
  const gate = new Promise(r => {
    open = r;
  });
  if (order !== "late") open();
  const W = {
    p,
    ctx,
    errs: [],
    outside: [],
    other: [],
    db: {},
    rqAsked: 0,
    rqBodies: [],
    rqAnswered: 0,
    rqAnsweredAt: null,
    freeze: false,
    open
  };
  p.on("pageerror", e => W.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      W.outside.push(new URL(r.request().url()).hostname);
      r.abort();
    }
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        U = new URL(q.url()),
        pa = U.pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/copy/requests") {
        W.rqAsked++;
        W.rqBodies.push(q.postData() || "");
        if (W.freeze)
          return; /* early order: an ask after the freeze is never answered, so a card seen then was drawn from the requests already loaded */
        await gate;
        W.rqAnswered++;
        W.rqAnsweredAt = Date.now();
        return J(200, { mode: "real", available: true, requests: RQ, total: 12 });
      }
      if (/crm/i.test(pa) && pa !== "/api/v3/crm")
        return J(503, { error: { code: "unavailable", message: "no CRM in this test" } });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: false, reason: "no CRM in this test" });
      if (pa === "/api/v3/boot")
        return J(404, { error: { code: "not-found", message: "the store of this test answers on the state route" } });
      if (pa === "/api/v3/state" && q.method() === "GET") {
        const skip = (U.searchParams.get("skip") || "").split(",").filter(Boolean),
          ks = Object.keys(W.db).filter(k => !skip.some(x => k.startsWith(x)));
        return J(200, {
          docs: Object.fromEntries(ks.map(k => [k, W.db[k]])),
          at: Object.fromEntries(ks.map(k => [k, "t0"])),
          me: { userId: "u-test", email: "person3@example.test" }
        });
      }
      if (pa.startsWith("/api/v3/state/")) {
        const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          try {
            W.db[k] = JSON.parse(q.postData() || "{}").value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, key: k, at: "t1" });
        }
        return W.db[k]
          ? J(200, { key: k, value: W.db[k], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no such key" } });
      }
      W.other.push(q.method() + " " + pa);
      return J(404, { error: { code: "not-found", message: "not answered in this test" } });
    }
  );
  return W;
}
/* the measures of the drawn block, by the page's own boxes */
const geo = p =>
  p.evaluate(() => {
    const R = e => (e ? e.getBoundingClientRect() : null),
      v = document.querySelector("#view"),
      bx = document.querySelector("#view [data-e29-needs] .e29-box"),
      card = document.querySelector("#view [data-e29-rq]"),
      hd = card && card.querySelector(".hd"),
      all = card && card.querySelector("[data-e29-all]"),
      rows = card ? [...card.querySelectorAll(".e29-ln")] : [],
      vr = R(v),
      br = R(bx),
      cr = R(card),
      hr = R(hd),
      ar = R(all);
    let titleLines = null;
    if (hd) {
      const t = [...hd.childNodes].find(
        x => x.nodeType === 3 && x.textContent.trim()
      ); /* the head's own title text, by its place, not its words (the wording changed in d87cb73b: "From CRM") */
      if (t) {
        const rg = document.createRange();
        rg.selectNodeContents(t);
        titleLines = new Set([...rg.getClientRects()].map(r => Math.round(r.top))).size;
      }
    }
    return {
      real: !!(window.moonshine.O01X && window.moonshine.O01X.real),
      needs: window.moonshine.O01X ? window.moonshine.O01X.needs.filter(Boolean).length : -1,
      empty: !!bx,
      card: !!card,
      cardClass: card ? card.className : null,
      mid: br && vr ? Math.round((br.left + br.right) / 2 - (vr.left + vr.right) / 2) : null,
      boxW: br ? Math.round(br.width) : null,
      cardW: cr ? Math.round(cr.width) : null,
      headH: hr ? Math.round(hr.height) : null,
      titleLines,
      allGap: ar && hr ? Math.round(hr.right - ar.right) : null,
      allRight: ar && cr ? Math.round(cr.right - ar.right) : null,
      rows: rows.map(l => {
        const r = R(l);
        return {
          top: Math.round(r.top),
          below: hr ? r.top >= hr.bottom - 1 : null,
          cut: cr ? r.right > cr.right + 1 || l.scrollWidth > l.clientWidth + 1 : null
        };
      })
    };
  });
const good = g =>
  g.real &&
  g.needs === 0 &&
  g.empty &&
  g.card &&
  Math.abs(g.mid) <= 4 &&
  g.headH != null &&
  g.headH < 60 &&
  g.titleLines === 1 &&
  g.rows.length === 3 &&
  g.rows.every(r => r.below === true && r.cut === false) &&
  g.allGap != null &&
  g.allGap <= 24 &&
  g.allRight != null &&
  g.allRight <= 24;
for (const order of ORDERS)
  for (const [w, h] of SIZES) {
    const Z = `${order} ${w}x${h}`,
      W = await world(order, w, h),
      p = W.p;
    try {
      if (order === "late") {
        await p.goto(REALB + "?view=o01-needs&nopdl=1", { waitUntil: "load" });
        await p.waitForSelector("#view [data-e29-needs] .e29-box", { timeout: 15000 });
        await p.waitForTimeout(300);
        const pre = await p.evaluate(() => ({
          drawn: !!document.querySelector("#view [data-e29-needs]"),
          card: !!document.querySelector("#view [data-e29-rq]")
        }));
        say(
          pre.drawn && !pre.card && W.rqAsked > 0 && W.rqAnsweredAt === null,
          `${Z}: "No need yet" is drawn while the requests route is held`,
          { ...pre, asked: W.rqAsked }
        );
        W.open();
        await p.waitForSelector("#view [data-e29-rq] .e29-ln", { timeout: 15000 });
        await p.waitForTimeout(900);
      } else {
        await p.goto(REALB + "?view=o01-needs&nopdl=1", { waitUntil: "load" });
        await p.waitForSelector("#view [data-e29-rq] .e29-ln", { timeout: 15000 });
        await p.waitForTimeout(300);
        W.freeze = true;
        await p.click('[data-go="o01-home"]');
        await p.waitForTimeout(700);
        await p.click('[data-go="o01-needs"]');
        await p.waitForSelector("#view [data-e29-needs] [data-e29-rq] .e29-ln", { timeout: 15000 });
        await p.waitForTimeout(900);
        const cur = await p.evaluate(() => document.body.dataset.cur);
        say(
          cur === "o01-needs" && W.rqAnswered === 1,
          `${Z}: Needs drawn again in the page from the requests already loaded (one answer; later asks held unanswered)`,
          { cur, asked: W.rqAsked, answered: W.rqAnswered, bodies: W.rqBodies }
        );
      }
      const g = await geo(p);
      say(
        good(g),
        `${Z}: as designed: block centred (|mid|<=4), head one line (<60 px, title 1 line), 3 rows under the head, none cut, "See all" at the right end`,
        g
      );
      if (OUT) await p.screenshot({ path: path.join(OUT, `${order}-${w}x${h}.png`) });
    } catch (e) {
      say(false, `${Z}: the block stopped`, String(e).split("\n")[0].slice(0, 240));
    }
    say(!W.errs.length, `${Z} no page error`, W.errs);
    say(!W.outside.length, `${Z} no call outside localhost`, W.outside);
    if (W.other.length)
      console.log(`INFO ${Z} other /api routes answered 404 by the test: ${[...new Set(W.other)].join(", ")}`);
    await W.ctx.close();
  }
clearTimeout(kill);
await b.close();
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
