// an empty line lives INSIDE its card's own insets. This test MEASURES the edges on the page (getBoundingClientRect of the drawn content: the
// icon, the sentence, the button; never the wrapper's own box, so a padding cannot hide an offset).
// APP_BASE: the app in sample mode. APP_REAL: the app in real mode over an invented database. Every address carries nopdl=1.
// Real mode: the start read and the store are faked per page (as journeys/v3/drive-empty.mjs does): GET /api/v3/boot answers 404,
// GET /api/v3/state the scenario's store, PUTs are kept in memory, CRM is "not connected", no account is connected. Every request
// that leaves this computer is aborted. SIZES=1440x900,1280x800 (default). OUT=<folder> writes the captures and measures.json there.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 900000);
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.APP_BASE || "http://localhost:5311/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5312/app/ui/index.html";
if (/:4000\b/.test(REAL)) {
  console.log("BAD APP_REAL points at port 4000");
  process.exit(2);
}
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700)));
};
const MEAS = [];
const keep = (k, v) => MEAS.push({ k, ...v });
const ME = { userId: "u-test", email: "noa.vermeer@example.test" };
async function page(o) {
  const [w, h] = o.size || [1440, 900],
    ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  pg.setDefaultNavigationTimeout(30000);
  const P = { pg, ctx, errs: [], outside: [] };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 200)));
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) P.outside.push(r.url());
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (o.real)
    await pg.route(
      u => new URL(u).pathname.startsWith("/api/"),
      async r => {
        const q = r.request(),
          p = new URL(q.url()).pathname,
          m = q.method(),
          J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
        if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
        if (p === "/api/v3/state" && m === "GET") return J(200, { docs: o.docs || {}, at: {}, me: ME });
        if (p.startsWith("/api/v3/state/") && m === "GET")
          return J(404, { error: { code: "not-found", message: "no document under this key" } });
        if (p.startsWith("/api/v3/state/") && m === "PUT") return J(200, { ok: true, at: "t1" });
        if (p === "/api/v3/crm" || p.startsWith("/api/v3/crm/"))
          return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
        if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
        if (p === "/api/v3/copy/requests")
          return J(200, { mode: "real", available: true, total: 0, offset: 0, limit: 3, requests: [] });
        if (p === "/api/v3/copy/clients")
          return J(200, { mode: "real", available: true, total: 0, offset: 0, limit: 8, clients: [] });
        if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
        if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
        if (p.startsWith("/api/v3/ai/") || p.startsWith("/api/v3/people-search"))
          return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
        return r.continue();
      }
    );
  await pg.goto(
    (o.real ? REAL : BASE) + `?view=${o.view}${o.arg ? "&" + o.arg : ""}&nopdl=1${o.real ? "" : "&nostore=1"}`,
    { waitUntil: "load" }
  );
  await pg.waitForTimeout(o.wait || 1400);
  return P;
}
const shot = async (P, name) => {
  if (OUT) await P.pg.screenshot({ path: path.join(OUT, name + ".png") });
};
const close = P => P.ctx.close();
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ err: String(e.message).slice(0, 160) }));

/* ---- the page-side measures (one function given to every evaluate) ---- */
const LIB = () => {
  const R = e => {
    const r = e.getBoundingClientRect();
    return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
  };
  const vis = e => {
    if (!e) return false;
    const r = e.getBoundingClientRect(),
      s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  /* the drawn content of a box: its text runs, icons and controls (never the box's own padding) */
  const content = el => {
    const out = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let x = w.currentNode; x; x = w.nextNode()) {
      if (x.nodeType === 3) {
        if (!x.textContent.trim()) continue;
        const g = document.createRange();
        g.selectNodeContents(x);
        for (const r of g.getClientRects()) if (r.width > 0) out.push({ l: r.left, r: r.right, t: r.top, b: r.bottom });
      } else if (
        /^(svg|img|button|input|select|textarea)$/i.test(x.tagName) ||
        x.classList.contains("btn") ||
        x.classList.contains("tile")
      ) {
        if (vis(x)) out.push(R(x));
      }
    }
    if (!out.length) return null;
    return {
      l: Math.min(...out.map(r => r.l)),
      r: Math.max(...out.map(r => r.r)),
      t: Math.min(...out.map(r => r.t)),
      b: Math.max(...out.map(r => r.b))
    };
  };
  const inner = c => {
    const r = c.getBoundingClientRect(),
      s = getComputedStyle(c);
    return {
      l: r.left + parseFloat(s.borderLeftWidth),
      r: r.right - parseFloat(s.borderRightWidth),
      t: r.top + parseFloat(s.borderTopWidth),
      b: r.bottom - parseFloat(s.borderBottomWidth)
    };
  };
  const textBox = e => {
    const g = document.createRange();
    g.selectNodeContents(e);
    const rs = [...g.getClientRects()].filter(r => r.width > 0);
    return rs.length
      ? {
          l: Math.min(...rs.map(r => r.left)),
          r: Math.max(...rs.map(r => r.right)),
          t: Math.min(...rs.map(r => r.top)),
          b: Math.max(...rs.map(r => r.bottom))
        }
      : null;
  };
  const r1 = v => Math.round(v * 10) / 10;
  return { R, vis, content, inner, textBox, r1 };
};
const L = `(${LIB.toString()})()`;

