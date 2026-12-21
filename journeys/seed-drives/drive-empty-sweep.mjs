// the page to avoid these issues". The rule (S2, from Home's empty cards of empty-spacing rounds 1 and 2), measured on the drawn content
// (getBoundingClientRect of the icon, the text runs, the controls; never a wrapper's own padding):
//   R1 edge: a left-aligned empty line starts on its container's title (or its padding when it has no title) within 1 px; a block centred by design
//      is centred in its container within 1 px; a line in the row of its label sits on that row (centred on it within 1 px, 8 to 24 px after it);
//      an empty bordered box starts on its list's content edge.
//   R2 right: the last control of a line ends on the container's right inset (the mirror of the left inset) within 1 px.
//   R3 icon on the text's line: in a line (not a stacked centred block), the icon's middle is the first text line's middle within 1 px.
//   R4 gap: in a line, the space from the icon's right edge to the text is 6 to 12 px (Home's empty line: 10 px).
//   R5 nothing alone: in a line, every icon and control shares its row with text (no icon or button left alone on a line).
//   R6 text: its size is 12 to 14 px and its colour is not the ink of a title (recorded: size, colour).
// Modes: sample (APP_BASE, nostore=1) and real (APP_REAL) with an empty store, and real with two invented needs and nothing else, played in the
// page (GET /api/v3/state answers the scenario's store, PUTs kept in memory; CRM not connected; no account). Every request that leaves this
// computer is aborted. SIZES=1440x900,1280x800 (default). OUT=<folder>: measures.json and one picture per BAD place.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 1200000);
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
          const ttl = [...c.querySelectorAll(".mh h3, .mh h2, h3, h2, h4, .hd, .glabel, .o01nt-ch")]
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
          /* empty-sweep r2 (X3): a client tab card's head .o01nt-ch is an icon then the title: its left edge is the icon's (the card's content edge) */
          const T = ttl && !boxed ? (ttl.matches(".o01nt-ch") ? content(ttl) : textBox(ttl)) : null,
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
            inset: r1(leftInset),
            text: (e.textContent || "").trim().slice(0, 60)
          };
        })
        .filter(Boolean);
    },
    [L, SWEEP_SEL]
  );
}
const noTitle14 = p =>
  !p.inRow &&
  !p.centred &&
  p.ref === "container padding" &&
  p.inset === 0 &&
  Math.abs(p.leftOff - 14) <= 1 &&
  (p.rightOff === null || Math.abs(p.rightOff - 14) <= 1);
const placeOk0 = p =>
  p.inRow
    ? Math.abs(p.rowMidOff) <= 1 && p.rowGap >= 8 && p.rowGap <= 24
    : p.centred
      ? Math.abs(p.centreOff) <= 1
      : Math.abs(p.leftOff) <= 1 && (p.rightOff === null || Math.abs(p.rightOff) <= 1);
const placeOk = p => placeOk0(p) || noTitle14(p);

