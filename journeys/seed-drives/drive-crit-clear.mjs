// Real mode (APP_REAL, never port 4000), every /api route answered in the page: the read of the job text is PLAYED here (no AI call), the store is a
// map in this process. At 1440x900 and 1280x800:
// N  New need, step Criteria, with a played answer that holds `what`: each drafted criterion shows its label, ONE description line (the `what`) and one
//    quiet source line (From the job text: "<quote>" on one line with an ellipsis and the whole quote in its tooltip, or Suggested by Moonshine, not in the
//    text); never the fixed sentence; the card head counts "<n> must-have, <m> scored". With an answer that holds no `what`: the source line only.
// S  Create stores `what` as the definition, `quote` and `origin`, one "how it is read" line made of `what`, the drafted label uncut; a hand-typed label
//    is still cut at 120; without `what` the definition is the quote sentence and the three fixed lines stay.
// B  the need's Brief: a must-have chip and a scored line carry the definition and the source in the page's tooltip (hover and keyboard focus); in the
//    Edit state each criterion shows its description line under its name.
// D  "Draft again from the job text" (Edit state, open need with a job text): the waiting line, the dialog (two columns Now and New draft, counts, lists,
//    the line about weights and calibration, the dark blurred layer), Keep changes nothing, Replace swaps the list, sets the new weights, the criteria
//    are drafted (not confirmed); a failed read says so and changes nothing; a closed need and a need with no job text have no button.
// Invented texts and names only. Every address carries nopdl=1. One line per step: OK or BAD; exit 1 on any BAD.  OUT=<folder>: pictures.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const REAL = process.env.APP_REAL || "http://localhost:5342/app/ui/index.html";
if (/:4000\b/.test(REAL)) {
  console.log("BAD APP_REAL points at port 4000: refused");
  process.exit(1);
}
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 540000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 700)));
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const TEXT =
  "Invented job text. We look for a tunnel works planner in Namur. A site safety pass is required. Rail projects for a regional operator, with night works and short possessions of the line, are a plus.";
const LONG =
  "Coordinates underground tunnel boring works with municipal permit offices and regional rail infrastructure operators across Wallonia";
const QRAIL = "Rail projects for a regional operator, with night works and short possessions of the line, are a plus";
const WHAT = {
  safety: "Holds a valid site safety pass, named on the CV or in its certificates.",
  rail: "Has planned works on a rail project, at night or during short possessions.",
  tool: "Uses a planning tool to build a works schedule.",
  long: "Has led the coordination of tunnel works with permit offices and rail operators."
};
const crit = (name, type, weight, origin, quote, what) => ({
  name,
  type,
  weight,
  assess: origin === "stated" && quote ? `Stated in the need: "${quote}"` : "Assumed by the AI: not in the need text",
  ...(what === undefined ? {} : { what }),
  quote,
  origin,
  levels: []
});
const READ_WHAT = {
  title: "Invented tunnel works planner",
  noNeed: false,
  questions: [],
  fields: { location: [], jobTitles: [], years: null, industries: [], languages: [], skills: [] },
  search: null,
  criteria: [
    crit("Site safety pass", "hard", 3, "stated", "A site safety pass is required", WHAT.safety),
    crit("Rail projects", "soft", 2, "stated", QRAIL, WHAT.rail),
    crit(LONG, "soft", 2, "stated", "tunnel works planner", WHAT.long),
    crit("Planning software", "soft", 1, "assumed", "", WHAT.tool)
  ]
};
const READ_NOWHAT = { ...READ_WHAT, criteria: READ_WHAT.criteria.map(({ what, ...c }) => c) };
const READ_AGAIN = {
  ...READ_WHAT,
  criteria: [
    crit("Night works", "soft", 2, "stated", "night works", "Has worked night shifts on a works site."),
    crit(
      "Short possessions",
      "soft",
      1,
      "stated",
      "short possessions of the line",
      "Has planned works inside short possessions of a rail line."
    ),
    crit("Safety pass held", "hard", 3, "stated", "A site safety pass is required", WHAT.safety),
    crit("French", "hard", 3, "stated", "in Namur", "Speaks French at work.")
  ]
};
const FIXED = /Stated in the need|Assumed by the AI/;