/* E1/E3: the four lower cards of Home */
async function homeCards(P) {
  return ev(
    P,
    L0 => {
      const { R, vis, content, inner, textBox, r1 } = eval(L0);
      return [...document.querySelectorAll("#view .o01h .o01c2 > .o01card")].map(c => {
        const h3 = c.querySelector(".mh h3"),
          mh = c.querySelector(".mh"),
          lnk = c.querySelector(".mh .lnk"),
          e = c.querySelector(".o01sl-empty");
        const I = inner(c),
          T = textBox(h3),
          H = R(mh);
        if (!e || !vis(e))
          return {
            title: h3 && h3.textContent.trim(),
            empty: false,
            head: { t: r1(H.t - I.t), l: r1(H.l - I.l), h: r1(H.h) }
          };
        const ic = e.querySelector("svg"),
          sp = e.querySelector("span"),
          bt = e.querySelector(".btn"),
          C = content(e),
          B = R(e),
          es = getComputedStyle(e),
          Ic = R(ic),
          S = textBox(sp),
          cs = getComputedStyle(sp),
          ics = getComputedStyle(ic);
        const leftInset = T.l - I.l,
          topInset = T.t - I.t;
        const btnRight = bt ? R(bt).r : null,
          wantRight = bt ? (lnk ? R(lnk).r : I.r - leftInset) : null;
        return {
          title: h3.textContent.trim(),
          empty: true,
          text: sp.textContent,
          btn: bt ? bt.textContent.trim() : "",
          icon:
            (ic.getAttribute("class") || "") +
            "|" +
            (ic.querySelector("use") ? ic.querySelector("use").getAttribute("href") : ic.innerHTML.length),
          iconLeftMinusTitleLeft: r1(Ic.l - T.l),
          btnRight: btnRight === null ? null : r1(btnRight),
          wantRight: wantRight === null ? null : r1(wantRight),
          btnOff: btnRight === null ? null : r1(btnRight - wantRight),
          rightRef: bt ? (lnk ? "head link" : "mirror of title inset") : "",
          textMidMinusIconMid: r1(
            (S.t + S.b) / 2 - (Ic.t + Ic.b) / 2
          ) /* the line is its own box (a row as tall as its tallest item) only when that box has no vertical padding and holds its content centred; else the content is the line */,
          band:
            parseFloat(es.paddingTop) === 0 &&
            parseFloat(es.paddingBottom) === 0 &&
            Math.abs((C.t + C.b) / 2 - (B.t + B.b) / 2) <= 1,
          pad: es.paddingTop + " " + es.paddingBottom,
          headToLine: r1(
            (parseFloat(es.paddingTop) === 0 &&
            parseFloat(es.paddingBottom) === 0 &&
            Math.abs((C.t + C.b) / 2 - (B.t + B.b) / 2) <= 1
              ? B.t
              : C.t) - H.b
          ),
          lineToBottom: r1(
            I.b -
              (parseFloat(es.paddingTop) === 0 &&
              parseFloat(es.paddingBottom) === 0 &&
              Math.abs((C.t + C.b) / 2 - (B.t + B.b) / 2) <= 1
                ? B.b
                : C.b)
          ),
          topInset: r1(topInset),
          leftInset: r1(leftInset),
          head: { t: r1(H.t - I.t), l: r1(H.l - I.l), h: r1(H.h) },
          style: { color: cs.color, size: cs.fontSize, icolor: ics.color, anim: getComputedStyle(c).animationName }
        };
      });
    },
    L
  );
}
function e1checks(tag, cards, want) {
  const E = cards.filter(c => c.empty);
  say(!cards.err && E.length === want, `${tag} the lower cards show their empty line (${want} expected)`, {
    titles: cards.err ? [cards.err] : cards.map(c => c.title + (c.empty ? ":empty" : ""))
  });
  if (cards.err) return;
  for (const c of E) {
    say(
      Math.abs(c.iconLeftMinusTitleLeft) <= 1,
      `${tag} ${c.title}: the icon's left edge is the title's left edge (1 px)`,
      { iconLeftMinusTitleLeft: c.iconLeftMinusTitleLeft }
    );
    if (c.btn)
      say(
        Math.abs(c.btnOff) <= 1,
        `${tag} ${c.title}: the button "${c.btn}" ends where the ${c.rightRef} ends (1 px)`,
        { btnRight: c.btnRight, wantRight: c.wantRight, off: c.btnOff }
      );
    say(
      Math.abs(c.textMidMinusIconMid) <= 1,
      `${tag} ${c.title}: the sentence is centred on the icon's height (1 px)`,
      { off: c.textMidMinusIconMid }
    );
    say(
      Math.abs(c.lineToBottom - c.topInset) <= 2,
      `${tag} ${c.title}: the space under the empty line equals the card's top inset (2 px)`,
      { lineToBottom: c.lineToBottom, topInset: c.topInset }
    );
  }
  if (E.length > 1) {
    const g = E.map(c => c.headToLine);
    say(
      Math.max(...g) - Math.min(...g) <= 1,
      `${tag} the space from the head to the empty line is the same in the ${E.length} cards (1 px)`,
      Object.fromEntries(E.map(c => [c.title, c.headToLine]))
    );
  }
}
/* E2: the four top tiles */
async function tiles(P) {
  return ev(
    P,
    L0 => {
      const { R, inner, textBox, r1 } = eval(L0);
      return [...document.querySelectorAll("#view .o01k > .o01kp")].map(c => {
        const I = inner(c),
          lab = textBox(c.querySelector(".tx small")),
          num = textBox(c.querySelector(".tx b")),
          em = c.querySelector(".rt em"),
          E = em && em.textContent.trim() ? textBox(em) : null,
          tl = R(c.querySelector(".tile"));
        return {
          label: c.querySelector(".tx small").textContent,
          tileLeftInset: r1(tl.l - I.l),
          labelLeft: r1(lab.l - I.l),
          numberLeft: r1(num.l - I.l),
          labelMinusNumber: r1(lab.l - num.l),
          sub: em ? em.textContent : "",
          subRightInset: E ? r1(I.r - E.r) : null
        };
      });
    },
    L
  );
}
/* E4: every empty line or empty block a screen shows, measured against its container */
const SWEEP_SEL =
  '[class*="-empty"],[class*="-none"],[class*="-nil"],.e29-s,.e29-tab,.e29-nocl,.o01none,.empty,[data-e29-needs],[data-e29-empty],.o01pn-missing';
