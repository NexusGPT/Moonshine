// Owner's case as a shape: a one-word job text, Criteria, Back, a job text of about 19 words, Criteria: nothing drafted, only the first text read.
// a: a changed text is read again by itself on reaching Criteria (real mode) when the list is empty or holds only untouched drafted rows; the new draft
//    replaces the drafted rows, hand rows stay. b: a drafted row changed by hand: nothing replaced, one line "The job text changed since Moonshine drafted
//    these criteria." and "Draft again from the text" (keeps hand rows, replaces drafted ones). c: while a drafting runs the header says "Moonshine reads the
//    text"; a change during it gives one more read after it ends, never two at once. d: an empty or blank text starts nothing and shows no line.
// Every route is answered in the page (invented texts, no AI, no server data); the drafting calls are counted. APP_BASE (real), APP_SAMPLE.
import "./lib/env.mjs";
import path from "node:path";
const REAL = process.env.APP_BASE || "http://localhost:5404/app/ui/index.html",
  SAMPLE = process.env.APP_SAMPLE || "http://localhost:5403/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 500000);
const SIZES = (process.env.RD_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number)),
  MODES = (process.env.RD_MODES || "real,sample").split(",");
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500)));
};
const T1 = "Invented";
const T19 =
  "Invented ALPHA planner for invented rail works, with a degree in invented studies, at most six years, top of class.";
const T19B =
  "Invented BETA analyst for invented water works, with a degree in invented figures, at most four years, top of class.";
const T19C =
  "Invented GAMMA buyer for invented road works, with a degree in invented trade, at most five years, top of class.";
const kw = w => ({ concept: w, fr: [w], nl: [w], en: [w], from: w });
const S0 = w => ({
  location: [],
  languages: [],
  keywords: [kw(w)],
  pastCompanies: [],
  currentCompanies: [],
  schools: [],
  fieldsOfStudy: [],
  years: { min: null, max: 6 },
  notes: []
});
const answer = t =>
  /ALPHA/.test(t)
    ? {
        criteria: [
          { name: "Alpha degree", type: "hard", weight: 0, assess: "Stated in the need" },
          { name: "Alpha planning", type: "soft", weight: 5, assess: "Stated in the need" }
        ],
        search: S0("alphakw")
      }
    : /BETA/.test(t)
      ? {
          criteria: [
            { name: "Beta degree", type: "hard", weight: 0, assess: "Stated in the need" },
            { name: "Beta records", type: "soft", weight: 5, assess: "Stated in the need" }
          ],
          search: S0("betakw")
        }
      : /GAMMA/.test(t)
        ? {
            criteria: [{ name: "Gamma trade", type: "soft", weight: 5, assess: "Stated in the need" }],
            search: S0("gammakw")
          }
        : { criteria: [], search: null, noSearch: true };