async function openReal([w, h], st) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(6000);
  const errs = [];
  st.ai = st.ai || [];
  st.store = st.store || {};
  st.puts = st.puts || [];
  p.on("pageerror", x => errs.push(String(x.message).slice(0, 200)));
  p.errs = errs;
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        pa = new URL(q.url()).pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/copy/clients")
        return J(200, {
          mode: "real",
          available: true,
          total: 1,
          offset: 0,
          limit: 50,
          clients: [
            {
              id: "company:1",
              crmNumber: "1",
              name: "Invented Fennimoor Ltd",
              state: { code: 1, label: "Prospect" },
              town: "Namur",
              sector: null,
              domain: null,
              owner: null,
              contacts: 0,
              needs: 0,
              openNeeds: 0,
              proposals: 0,
              lastContact: null,
              removedAt: null,
              lastContactType: null,
              sent: 0,
              accepted: 0,
              placedNow: 0,
              relationship: null,
              logo: null
            }
          ]
        });
      if (pa === "/api/v3/copy/requests")
        return J(200, { mode: "real", available: true, total: 0, offset: 0, limit: 20, tookMs: 1, requests: [] });
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: false, reason: "not in this test" });
      if (pa === "/api/v3/ai/read-need") {
        st.ai.push(q.postData() || "");
        if (st.delay) await wait(st.delay);
        return st.fail
          ? J(503, { error: { code: "unavailable", message: "not reached in this test" } })
          : J(200, st.read);
      }
      if (pa === "/api/v3/boot")
        return J(404, {
          error: { code: "not-found", message: "the store of this test answers on the state route" }
        }); /* the start read falls back to the state route, answered here */
      if (pa === "/api/v3/state" && q.method() === "GET")
        return J(200, { docs: st.store, at: {}, me: { userId: "u-test", email: "invented.user@example.test" } });
      if (pa.startsWith("/api/v3/state/")) {
        const key = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          st.puts.push(key);
          try {
            st.store[key] = JSON.parse(q.postData() || "{}").value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, at: "t" + st.puts.length });
        }
        return key in st.store
          ? J(200, { value: st.store[key], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document under this key" } });
      }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
    }
  );
  return p;
}
async function toCriteria(p, text) {
  await p.goto(REAL + "?view=o01-newneed&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1500);
  const c = await p.locator(".o01nn-cl[data-s-client]").count();
  if (c) await p.click(".o01nn-cl[data-s-client] >> nth=0");
  else await p.click("[data-s-pool]");
  await p.waitForTimeout(300);
  await p.click("[data-s-next]");
  await p.waitForTimeout(450);
  if (await p.locator('[data-s-tab="paste"]').count()) {
    await p.click('[data-s-tab="paste"]');
    await p.waitForTimeout(250);
  }
  await p.fill("[data-s-title]", "Invented tunnel works planner");
  if (text) await p.fill("[data-s-jd]", text);
  await p.waitForTimeout(300);
  await p.click("[data-s-next]");
  await p.waitForTimeout(2200);
}
const stepOf = p => p.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step || "none");
async function addByWin(p, kind, name) {
  await p.click("#view [data-s-addwin] >> nth=0");
  await p.waitForTimeout(400);
  await p.click(`#view [data-cr-win] [data-tpl="${kind}"]`);
  await p.waitForTimeout(400);
  await p.fill('#view [data-cr-win] [data-in="name"]', name);
  await p.click('#view [data-cr-win] [data-a="save"]');
  await p.waitForTimeout(500);
}
async function createNeed(p) {
  for (let i = 0; i < 4 && (await stepOf(p)) !== "done"; i++) {
    await p.click("[data-s-next]");
    await p.waitForTimeout(700);
  }
}
const rowsNN = p =>
  p.evaluate(
    fixed =>
      [...document.querySelectorAll(".o01nn-al .o01nn-ar")].map(r => {
        const w = r.querySelector("[data-o01cc-what]"),
          s = r.querySelector("[data-o01cc-src]"),
          cs = s ? getComputedStyle(s) : null,
          lh = cs ? parseFloat(cs.lineHeight) || 16 : 0;
        return {
          label: (r.querySelector("[data-s-cname]") || {}).textContent || "",
          what: w ? w.textContent : null,
          whatEmpty: w ? !w.textContent.trim() : null,
          src: s ? s.textContent : null,
          tip: s ? s.getAttribute("data-tip") : null,
          oneLine: s ? s.getBoundingClientRect().height <= lh * 1.5 : null,
          ell: cs ? cs.textOverflow === "ellipsis" && cs.whiteSpace === "nowrap" : null,
          cut: s ? s.scrollWidth > s.clientWidth : null,
          fixed: fixed.test(r.innerText),
          smalls: r.querySelectorAll(".t > small").length
        };
      }),
    /Stated in the need|Assumed by the AI/
  );