async function sweep(P) {
  return ev(
    P,
    ([L0, SEL]) => {
      const { R, vis, content, inner, textBox, r1 } = eval(L0);
      let els = [...document.querySelectorAll(SEL)].filter(
        e => vis(e) && !e.closest(".o01ov,dialog,[data-t-row]") && /\p{L}/u.test(e.textContent || "")
      ); /* a cell that shows only a figure (a faint 0), or a line of a table (a quiet "none" value in a cell), is not an empty line */
      els = els.filter(e => !els.some(o => o !== e && o.contains(e)));
      return els
        .map(e => {
          const c =
              e.closest(".card") && e.closest(".card") !== e
                ? e.closest(".card")
                : e.closest("aside,nav") || e.parentElement,
            I = inner(c),
            cs = getComputedStyle(c);
          const ttl = [...c.querySelectorAll(".mh h3, .mh h2, h3, h2, h4, .hd, .glabel")]
            .filter(
              t =>
                vis(t) &&
                !e.contains(t) &&
                !t.contains(e) &&
                t.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING
            )
            .pop();
          let C = content(e);
          if (!C) return null;
          /* an empty block that is itself a card (an e29 card in a wide panel) is measured by its own box, centred in its container */
          const block = e.matches(".card");
          if (block) C = R(e);
          const bs = getComputedStyle(e),
            boxed =
              !block &&
              parseFloat(bs.borderLeftWidth) > 0 &&
              parseFloat(bs.borderTopWidth) > 0 &&
              parseFloat(bs.borderRightWidth) > 0;
          if (boxed) C = R(e);
          const es = getComputedStyle(e),
            d = es.display,
            centred = d.includes("flex")
              ? es.flexDirection.startsWith("column")
                ? es.alignItems === "center"
                : es.justifyContent === "center"
              : d.includes("grid")
                ? /center/.test(es.justifyItems)
                : es.textAlign === "center";
          const cen = centred || block;
          const T = ttl && !boxed ? textBox(ttl) : null,
            refL = T ? T.l : I.l + parseFloat(cs.paddingLeft),
            leftInset = refL - I.l;
          const btns = [...e.querySelectorAll("button,.btn,a.lnk")].filter(vis),
            last = btns.length ? R(btns[btns.length - 1]) : null;
          const cls = (e.getAttribute("class") || e.tagName.toLowerCase())
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 3)
              .join("."),
            ccls = (c.getAttribute("class") || c.tagName.toLowerCase()).split(/\s+/).slice(0, 3).join(".");
          let up = e;
          while (up && up !== c && !up.previousElementSibling)
            up = up.parentElement; /* the line may sit alone in a wrapper: its row neighbour is the wrapper's */
          const pv = up && up !== c ? up.previousElementSibling : null,
            Pv = pv && vis(pv) ? R(pv) : null,
            inRow = !cen && !T && !!Pv && Pv.r <= C.l + 1 && Math.abs((Pv.t + Pv.b) / 2 - (C.t + C.b) / 2) <= 2;
          if (inRow)
            return {
              el: cls,
              box: ccls,
              ref: "row of its label",
              centred: false,
              inRow: true,
              rowMidOff: r1((C.t + C.b) / 2 - (Pv.t + Pv.b) / 2),
              rowGap: r1(C.l - Pv.r),
              leftOff: null,
              centreOff: null,
              rightOff: null,
              text: (e.textContent || "").trim().slice(0, 60)
            };
          return {
            el: cls + (block ? " (card)" : boxed ? " (box)" : ""),
            box: ccls,
            ref: T ? "title" : boxed ? "content edge of its list" : "container padding",
            centred: cen,
            leftOff: cen ? null : r1(C.l - refL),
            centreOff: cen ? r1((C.l + C.r) / 2 - (I.l + I.r) / 2) : null,
            rightOff: last && !cen ? r1(I.r - last.r - leftInset) : null,
            text: (e.textContent || "").trim().slice(0, 60)
          };
        })
        .filter(Boolean);
    },
    [L, SWEEP_SEL]
  );
}
const placeOk = p =>
  p.inRow
    ? Math.abs(p.rowMidOff) <= 1 && p.rowGap >= 8 && p.rowGap <= 24
    : p.centred
      ? Math.abs(p.centreOff) <= 1
      : Math.abs(p.leftOff) <= 1 && (p.rightOff === null || Math.abs(p.rightOff) <= 1);