async function open(mode, [w, h], st) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(6000);
  const errs = [];
  Object.assign(st, { calls: [], store: {}, hold: null, held: [], live: 0, maxLive: 0 });
  p.on("pageerror", x => errs.push(String(x.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    r => {
      const q = r.request(),
        u = new URL(q.url()),
        pa = u.pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa.startsWith("/api/v3/ai/")) {
        let t = "";
        try {
          t = JSON.parse(q.postData() || "{}").text || "";
        } catch (e) {
          t = "";
        }
        st.calls.push(t);
        st.live++;
        st.maxLive = Math.max(st.maxLive, st.live);
        const a = { title: null, ...answer(t) };
        const done = () => {
          st.live--;
          return J(200, a);
        };
        if (st.hold && st.hold.test(t)) return new Promise(res => st.held.push(() => res(done())));
        return done();
      }
      if (mode === "sample") return J(503, { error: { code: "unavailable", message: "not in this test" } });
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
              id: "company:84001",
              crmNumber: "84001",
              name: "Invented Works",
              state: { code: 1, label: "Client" },
              town: null,
              sector: null,
              domain: null,
              owner: null,
              contacts: 0,
              needs: 1,
              openNeeds: 1,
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
      if (pa === "/api/v3/state" && q.method() === "GET")
        return J(200, { docs: st.store, at: {}, me: { userId: "u-test", email: "invented.user@example.test" } });
      if (pa.startsWith("/api/v3/state/")) {
        const key = decodeURIComponent(pa.slice(20));
        if (q.method() === "PUT") {
          try {
            st.store[key] = JSON.parse(q.postData() || "{}").value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, at: "t1" });
        }
        return key in st.store
          ? J(200, { value: st.store[key], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document under this key" } });
      }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
    }
  );
  await p.goto(
    mode === "sample"
      ? SAMPLE + "?view=o01-newneed&nopdl=1&nostore=1&chrome=0"
      : REAL + "?view=o01-newneed&nopdl=1&chrome=0",
    { waitUntil: "load" }
  );
  await p.waitForTimeout(1500);
  p.errs = errs;
  return p;
}
const LINE = "The job text changed since Moonshine drafted these criteria.";
const view = p =>
  p.evaluate(L => {
    const card = [...document.querySelectorAll("#view section.card")].find(s =>
      /Assessment criteria/.test((s.querySelector("h3") || {}).textContent || "")
    );
    return {
      step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step,
      rows: card ? [...card.querySelectorAll(".o01nn-ar [data-s-cname]")].map(x => x.textContent.trim()) : null,
      head: card ? (card.querySelector(".o01nn-sync") || {}).textContent : null,
      line: card ? card.innerText.includes(L) : null,
      btn: card
        ? [...card.querySelectorAll("button")].some(x => x.innerText.trim() === "Draft again from the text")
        : null,
      draftBtn: card ? !!card.querySelector("[data-s-nocrit] [data-s-read]") : null
    };
  }, LINE);
const step = p => p.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step);
const setText = async (p, t, keys) => {
  if (await p.locator('[data-s-tab="paste"]').count()) {
    await p.click('[data-s-tab="paste"]');
    await p.waitForTimeout(250);
  }
  if (keys) {
    await p.click("[data-s-jd]");
    await p.keyboard.press("ControlOrMeta+A");
    await p.keyboard.press("Backspace");
    await p.keyboard.type(t, { delay: 2 });
  } else await p.fill("[data-s-jd]", t);
  await p.waitForTimeout(400);
  if ((await p.locator("[data-s-title]").count()) && !(await p.inputValue("[data-s-title]")).trim()) {
    await p.fill("[data-s-title]", "Invented role");
    await p.waitForTimeout(250);
  }
};
const next = async p => {
    await p.click("[data-s-next]");
    await p.waitForTimeout(2200);
  },
  back = async p => {
    await p.click("[data-s-back]");
    await p.waitForTimeout(800);
  };