const headNN = p =>
  p.evaluate(() => {
    const h = [...document.querySelectorAll(".o01nn-c .mh")].find(x => /Assessment criteria/.test(x.innerText));
    const c = h && h.querySelector("[data-o01cc-count]");
    return c ? c.textContent.trim() : null;
  });
const modelOf = p =>
  p.evaluate(() => {
    const X = window.moonshine.O01X,
      m = X && X.model;
    return m && m.crit
      ? m.crit.map(c => ({
          id: c.id,
          name: c.name,
          def: c.def,
          quote: c.quote,
          origin: c.origin,
          what: c.what,
          assess: c.assess,
          must: !!c.must,
          w: m.S && m.S.w ? m.S.w[c.id] : null
        }))
      : null;
  });
const toBrief = async p => {
  await p.evaluate(() => window.moonshine.APP.go("o01-need"));
  await p.waitForSelector('.ned-b[data-t="crit"] [data-crit]', { timeout: 12000, state: "attached" });
  await p.waitForTimeout(700);
  await p.evaluate(() => {
    const v = document.querySelector('.ned-b[data-t="crit"]');
    if (v) v.scrollIntoView({ block: "center" });
  });
  await p.waitForTimeout(300);
};
const tipNow = p =>
  p.evaluate(() => {
    const t = document.getElementById("atl-tip");
    return t && t.classList.contains("on") ? t.textContent : null;
  });