/* ---- setup: one sample need read from the sample page, to make the invented needs of E3 ---- */
const S0 = await page({ view: "o01-home" });
const SAMPLE = await S0.pg.evaluate(() => ({
  need: JSON.parse(JSON.stringify(window.moonshine.O01X.needs.find(Boolean))),
  v: "1." + (window.moonshine.DATA_VERSION || 1)
}));
await close(S0);
const NEEDS = ["Invented role Alpha", "Invented role Beta"].map((t, i) => ({
  ...SAMPLE.need,
  need: t,
  client: "Invented Client Kestrel",
  boId: undefined,
  i,
  own: [],
  found: 0,
  new: 0,
  state: "running",
  domain: "",
  critOK: undefined,
  mine: false
}));
const WITH = { "x.needs": { v: SAMPLE.v, d: NEEDS } };

for (const size of SIZES) {
  const SZ = size.join("x");
  /* E1: Home with no need, real mode, empty store */
  {
    const P = await page({ real: true, size, view: "o01-home", wait: 1800 });
    const cards = await homeCards(P);
    keep(`E1 ${SZ}`, { cards });
    /* home-first r1 (contract H1): real mode with no need draws the first-day Home (journeys/v3/drive-home-first.mjs measures it
       against its drawing); the everyday Home's four lower cards are not drawn there, so this step now expects none of them */
    const hf = await ev(P, () => !!document.querySelector("#view [data-o01hf]"));
    say(
      hf === true && Array.isArray(cards) && cards.length === 0,
      `ES-E1 ${SZ} Home, no need: the first-day Home, none of the everyday lower cards (0 expected)`,
      { firstDay: hf, titles: Array.isArray(cards) ? cards.map(c => c.title) : cards }
    );
    await shot(P, `E1-home-empty-${SZ}`);
    /* E2: the four top tiles (measured; the rule is the same left edges and the right inset mirrors the left inset) */
    const t = await tiles(P);
    keep(`E2 ${SZ}`, { tiles: t });
    for (const x of t.err ? [] : t)
      say(
        Math.abs(x.labelMinusNumber) <= 1 &&
          (x.subRightInset === null || Math.abs(x.subRightInset - x.tileLeftInset) <= 1),
        `ES-E2 ${SZ} tile ${x.label}: label and number share their left edge, the small line's right inset mirrors the left inset (1 px)`,
        x
      );
    say(P.outside.length === 0 && P.errs.length === 0, `ES-E1 ${SZ} no request left this computer, no page error`, {
      outside: P.outside.slice(0, 3),
      errs: P.errs.slice(0, 2)
    });
    await close(P);
  }
  /* E3 real: needs stored, the filter "My needs" matches none; E5: the head of Recent needs does not move between filled and empty */
  {
    const P = await page({ real: true, size, view: "o01-home", docs: WITH, wait: 1800 });
    const filled = await homeCards(P);
    await shot(P, `E5-home-filled-${SZ}`);
    await P.pg.click("#view [data-s-mine]").catch(() => {});
    await P.pg.waitForTimeout(700);
    const cards = await homeCards(P);
    keep(`E3 real ${SZ}`, { cards, filled });
    e1checks(`ES-E3 ${SZ} Home real, a filter that matches none:`, cards, 4);
    say(
      cards.some && cards.filter(c => c.empty && c.text === "No need for this filter.").length === 2,
      `ES-E3 ${SZ} the two need cards say "No need for this filter."`,
      cards.map && cards.map(c => c.text)
    );
    const hf = filled.find && filled.find(c => c.title === "Recent needs"),
      he = cards.find && cards.find(c => c.title === "Recent needs");
    say(
      hf &&
        he &&
        !hf.empty &&
        he.empty &&
        Math.abs(hf.head.t - he.head.t) <= 0.5 &&
        Math.abs(hf.head.l - he.head.l) <= 0.5 &&
        Math.abs(hf.head.h - he.head.h) <= 0.5,
      `ES-E5 ${SZ} Recent needs: the head does not move inside its card from filled to empty`,
      { filled: hf && hf.head, empty: he && he.head }
    );
    await shot(P, `E3-home-filter-real-${SZ}`);
    await close(P);
  }
  /* E3 sample: the sample mode with "My needs" and each client in turn: can a filter match none? */
  {
    const P = await page({ size, view: "o01-home", wait: 1500 });
    const seen = [];
    await P.pg.click("#view [data-s-mine]").catch(() => {});
    await P.pg.waitForTimeout(500);
    for (let k = 0; k < 8; k++) {
      const r = await ev(P, () => ({
        client: (document.querySelector("#view [data-s-client]") || {}).textContent,
        rows: document.querySelectorAll("#view .o01c2.b .o01card:first-child .list > .li").length,
        empty: document.querySelectorAll("#view .o01sl-empty").length
      }));
      seen.push(r);
      if (!r.rows) break;
      await P.pg.click("#view [data-s-client]").catch(() => {});
      await P.pg.waitForTimeout(400);
    }
    keep(`E3 sample ${SZ}`, { seen });
    const zero = seen.find(s => !s.rows);
    if (zero) {
      const cards = await homeCards(P);
      keep(`E3 sample cards ${SZ}`, { cards });
      e1checks(
        `ES-E3 ${SZ} Home sample, a filter that matches none:`,
        cards,
        cards.filter ? cards.filter(c => c.empty).length : 0
      );
      await shot(P, `E3-home-filter-sample-${SZ}`);
    }
    console.log(
      `INFO ES-E3 ${SZ} sample mode: ${zero ? "a filter matches none at " + JSON.stringify(zero) : "no client and My needs combination matches none"} ${JSON.stringify(seen).slice(0, 400)}`
    );
    await close(P);
  }
  /* E4: the pop-up list of empty-popups.ts (Start from a request in CRM), real mode, the copy answers no request: "No open request matches."
     sits in the rows box; its left edge is where a row's content starts (a probe row of the same class is drawn, measured and removed) */
  {
    const P = await page({ real: true, size, view: "o01-needs", wait: 1800 });
    await P.pg.click("#view [data-e29-crm]").catch(() => {});
    await P.pg.waitForTimeout(1200);
    const r = await ev(
      P,
      L0 => {
        const { R, content, inner, r1 } = eval(L0);
        const rows = document.querySelector("[data-ep-rows]"),
          w = rows && rows.querySelector(".e29-wait");
        if (!w) return { shown: false };
        const pr = document.createElement("div");
        pr.className = "e29-rq";
        pr.innerHTML = "<span>probe</span>";
        pr.style.visibility = "hidden";
        pr.style.position = "absolute";
        pr.style.left = "0";
        pr.style.right = "0";
        rows.style.position = "relative";
        rows.appendChild(pr);
        const I = inner(rows),
          want = content(pr).l - I.l;
        pr.remove();
        rows.style.position = "";
        const C = content(w);
        const box = document.querySelector(".e29-pop"),
          dimmed = !!document.querySelector(".o01ov");
        return {
          shown: true,
          text: w.textContent.trim(),
          leftInset: r1(C.l - I.l),
          rowInset: r1(want),
          off: r1(C.l - I.l - want),
          dimmed
        };
      },
      L
    );
    keep(`E4 popup ${SZ}`, {
      places: r.shown
        ? [
            {
              el: "e29-wait",
              box: "e29-rows (pop-up CRM)",
              ref: "row content",
              centred: false,
              leftOff: r.off,
              centreOff: null,
              rightOff: null,
              text: r.text
            }
          ]
        : []
    });
    say(
      r.shown && Math.abs(r.off) <= 1,
      `ES-E4 popup CRM ${SZ} e29-wait in the rows box: left edge where a row's content starts (1 px)`,
      r
    );
    await shot(P, `E4-popup-crm-${SZ}`);
    await close(P);
  }
  {
    const P = await page({ real: true, size, view: "o01-needs", wait: 1800 });
    await P.pg.click("#view [data-e29-jd]").catch(() => {});
    await P.pg.waitForTimeout(900);
    await P.pg.click("[data-ep-cl]").catch(() => {});
    await P.pg.fill("[data-ep-cl]", "Invented nothing").catch(() => {});
    await P.pg.waitForTimeout(900);
    const r = await ev(
      P,
      L0 => {
        const { content, inner, r1, vis } = eval(L0);
        const lb = document.querySelector("[data-ep-cll]"),
          w = lb && lb.querySelector(".e29-wait");
        if (!w || !vis(w)) return { shown: false, list: !!lb };
        const pr = document.createElement("div");
        pr.className = "e29-opt";
        pr.innerHTML = '<span class="t">probe</span>';
        pr.style.visibility = "hidden";
        lb.appendChild(pr);
        const I = inner(lb),
          want = content(pr).l - I.l;
        pr.remove();
        const C = content(w);
        return {
          shown: true,
          text: w.textContent.trim(),
          leftInset: r1(C.l - I.l),
          optInset: r1(want),
          off: r1(C.l - I.l - want)
        };
      },
      L
    );
    keep(`E4 popup client ${SZ}`, {
      places: r.shown
        ? [
            {
              el: "e29-wait",
              box: "e29-list2 (pop-up job description, client picker)",
              ref: "option content",
              centred: false,
              leftOff: r.off,
              centreOff: null,
              rightOff: null,
              text: r.text
            }
          ]
        : []
    });
    say(
      r.shown && Math.abs(r.off) <= 1,
      `ES-P4 popup client picker ${SZ} e29-wait in the list box: left edge where an option's content starts (1 px)`,
      r
    );
    await shot(P, `P4-popup-client-${SZ}`);
    await close(P);
  }
  for (const md of [
    ["real", { real: true }],
    ["sample", {}]
  ]) {
    const P = await page({ ...md[1], size, view: "o01-home", wait: 1500 });
    await P.pg.click('[data-act="cmd"]').catch(() => {});
    await P.pg.waitForTimeout(400);
    await P.pg.fill("#cmdq", "Invented zzqx nothing").catch(() => {});
    await P.pg.waitForTimeout(500);
    const r = await ev(
      P,
      L0 => {
        const { content, inner, r1, vis } = eval(L0);
        const cl = document.querySelector("#cl"),
          e = cl && cl.querySelector(".empty");
        if (!e || !vis(e)) return { shown: false };
        const I = inner(cl),
          C = content(e);
        return { shown: true, text: e.textContent.trim(), centreOff: r1((C.l + C.r) / 2 - (I.l + I.r) / 2) };
      },
      L
    );
    keep(`E4 popup search ${md[0]} ${SZ}`, {
      places: r.shown
        ? [
            {
              el: "empty",
              box: "cl (top bar search, " + md[0] + ")",
              ref: "centre",
              centred: true,
              leftOff: null,
              centreOff: r.centreOff,
              rightOff: null,
              text: r.text
            }
          ]
        : []
    });
    say(
      r.shown && Math.abs(r.centreOff) <= 1,
      `ES-P4 top bar search ${md[0]} ${SZ}: "Nothing matches." centred in the list (1 px)`,
      r
    );
    await shot(P, `P4-search-${md[0]}-${SZ}`);
    await close(P);
  }
  /* Measured, not owned:
     need-doc.ts and lane-need-doc.css are held by another builder tonight. */
  {
    const P = await page({ real: true, size, view: "o01-need", docs: WITH, wait: 2200 });
    await P.pg.click('#view [data-s-tab="brief"]').catch(() => {});
    await P.pg.waitForTimeout(900);
    const r = await ev(
      P,
      L0 => {
        const { R, vis, content, r1 } = eval(L0);
        return [...document.querySelectorAll("#view [data-ph]")]
          .filter(e => vis(e) && !e.textContent.trim())
          .map(e => {
            const blk = e.closest(".ned-b, .ned-bc, section, .card"),
              h = blk && [...blk.querySelectorAll(".ned-ph")].find(x => vis(x) && x.textContent.trim()),
              T = h ? content(h) : null,
              /* the title row with its icon: its left edge is the icon's */ s = getComputedStyle(e),
              E = R(e);
            return {
              part: h ? h.textContent.trim() : "",
              ph: (e.dataset.ph || "").slice(0, 50),
              leftOff: T ? r1(E.l + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft) - T.l) : null
            };
          });
      },
      L
    );
    keep(`P3 brief ${SZ}`, { parts: r });
    keep(`E4 brief ${SZ}`, {
      places: Array.isArray(r)
        ? r
            .filter(x => x.leftOff !== null)
            .map(x => ({
              el: "placeholder " + x.part,
              box: "need Brief (need-doc.ts)",
              ref: "title",
              centred: false,
              leftOff: x.leftOff,
              centreOff: null,
              rightOff: null,
              text: x.ph
            }))
        : []
    });
    say(
      Array.isArray(r) && r.length > 0,
      `ES-P3 ${SZ} the Brief of a need with nothing written shows its empty parts`,
      r
    );
    for (const x of Array.isArray(r) ? r : [])
      say(
        x.leftOff !== null && Math.abs(x.leftOff) <= 1,
        `ES-P3 ${SZ} Brief, ${x.part || "a part"}: the placeholder starts on the part title's left edge, its icon (1 px)`,
        x
      );
    await shot(P, `P3-brief-${SZ}`);
    await close(P);
  }
  {
    const head = async arg => {
      const P = await page({ size, view: "o01-person", arg, wait: 1800 });
      const r = await ev(
        P,
        L0 => {
          const { R, r1 } = eval(L0);
          const a = document.querySelector("#view .o01pn-side"),
            h = a && a.querySelector(".o01pn-sh");
          if (!h) return null;
          const A = R(a),
            H = R(h);
          return { t: r1(H.t - A.t), l: r1(H.l - A.l), h: r1(H.h), empty: !!a.querySelector(".o01pn-empty") };
        },
        L
      );
      await close(P);
      return r;
    };
    const f = await head("p=0"),
      e = await head("state=none&p=0");
    keep(`P7 person ${SZ}`, { filled: f, empty: e });
    say(
      f &&
        e &&
        !f.empty &&
        e.empty &&
        Math.abs(f.t - e.t) <= 0.5 &&
        Math.abs(f.l - e.l) <= 0.5 &&
        Math.abs(f.h - e.h) <= 0.5,
      `ES-P7 ${SZ} person page, Scores by need: the head does not move from filled to empty`,
      { filled: f, empty: e }
    );
  }
  /* E4: the sweep. Real mode, empty store, then real mode with two needs and nothing else (a need's tabs), then sample mode */
  const PLACES = [
    [
      "real empty",
      { real: true },
      [
        "o01-home",
        "o01-dash",
        "o01-needs",
        "o01-people",
        "o01-sequences",
        "o01-inbox",
        "o01-clients",
        "o01-team",
        "o01-connections",
        "o01-searches",
        "o01-client?client=Invented%20Company%20bmi"
      ]
    ],
    ["real two needs", { real: true, docs: WITH }, ["o01-needs", "o01-need", "o01-people", "o01-dash", "o01-searches"]],
    [
      "sample",
      {},
      [
        "o01-home",
        "o01-need",
        "o01-people",
        "o01-person",
        "o01-sequences",
        "o01-inbox",
        "o01-clients",
        "o01-team",
        "o01-connections"
      ]
    ],
    ["r2 real empty", { real: true }, ["o01-person", "o01-person?p=0", "o01-profile"]],
    [
      "r2 real two needs",
      { real: true, docs: WITH },
      [
        "o01-person?p=0",
        "o01-person?state=none&p=0",
        "o01-profile",
        "o01-sequences",
        "o01-inbox",
        "o01-clients",
        "o01-team"
      ]
    ],
    [
      "r2 sample",
      {},
      [
        "o01-dash",
        "o01-needs",
        "o01-person?state=none&p=0",
        "o01-person?state=conversations&p=0",
        "o01-person?state=missing&p=0",
        "o01-person?p=1",
        "o01-person?p=2",
        "o01-person?p=5",
        "o01-profile",
        "o01-searches"
      ]
    ]
  ];
  for (const [mode, o, views] of PLACES)
    for (const view of views) {
      const [vw, ar] = view.split("?"),
        P = await page({ ...o, size, view: vw, arg: ar, wait: 2000 });
      const TA = vw === "o01-need" ? "data-s-tab" : vw === "o01-person" ? "data-pn-tab" : "";
      const tabs = TA
        ? await ev(P, ta => [...document.querySelectorAll(`#view [${ta}]`)].map(t => t.getAttribute(ta)), TA)
        : [null];
      for (const tb of Array.isArray(tabs) && tabs.length ? tabs : [null]) {
        if (tb) {
          await P.pg.click(`#view [${TA}="${tb}"]`).catch(() => {});
          await P.pg.waitForTimeout(600);
        }
        const ps = await sweep(P),
          where = `${mode} ${view}${tb ? " tab " + tb : ""} ${SZ}`;
        keep(`E4 ${where}`, { places: ps });
        for (const p of ps.err ? [] : ps)
          say(
            placeOk(p),
            `ES-E4 ${where} ${p.el} in ${p.box}: ${p.inRow ? "in the row of its label: centred on it (1 px), 8 to 24 px after it" : p.centred ? "centred in its container (1 px)" : "left edge on the " + p.ref + (p.rightOff === null ? "" : ", last control on the right inset") + " (1 px)"}`,
            p
          );
        if (ps.err) say(false, `ES-E4 ${where} read`, ps);
        const ft = await ev(
          P,
          L0 => {
            const { vis } = eval(L0);
            const EM = '[class*="-empty"],[class*="-none"],.e29-s,.empty';
            const zero = [...document.querySelectorAll("#view *")]
              .filter(e => !e.children.length && vis(e) && /\b(1|0) to 0 of 0\b/.test(e.textContent))
              .map(e => e.textContent.trim().slice(0, 60));
            const feet = [
              ...document.querySelectorAll(
                "#view [data-t-foot], #view .o01sr-foot, #view .o01pp-ft, #view .card > footer"
              )
            ]
              .filter(f => vis(f) && f.textContent.trim())
              .filter(f => {
                const c = f.closest(".card");
                return (
                  c && [...c.querySelectorAll(EM)].some(e => vis(e) && !e.contains(f) && /\p{L}/u.test(e.textContent))
                );
              })
              .map(f => ({
                foot: f.textContent.trim().slice(0, 70),
                cls: (f.getAttribute("class") || f.tagName).slice(0, 40),
                card: (f.closest(".card").getAttribute("class") || "").slice(0, 40)
              }));
            return { zero, feet };
          },
          L
        );
        keep(`P5 ${where}`, { foot: ft });
        if (ft.err || ft.zero.length || ft.feet.length)
          say(false, `ES-P5 ${where}: an empty table or list shows no foot and no "1 to 0 of 0"`, ft);
        else if (ps.length) say(true, `ES-P5 ${where}: no foot under an empty table or list, no "1 to 0 of 0"`);
        await shot(
          P,
          `E4-${mode.replace(/\s+/g, "-")}-${vw}${ar && mode.startsWith("r2") ? "-" + ar.replace(/[^a-z0-9]+/gi, "-") : ""}${tb ? "-" + tb : ""}-${SZ}`
        );
      }
      await close(P);
    }
}
if (OUT) fs.writeFileSync(path.join(OUT, "measures.json"), JSON.stringify(MEAS, null, 1));
await b.close();
clearTimeout(kill);
console.log(`${n - bad}/${n} ok, ${bad} bad`);
process.exit(bad ? 1 : 0);