/* ---- the extra measures of the rule (R3 to R6), on the same elements as sweep(), in the same order ---- */
async function rule(P) {
  return ev(
    P,
    ([L0, SEL]) => {
      const { R, vis, textBox } = eval(L0);
      let els = [...document.querySelectorAll(SEL)].filter(
        e => vis(e) && !e.closest(".o01ov,dialog,[data-t-row]") && /\p{L}/u.test(e.textContent || "")
      ); /* a line of a table (its quiet "none" value in a cell) is not an empty line */
      els = els.filter(e => !els.some(o => o !== e && o.contains(e)));
      return els
        .map(e => {
          const svg = [...e.querySelectorAll("svg")].find(vis),
            es = getComputedStyle(e);
          const tn = [];
          const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
          for (let x = w.nextNode(); x; x = w.nextNode()) {
            if (!x.textContent.trim()) continue;
            const pe = x.parentElement;
            if (!vis(pe) || pe.closest("button,.btn")) continue;
            tn.push(x);
          }
          if (!tn.length) return null;
          const g = document.createRange();
          g.selectNodeContents(tn[0]);
          const lines = [...g.getClientRects()].filter(r => r.width > 0),
            L1 = lines[0];
          /* R6 reads the sentence, not the title of a stacked block ("No need yet" in h2/h3/b is a title in the ink by design) */
          const sent = tn.find(x => !x.parentElement.closest("h1,h2,h3,h4,b,strong")) || tn[0],
            ts = getComputedStyle(sent.parentElement);
          const S = svg ? R(svg) : null,
            stacked = S && L1 && S.b <= L1.top + 1; /* an icon above its text: a stacked block, R3 to R5 do not apply */
          const ctl = [...e.querySelectorAll("button,.btn")].filter(vis).map(R),
            txt = tn.flatMap(x => {
              const r = document.createRange();
              r.selectNodeContents(x);
              return [...r.getClientRects()].filter(q => q.width > 0);
            });
          const share = b => txt.some(q => q.top < b.b - 1 && q.bottom > b.t + 1);
          const r1 = v => Math.round(v * 10) / 10;
          return {
            stacked: !!stacked,
            icon: !!S,
            iconMidOff: S && L1 && !stacked ? r1((S.t + S.b) / 2 - (L1.top + L1.bottom) / 2) : null,
            gap: S && L1 && !stacked && S.r <= L1.left + 1 ? r1(L1.left - S.r) : null,
            alone: stacked
              ? []
              : [...(S ? [["icon", S]] : []), ...ctl.map(c => ["control", c])]
                  .filter(([, b]) => !share(b))
                  .map(([k]) => k),
            size: parseFloat(ts.fontSize),
            colour: ts.color
          };
        })
        .filter(Boolean);
    },
    [L, SWEEP_SEL]
  );
}
const INK = new Set();
async function measure(P, where) {
  const ps = await sweep(P),
    rs = await rule(P);
  if (ps.err || rs.err || ps.length !== rs.length) {
    say(false, `SW ${where}: read`, { sweep: ps.err || ps.length, rule: rs.err || rs.length });
    return [];
  }
  const out = [];
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i],
      r = rs[i],
      fail = [];
    if (!placeOk(p)) fail.push("R1/R2 edge");
    if (!p.centred && !p.inRow && !r.stacked && r.icon) {
      if (r.iconMidOff === null || Math.abs(r.iconMidOff) > 1) fail.push("R3 icon off the text's line");
      if (r.gap !== null && (r.gap < 6 || r.gap > 12)) fail.push("R4 gap");
    }
    if (!p.centred && !r.stacked && r.alone.length) fail.push("R5 alone: " + r.alone.join(","));
    if (!(r.size >= 12 && r.size <= 14)) fail.push("R6 size");
    if (INK.has(r.colour)) fail.push("R6 colour is the title's ink");
    const rec = { ...p, ...r, fail };
    out.push(rec);
    say(!fail.length, `SW ${where} ${p.el} in ${p.box} "${p.text.slice(0, 40)}"`, {
      fail,
      edge: p.inRow
        ? { rowMid: p.rowMidOff, rowGap: p.rowGap }
        : p.centred
          ? { centre: p.centreOff }
          : { left: p.leftOff, right: p.rightOff, ref: p.ref },
      iconMid: r.iconMidOff,
      gap: r.gap,
      alone: r.alone,
      size: r.size,
      colour: r.colour,
      stacked: r.stacked
    });
  }
  return out;
}
/* ---- the scenarios ---- */
const S0 = await page({ view: "o01-home" });
const SAMPLE = await S0.pg.evaluate(() => ({
  need: JSON.parse(JSON.stringify(window.moonshine.O01X.needs.find(Boolean))),
  v: "1." + (window.moonshine.DATA_VERSION || 1),
  client: (window.moonshine.O01X.needs.find(Boolean) || {}).client,
  ink: getComputedStyle(document.querySelector("h1, h2, h3") || document.body).color
}));
await close(S0);
INK.add(SAMPLE.ink);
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
const VIEWS = [
  "o01-home",
  "o01-dash",
  "o01-needs",
  "o01-need",
  "o01-people",
  "o01-person",
  "o01-profile",
  "o01-sequences",
  "o01-inbox",
  "o01-clients",
  "o01-client",
  "o01-team",
  "o01-connections",
  "o01-searches",
  "o01-search",
  "o01-criteria",
  "o01-newneed",
  "o01-welcome"
];
const CL = {
  sample: "client=" + encodeURIComponent(SAMPLE.client || ""),
  real: "client=" + encodeURIComponent("Invented Company bmi")
};
const EXTRA = {
  sample: ["o01-person?state=none&p=0", "o01-person?p=2", "o01-person?p=5", "o01-person?state=missing&p=0"],
  "real two needs": ["o01-person?p=0"]
};
const MODES = [
  ["sample", {}],
  ["real empty", { real: true }],
  ["real two needs", { real: true, docs: WITH }]
];
const TABSEL = "#view [data-s-tab], #view [data-pn-tab], #view [data-cl2-tab], #view [data-cn-tab]";
const SIZES2 = SIZES;
let pages = 0;
for (const size of SIZES2) {
  const SZ = size.join("x");
  for (const [mode, o] of MODES)
    for (const v of [...VIEWS, ...(EXTRA[mode] || [])]) {
      const [vw, ar0] = v.split("?"),
        ar = ar0 || (vw === "o01-client" ? CL[mode.startsWith("real") ? "real" : "sample"] : "");
      const P = await page({ ...o, size, view: vw, arg: ar, wait: 1800 });
      pages++;
      const tabs = await ev(
        P,
        s =>
          [...document.querySelectorAll(s)]
            .map(t => {
              const a = [...t.attributes].find(x => /^data-(s|pn|cl2|cn)-tab$/.test(x.name));
              return a ? a.name + "=" + a.value : null;
            })
            .filter(Boolean),
        TABSEL
      );
      for (const tb of Array.isArray(tabs) && tabs.length ? [null, ...tabs] : [null]) {
        if (tb) {
          const [an, av] = tb.split("=");
          await P.pg.click(`#view [${an}="${av}"]`, { timeout: 2500 }).catch(() => {});
          await P.pg.waitForTimeout(500);
        }
        const where = `${mode} ${v}${ar0 || vw !== "o01-client" ? "" : ""}${tb ? " tab " + tb.split("=")[1] : ""} ${SZ}`;
        const ms = await measure(P, where);
        keep(where, { places: ms });
        if (OUT && ms.some(m => m.fail.length)) await shot(P, ("BAD-" + where).replace(/[^a-z0-9]+/gi, "-"));
      }
      if (P.outside.length) say(false, `SW ${mode} ${v} ${SZ}: a request left this computer`, P.outside.slice(0, 3));
      await close(P);
    }
}
if (OUT)
  for (const size of SIZES2)
    for (const [nm, o, view] of [
      ["new-search-no-need", { real: true }, "o01-search"],
      ["new-search-two-needs", { real: true, docs: WITH }, "o01-search"],
      ["new-need", { real: true }, "o01-newneed"],
      ["search-list", { real: true }, "o01-searches"]
    ]) {
      const P = await page({ ...o, size, view, wait: 1800 });
      await shot(P, `r3-${nm}-${size.join("x")}`);
      await close(P);
    }
if (OUT) fs.writeFileSync(path.join(OUT, "measures.json"), JSON.stringify(MEAS, null, 1));
await b.close();
clearTimeout(kill);
console.log(`pages ${pages}`);
console.log(`RESULT ${n - bad} of ${n} lines OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