const names = m => (m || []).map(c => c.name);
const dlgOf = p =>
  p.evaluate(() => {
    const o = [...document.querySelectorAll(".o01ov")].find(x => x.querySelector(".o01cc-dlg"));
    if (!o) return null;
    let bd = "";
    try {
      const s = getComputedStyle(o, "::backdrop");
      bd = (s.backdropFilter || s.webkitBackdropFilter || "") + " " + s.backgroundColor;
    } catch (e) {
      bd = String(e);
    }
    const fb = getComputedStyle(o);
    const col = k => {
      const c = o.querySelector(`[data-o01cc-col="${k}"]`);
      return c
        ? {
            head: (c.querySelector("h4") || {}).textContent || "",
            n: (c.querySelector("[data-o01cc-n]") || {}).textContent || "",
            items: [...c.querySelectorAll("[data-o01cc-item]")].map(i => ({
              label: (i.querySelector("b") || {}).textContent || "",
              what: (i.querySelector("small") || {}).textContent || ""
            }))
          }
        : null;
    };
    return {
      open: o.matches(":popover-open") || o.classList.contains("ned-pop-fallback"),
      blur: /blur/.test(bd) || /blur/.test(fb.backdropFilter || ""),
      dark: /rgba\(15, 17, 21/.test(bd) || /rgba\(15, 17, 21/.test(fb.backgroundColor),
      now: col("now"),
      nw: col("new"),
      warn: (o.querySelector("[data-o01cc-warn]") || {}).textContent || "",
      btns: [...o.querySelectorAll("button")].map(x => x.innerText.trim()).filter(Boolean)
    };
  });

for (const sz of [
  [1440, 900],
  [1280, 800]
]) {
  const W = sz[0];
  /* N and S with `what` */
  try {
    const st = { read: READ_WHAT },
      p = await openReal(sz, st);
    await toCriteria(p, TEXT);
    const r = await rowsNN(p),
      hd = await headNN(p);
    if (OUT) {
      await p.evaluate(() => {
        const h = [...document.querySelectorAll(".o01nn-c .mh")].find(x => /Assessment criteria/.test(x.innerText));
        if (h) h.scrollIntoView({ block: "start" });
      });
      await p.waitForTimeout(250);
      await p.screenshot({ path: path.join(OUT, `step-criteria-what-${W}.png`) });
    }
    const byL = l => r.find(x => x.label === l) || {};
    const s = byL("Site safety pass"),
      ra = byL("Rail projects"),
      to = byL("Planning software"),
      lo = byL(LONG);
    say(
      st.ai.length === 1 &&
        r.length === 4 &&
        s.what === WHAT.safety &&
        ra.what === WHAT.rail &&
        to.what === WHAT.tool &&
        lo.what === WHAT.long &&
        r.every(x => !x.fixed),
      `N1 at ${W}: each drafted criterion shows its label and ONE description line, the AI's sentence; the fixed sentence shows nowhere`,
      r
    );
    say(
      s.src === 'From the job text: "A site safety pass is required"' &&
        ra.src === `From the job text: "${QRAIL}"` &&
        ra.tip === QRAIL &&
        ra.oneLine &&
        ra.ell &&
        to.src === "Suggested by Moonshine, not in the text" &&
        r.every(x => x.oneLine),
      `N2 at ${W}: under it one quiet source line, the quote on one line with an ellipsis and the whole quote in its tooltip, or "Suggested by Moonshine, not in the text"`,
      r.map(x => ({ src: x.src, tip: x.tip, oneLine: x.oneLine, ell: x.ell, cut: x.cut }))
    );
    say(hd === "1 must-have, 3 scored", `N3 at ${W}: the card head counts "1 must-have, 3 scored"`, hd);
    /* a hand-typed scored criterion with a long label */
    await addByWin(
      p,
      "found",
      "Hand typed " + "x".repeat(130)
    ); /* was: the chip "A scored criterion", then the name typed in the row */
    await createNeed(p);
    const m = await modelOf(p);
    const g = l => (m || []).find(c => c.name === l) || {};
    const hand = (m || []).find(c => /^Hand typed/.test(c.name)) || {};
    say(
      g("Site safety pass").def === WHAT.safety &&
        g("Site safety pass").quote === "A site safety pass is required" &&
        g("Site safety pass").origin === "stated" &&
        g("Planning software").origin === "assumed" &&
        g("Planning software").quote === "" &&
        JSON.stringify(g("Rail projects").assess) === JSON.stringify([WHAT.rail]),
      `S1 at ${W}: Create stores what as the definition, quote and origin beside it, and one "how it is read" line made of what`,
      m
    );
    say(
      g(LONG).name === LONG && LONG.length > 120 && hand.name && hand.name.length === 120,
      `S2 at ${W}: the drafted label is stored uncut (${LONG.length} characters), a hand-typed one is still cut at 120`,
      { long: (g(LONG).name || "").length, hand: (hand.name || "").length }
    );
    /* B: the Brief */
    await toBrief(p);
    await p.mouse.move(2, 2);
    await p.waitForTimeout(400);
    const chip = p.locator('.ned-b[data-t="crit"] .ned-chip[data-crit]').first(),
      sc = p.locator('.ned-b[data-t="crit"] .ned-cr[data-crit] .ned-cn').first();
    const chipTip = await chip.getAttribute("data-tip").catch(() => null),
      scTip = await sc.getAttribute("data-tip").catch(() => null);
    await chip.hover().catch(() => {});
    await p.waitForTimeout(700);
    const hov = await tipNow(p);
    await p.mouse.move(2, 2);
    await p.waitForTimeout(400);
    await p.keyboard.press("Shift");
    await sc.evaluate(e => e.focus()).catch(() => {});
    await p.waitForTimeout(500);
    const foc = await tipNow(p);
    if (OUT) await p.screenshot({ path: path.join(OUT, `brief-tip-${W}.png`) });
    say(
      !!chipTip &&
        chipTip.includes(WHAT.safety) &&
        chipTip.includes('From the job text: "A site safety pass is required"') &&
        hov === chipTip,
      `B1 at ${W}: a must-have chip shows its definition and source in the page's tooltip on hover`,
      { chipTip, hov }
    );
    say(
      !!scTip &&
        /From the job text|Suggested by Moonshine/.test(scTip) &&
        Object.values(WHAT).some(x => scTip.includes(x)) &&
        foc === scTip,
      `B2 at ${W}: a scored line shows its definition and source in the tooltip on keyboard focus`,
      { scTip, foc }
    );
    await p.click('.ned-b[data-t="crit"] [data-ned-edit]');
    await p.waitForTimeout(400);
    const ed = await p.evaluate(() =>
      [...document.querySelectorAll('.ned-b[data-t="crit"] [data-crit]')].map(c => ({
        id: c.dataset.crit,
        line: (c.querySelector("[data-o01cc-what]") || {}).textContent || null
      }))
    );
    say(
      ed.length === 5 && ed.filter(x => x.line).length === 5 && ed.some(x => x.line === WHAT.safety),
      `B3 at ${W}: in the Edit state each criterion shows its description line under the name`,
      ed
    );
    if (OUT) await p.screenshot({ path: path.join(OUT, `brief-edit-${W}.png`) });
    /* D: Draft again, Keep */
    const m0 = names(await modelOf(p));
    const btn = p.locator('.ned-b[data-t="crit"] [data-o01cc-redraft]');
    const hadBtn = (await btn.count()) === 1;
    say(
      (await btn.count()) === 1 && /Draft again from the job text/.test(await btn.innerText().catch(() => "")),
      `D1 at ${W}: in the Edit state of an open need with a job text: one button "Draft again from the job text"`,
      { count: await btn.count() }
    );
    st.read = READ_AGAIN;
    st.delay = 1500;
    const a0 = st.ai.length;
    await btn.click().catch(() => {});
    await p.waitForTimeout(400);
    const waiting = await p.evaluate(() => {
      const x = document.querySelector('.ned-b[data-t="crit"] [data-o01cc-wait]');
      return x ? x.textContent.trim() : null;
    });
    await p.waitForTimeout(1800);
    const d = await dlgOf(p);
    st.delay = 0;
    if (OUT) await p.screenshot({ path: path.join(OUT, `dialog-${W}.png`) });
    say(
      !!waiting && /reads the job text/i.test(waiting),
      `D2 at ${W}: while the reading runs, the page's waiting line`,
      waiting
    );
    say(
      st.ai.length === a0 + 1 &&
        JSON.parse(st.ai[st.ai.length - 1] || "{}").text &&
        d &&
        d.open &&
        d.dark &&
        d.blur &&
        d.now &&
        d.nw &&
        /^Now/.test(d.now.head) &&
        /^New draft/.test(d.nw.head) &&
        d.now.n === "1 must-have, 4 scored" &&
        d.nw.n === "2 must-have, 2 scored" &&
        d.nw.items.length === 4 &&
        d.nw.items.every(i => i.label && i.what) &&
        d.now.items.length === 5,
      `D3 at ${W}: one read of the job text, then the dialog over a dark blurred layer: columns Now and New draft, their counts and lists (label, description line)`,
      { calls: st.ai.length - a0, d }
    );
    say(
      d &&
        d.btns.includes("Replace my criteria") &&
        d.btns.includes("Keep mine") &&
        /weights and calibration of this need start again/i.test(d.warn),
      `D4 at ${W}: buttons "Replace my criteria" and "Keep mine", and the line under them before the click: the weights and calibration start again`,
      d && { btns: d.btns, warn: d.warn }
    );
    await p.click(".o01cc-dlg [data-o01cc-keep]").catch(() => {});
    await p.waitForTimeout(500);
    const mk = names(await modelOf(p)),
      dk = await dlgOf(p);
    say(
      !!(d && d.open) && !dk && JSON.stringify(mk) === JSON.stringify(m0),
      `D5 at ${W}: Keep mine closes the dialog (seen open before) and changes nothing`,
      { seen: !!(d && d.open), open: !!dk, before: m0, after: mk }
    );
    /* Replace */
    await p.evaluate(() => {
      const X = window.moonshine.O01X;
      if (X.confirmCrit) X.confirmCrit(X.open);
    });
    const ed2 = p.locator('.ned-b[data-t="crit"] [data-ned-edit]');
    if (await ed2.count()) {
      await ed2.click();
      await p.waitForTimeout(300);
    }
    await p.click('.ned-b[data-t="crit"] [data-o01cc-redraft]').catch(() => {});
    await p.waitForTimeout(900);
    await p.click(".o01cc-dlg [data-o01cc-replace]").catch(() => {});
    await p.waitForTimeout(700);
    const mr = await modelOf(p),
      ok = await p.evaluate(() => {
        const X = window.moonshine.O01X;
        return {
          critOK: X.critOK ? X.critOK(X.open) : "none",
          head: (document.querySelector('.ned-b[data-t="crit"] [data-ned-chead]') || {}).textContent || ""
        };
      });
    const sw = (mr || []).filter(c => !c.must).map(c => c.w);
    say(
      JSON.stringify(names(mr)) === JSON.stringify(READ_AGAIN.criteria.map(c => c.name)) &&
        (mr || []).filter(c => c.must).length === 2 &&
        JSON.stringify(sw) === JSON.stringify([67, 33]) &&
        !ok.critOK &&
        /^DRAFTED/.test(ok.head) &&
        (mr || []).every(c => c.def && !FIXED.test(c.def)),
      `D6 at ${W}: Replace my criteria swaps the list, sets the new weights (2 and 1 -> 67% and 33%), the criteria are drafted, not confirmed`,
      { mr: names(mr), sw, ok }
    );
    if (OUT) await p.screenshot({ path: path.join(OUT, `brief-replaced-${W}.png`) });
    /* failed read */
    const m1 = names(await modelOf(p));
    const ed3 = p.locator('.ned-b[data-t="crit"] [data-ned-edit]');
    if (await ed3.count()) {
      await ed3.click();
      await p.waitForTimeout(300);
    }
    st.fail = true;
    await p.click('.ned-b[data-t="crit"] [data-o01cc-redraft]').catch(() => {});
    await p.waitForTimeout(900);
    st.fail = false;
    const fl = await p.evaluate(() => {
        const x = document.querySelector('.ned-b[data-t="crit"] [data-o01cc-fail]');
        return x ? x.textContent.trim() : null;
      }),
      df = await dlgOf(p);
    say(
      !!fl && /could not read/i.test(fl) && !df && JSON.stringify(names(await modelOf(p))) === JSON.stringify(m1),
      `D7 at ${W}: a failed read says so in words and changes nothing`,
      { fl, dialog: !!df }
    );
    /* closed need */
    /* the need is closed and stored so; the page is opened again (a fresh Brief: the page keeps the Brief of the open need across its own redraws) */
    await p.evaluate(() => {
      const X = window.moonshine.O01X;
      X.open.state = "closed";
      X.save("needs");
      X.save("ui");
    });
    await p.waitForTimeout(1500);
    await p.goto(REAL + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" });
    await p.waitForFunction(
      () => window.moonshine.O01X && window.moonshine.APP && Array.isArray(window.moonshine.O01X.needs),
      null,
      {
        timeout: 12000
      }
    );
    await p.waitForTimeout(1200);
    const reopened = await p.evaluate(() => {
      const X = window.moonshine.O01X,
        i = X.needs.findIndex(x => x && x.need === "Invented tunnel works planner");
      if (i < 0) return null;
      X.ui.open = i;
      X.open = X.needs[i];
      return X.needs[i].state;
    });
    await toBrief(p);
    const cl = await p.evaluate(() => ({
      redraft: document.querySelectorAll("[data-o01cc-redraft]").length,
      edit: document.querySelectorAll('.ned-b[data-t="crit"] [data-ned-edit]').length
    }));
    if (await p.locator('.ned-b[data-t="crit"] [data-ned-edit]').count()) {
      await p.click('.ned-b[data-t="crit"] [data-ned-edit]');
      await p.waitForTimeout(300);
    }
    const cl2 = await p.evaluate(() => ({ redraft: document.querySelectorAll("[data-o01cc-redraft]").length }));
    say(
      hadBtn && reopened === "closed" && cl.redraft === 0 && cl2.redraft === 0,
      `D8 at ${W}: the need that showed the button (D1), once closed and opened again, has none`,
      { hadBtn, reopened, ...cl, afterEditClick: cl2.redraft }
    );
    say(p.errs.length === 0, `N-D at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `N-D at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 240));
  }
  /* N and S without `what` */
  try {
    const st = { read: READ_NOWHAT },
      p = await openReal(sz, st);
    await toCriteria(p, TEXT);
    const r = await rowsNN(p);
    if (OUT) {
      await p.evaluate(() => {
        const h = [...document.querySelectorAll(".o01nn-c .mh")].find(x => /Assessment criteria/.test(x.innerText));
        if (h) h.scrollIntoView({ block: "start" });
      });
      await p.waitForTimeout(250);
      await p.screenshot({ path: path.join(OUT, `step-criteria-nowhat-${W}.png`) });
    }
    say(
      r.length === 4 && r.every(x => x.what === null && x.src && !x.fixed && x.smalls === 0),
      `N4 at ${W}: an answer with no what: the source line only (no empty line, no placeholder, no fixed sentence)`,
      r
    );
    await createNeed(p);
    const m = await modelOf(p),
      g = (m || []).find(c => c.name === "Site safety pass") || {};
    say(
      g.def === 'Stated in the need: "A site safety pass is required"' &&
        Array.isArray(g.assess) &&
        g.assess.length === 3 &&
        g.quote === "A site safety pass is required" &&
        g.origin === "stated",
      `S3 at ${W}: without what the definition is the quote sentence as today, the three fixed lines stay, quote and origin are stored`,
      g
    );
    say(p.errs.length === 0, `N4-S3 at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `N4-S3 at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 240));
  }
}
/* D9: a need with criteria and no job text has no button (one size: the rule has no size) */
try {
  const st = { read: READ_WHAT },
    p = await openReal([1440, 900], st);
  await toCriteria(p, "");
  await addByWin(p, "flag", "Invented hand must-have");
  await addByWin(p, "found", "Invented hand scored one");
  await addByWin(
    p,
    "found",
    "Invented hand scored two"
  ); /* was: the three chips, each click with .catch, so their absence went unseen */
  await createNeed(p);
  const jt = await p.evaluate(() => (window.moonshine.O01X.open && window.moonshine.O01X.open.jobText) || "");
  await toBrief(p);
  const e = p.locator('.ned-b[data-t="crit"] [data-ned-edit]');
  if (await e.count()) {
    await e.click();
    await p.waitForTimeout(300);
  }
  const c = await p.evaluate(() => ({
    redraft: document.querySelectorAll("[data-o01cc-redraft]").length,
    crit: document.querySelectorAll('.ned-b[data-t="crit"] [data-crit]').length,
    editing: /EDITING/.test((document.querySelector('.ned-b[data-t="crit"] [data-ned-chead]') || {}).textContent || "")
  }));
  say(
    !jt && c.crit >= 2 && c.editing && c.redraft === 0,
    `D9: a need with no job text has no "Draft again" button in the Edit state`,
    { jt, ...c }
  );
  say(p.errs.length === 0, "D9: no page error", p.errs);
  await p.close();
} catch (e) {
  say(false, "D9: ran to its end", String(e).split("\n")[0].slice(0, 240));
}
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