const toJd = async p => {
  await p.click(".o01nn-cl[data-s-client] >> nth=0");
  await p.waitForTimeout(400);
  await next(p);
};
/* addwin: a criterion added by hand through the add window: "Add criteria", a kind, its name, "Add to the need" */
const addByWin = async (p, kind, name) => {
  await p.click("#view [data-s-addwin] >> nth=0");
  await p.waitForTimeout(400);
  await p.click(`#view [data-tpl="${kind}"]`);
  await p.waitForTimeout(400);
  await p.fill('#view [data-cr-win] [data-in="name"]', name);
  await p.click('#view [data-cr-win] [data-a="save"]');
  await p.waitForTimeout(400);
};
const draftBtn = async p => {
  await p.click("[data-s-nocrit] [data-s-read]");
  await p.waitForTimeout(2200);
};
for (const mode of MODES)
  for (const sz of SIZES) {
    const W = sz[0],
      tag = `${mode} ${W}`;
    if (mode === "real") {
      /* a: the owner's case, then an untouched draft with a hand row, text changed again */
      try {
        const st = {},
          p = await open(mode, sz, st);
        await toJd(p);
        await setText(p, T1);
        await next(p);
        const a0 = await view(p);
        say(st.calls.length === 1 && a0.rows.length === 0, `a0 ${tag}: the one-word text is read once, no criterion`, {
          calls: st.calls,
          rows: a0.rows
        });
        await back(p);
        await setText(p, T19, true);
        await next(p);
        const a1 = await view(p);
        say(
          st.calls.length === 2 && st.calls[1] === T19 && a1.rows.join("|") === "Alpha degree|Alpha planning",
          `a1 ${tag}: the 19-word text replacing it is read again by itself on reaching Criteria; its criteria show`,
          { calls: st.calls.length, rows: a1.rows }
        );
        await back(p);
        await next(p);
        say(st.calls.length === 2, `a2 ${tag}: Back then Next with the text unchanged: no new call`, st.calls.length);
        await addByWin(
          p,
          "flag",
          "Hand licence"
        ); /* addwin: the chips are gone; a hand must-have comes from the add window */
        await back(p);
        await setText(p, T19B);
        await next(p);
        const a3 = await view(p);
        say(
          st.calls.length === 2 && a3.line === true && a3.btn === true,
          `a3 ${tag}: a hand row with the drafted ones: no read by itself, the line and the button`,
          { calls: st.calls.length, rows: a3.rows, line: a3.line }
        );
        say(p.errs.length === 0, `a ${tag}: no page error`, p.errs);
        await p.close();
      } catch (e) {
        say(false, `a ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 300));
      }
      try {
        const st = {},
          p = await open(mode, sz, st);
        await toJd(p);
        await setText(p, T19);
        await next(p);
        await back(p);
        await setText(p, T19B, true);
        await next(p);
        const a4 = await view(p);
        say(
          st.calls.length === 2 && a4.rows.join("|") === "Beta degree|Beta records" && !a4.line,
          `a4 ${tag}: untouched drafted rows, the text changed: read again by itself, the new draft replaces them, no line`,
          { calls: st.calls.length, rows: a4.rows, line: a4.line }
        );
        await p.close();
      } catch (e) {
        say(false, `a4 ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 300));
      }
      /* b: a drafted row renamed by keys; the button by keys keeps the hand row */
      try {
        const st = {},
          p = await open(mode, sz, st);
        await toJd(p);
        await setText(p, T19);
        await next(p);
        await addByWin(p, "found", "Hand scored"); /* addwin: a hand scored criterion from the add window */
        const nm = p.locator(".o01nn-ar [data-s-cname]", { hasText: "Alpha planning" }).first();
        await nm.click();
        await p.keyboard.type(" plus "); /* typed where the click put the caret (End does not move it on this Mac) */
        await p.keyboard.press("Enter");
        await p.waitForTimeout(300);
        await back(p);
        await setText(p, T19B);
        await next(p);
        const b1 = await view(p);
        say(
          st.calls.length === 1 &&
            b1.rows.length === 3 &&
            b1.rows.some(r => /plus/.test(r)) &&
            b1.line === true &&
            b1.btn === true,
          `b1 ${tag}: a drafted row renamed, the text changed: nothing replaced, the line and "Draft again from the text"`,
          { calls: st.calls.length, rows: b1.rows, line: b1.line, btn: b1.btn }
        );
        const bt = p.locator("#view button", { hasText: "Draft again from the text" }).first();
        if (await bt.count()) {
          await bt.focus();
          await p.keyboard.press("Enter");
          await p.waitForTimeout(2500);
        }
        const b2 = await view(p);
        say(
          st.calls.length === 2 && b2.rows.join("|") === "Beta degree|Beta records|Hand scored" && !b2.line,
          `b2 ${tag}: the button (Enter) reads once, replaces the drafted rows, keeps the hand row, the line goes`,
          { calls: st.calls.length, rows: b2.rows, line: b2.line }
        );
        say(p.errs.length === 0, `b ${tag}: no page error`, p.errs);
        await p.close();
      } catch (e) {
        say(false, `b ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 300));
      }
      /* b3: a drafted row removed counts as a change */
      try {
        const st = {},
          p = await open(mode, sz, st);
        await toJd(p);
        await setText(p, T19);
        await next(p);
        await p.locator(".o01nn-ar [data-s-crm]").first().click();
        await p.waitForTimeout(400);
        await back(p);
        await setText(p, T19B);
        await next(p);
        const b3 = await view(p);
        say(
          st.calls.length === 1 && b3.rows.join("|") === "Alpha planning" && b3.line === true,
          `b3 ${tag}: a drafted row removed, the text changed: nothing replaced, the line shows`,
          { calls: st.calls.length, rows: b3.rows, line: b3.line }
        );
        await p.close();
      } catch (e) {
        say(false, `b3 ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 300));
      }
      /* c: a change during a drafting */
      try {
        const st = {},
          p = await open(mode, sz, st);
        await toJd(p);
        await setText(p, T19);
        st.hold = /ALPHA/;
        await next(p);
        const c0 = await view(p);
        say(
          c0.head === "Moonshine reads the text",
          `c1 ${tag}: while the drafting runs the header says "Moonshine reads the text"`,
          c0.head
        );
        await back(p);
        await setText(p, T19C);
        await next(p);
        const k = st.calls.length;
        st.hold = null;
        st.held.splice(0).forEach(f => f());
        await p.waitForTimeout(3500);
        const c1 = await view(p);
        say(
          k === 1 &&
            st.calls.length === 2 &&
            st.calls[1] === T19C &&
            st.maxLive === 1 &&
            c1.rows.join("|") === "Gamma trade",
          `c2 ${tag}: a change during the drafting: one more read when it ends, never two at once, the newest text's criteria`,
          { during: k, calls: st.calls.length, maxLive: st.maxLive, rows: c1.rows }
        );
        await p.close();
      } catch (e) {
        say(false, `c ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 300));
      }
      /* d: a blank text */
      try {
        const st = {},
          p = await open(mode, sz, st);
        await toJd(p);
        await setText(p, T19);
        await next(p);
        await back(p);
        await setText(p, "   ");
        await next(p);
        const d1 = await view(p);
        say(
          (await step(p)) === "criteria" && st.calls.length === 1 && !d1.line,
          `d ${tag}: a blank text starts nothing and shows no line`,
          { calls: st.calls.length, line: d1.line }
        );
        await p.close();
      } catch (e) {
        say(false, `d ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 300));
      }
    } else {
      try {
        const st = {},
          p = await open(mode, sz, st);
        await toJd(p);
        await setText(p, T1);
        await next(p);
        const s0 = await view(p);
        say(
          st.calls.length === 0 && s0.rows.length === 0 && s0.draftBtn,
          `s0 ${tag}: sample mode reads nothing by itself; "Draft from the text" is offered`,
          { calls: st.calls.length, s0 }
        );
        await back(p);
        await setText(p, T19, true);
        await next(p);
        const s1 = await view(p);
        say(
          st.calls.length === 0 && s1.draftBtn && !s1.line,
          `s1 ${tag}: the text replaced: still no call, "Draft from the text" offered, no line`,
          { calls: st.calls.length, s1 }
        );
        await draftBtn(p);
        const s2 = await view(p);
        say(
          st.calls.length === 1 && s2.rows.join("|") === "Alpha degree|Alpha planning",
          `s2 ${tag}: "Draft from the text" reads once and drafts`,
          { calls: st.calls.length, rows: s2.rows }
        );
        await back(p);
        await setText(p, T19B);
        await next(p);
        const s3 = await view(p);
        say(
          st.calls.length === 1 && s3.line === true && s3.btn === true,
          `s3 ${tag}: the text changed after a draft: the line and "Draft again from the text"`,
          { calls: st.calls.length, line: s3.line, btn: s3.btn }
        );
        const bt = p.locator("#view button", { hasText: "Draft again from the text" }).first();
        if (await bt.count()) {
          await bt.click();
          await p.waitForTimeout(2500);
        }
        const s4 = await view(p);
        say(
          st.calls.length === 2 && s4.rows.join("|") === "Beta degree|Beta records" && !s4.line,
          `s4 ${tag}: the button reads once and replaces the drafted rows`,
          { calls: st.calls.length, rows: s4.rows }
        );
        say(p.errs.length === 0, `s ${tag}: no page error`, p.errs);
        await p.close();
      } catch (e) {
        say(false, `s ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 300));
      }
    }
  }
await b.close();
clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
