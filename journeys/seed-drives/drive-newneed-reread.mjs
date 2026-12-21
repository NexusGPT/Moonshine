// no second reading. Real mode, every route answered in the page (invented texts, no AI), 1440x900 and 1280x800. R1 text 1 read once, the failure line;
// R2 text 2 read again by itself, one quiet line while it reads, then its search and its criteria; R3 an unchanged text is not read again; R4 a reading
// still running when the text changes does not land on the newer text; R5 "Read the job description" and "Read again" after a change.
// APP_BASE sets the app address.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const BASE = process.env.APP_BASE || "http://localhost:5404/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 400000);
const SIZES = (process.env.RR_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600)));
};
const T1 = "Invented",
  T2 =
    "Invented ALPHA planner for invented works.\nA degree in invented studies.\nAt most 6 years of experience.\nTop of the class.",
  T3 =
    "Invented BETA analyst for invented records.\nA degree in invented figures.\nAt most 4 years of experience.\nTop of the class.";
const kw = w => ({ concept: w, fr: [w], nl: [w], en: [w], from: w });
const answer = text =>
  /ALPHA/.test(text)
    ? {
        title: null,
        criteria: [
          { name: "Invented alpha degree", type: "hard", weight: 0, assess: "Stated in the need" },
          { name: "Invented alpha planning", type: "soft", weight: 5, assess: "Stated in the need" }
        ],
        search: {
          location: [],
          languages: [],
          keywords: [kw("alphakw")],
          pastCompanies: [],
          currentCompanies: [],
          schools: [],
          fieldsOfStudy: [],
          years: { min: null, max: 6 },
          notes: []
        }
      }
    : /BETA/.test(text)
      ? {
          title: null,
          criteria: [{ name: "Invented beta degree", type: "hard", weight: 0, assess: "Stated in the need" }],
          search: {
            location: [],
            languages: [],
            keywords: [kw("betakw")],
            pastCompanies: [],
            currentCompanies: [],
            schools: [],
            fieldsOfStudy: [],
            years: { min: null, max: 4 },
            notes: []
          }
        }
      : { title: null, criteria: [], search: null, noSearch: true };
async function open([w, h], st) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(6000);
  const errs = [];
  st.calls = [];
  st.store = {};
  st.hold = null;
  st.held = [];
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
        let text = "";
        try {
          text = JSON.parse(q.postData() || "{}").text || "";
        } catch (e) {
          text = q.postData() || "";
        }
        st.calls.push({ pa, text });
        const a = answer(text);
        if (st.hold && st.hold.test(text)) return new Promise(res => st.held.push(() => res(J(200, a))));
        return J(200, a);
      }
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
              id: "company:83001",
              crmNumber: "83001",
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
  await p.goto(BASE + "?view=o01-newneed&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1500);
  p.errs = errs;
  return p;
}
const view = p =>
  p.evaluate(() => {
    const g = document.querySelector("[data-s-gline]"),
      card = document.querySelector("[data-s-scard]"),
      rows = [...document.querySelectorAll(".o01nn-ar [data-s-cname]")].map(x => x.textContent);
    return {
      quiet: [...document.querySelectorAll("#view .o01nn-sync")]
        .map(x => x.innerText.trim())
        .filter(x => x === "Moonshine reads the text"),
      step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step,
      gline: g ? g.innerText.replace(/\s+/g, " ").trim() : null,
      card: card ? card.innerText.replace(/\s+/g, " ").slice(0, 400) : null,
      rows
    };
  });
const setText = async (p, t) => {
  if (await p.locator('[data-s-tab="paste"]').count()) {
    await p.click('[data-s-tab="paste"]');
    await p.waitForTimeout(300);
  }
  await p.fill("[data-s-jd]", t);
  await p.waitForTimeout(400);
  if ((await p.locator("[data-s-title]").count()) && !(await p.inputValue("[data-s-title]")).trim()) {
    await p.fill("[data-s-title]", "Invented role");
    await p.waitForTimeout(300);
  }
}; /* Next needs a title */
const next = async p => {
    await p.click("[data-s-next]");
    await p.waitForTimeout(2200);
  },
  backTo = async p => {
    await p.click("[data-s-back]");
    await p.waitForTimeout(800);
  };
let p0 = null;
for (const sz of SIZES) {
  const W = sz[0];
  try {
    const st = {},
      p = (p0 = await open(sz, st));
    await p.click(".o01nn-cl[data-s-client] >> nth=0");
    await p.waitForTimeout(400);
    await next(p);
    await setText(p, T1);
    await next(p);
    const a = await view(p);
    say(
      a.step === "criteria" && st.calls.length === 1 && /could not write the search/.test(a.gline || ""),
      `R1 at ${W}: text 1 is read once, the failure line shows`,
      { calls: st.calls.length, gline: a.gline }
    );
    await backTo(p);
    await setText(p, T2);
    st.hold = /ALPHA/;
    await next(p);
    const m = await view(p);
    say(
      st.calls.length === 2 && /ALPHA/.test(st.calls[1] ? st.calls[1].text : ""),
      `R2 at ${W}: the changed text is read again by itself on entering Criteria`,
      { calls: st.calls.map(c => c.text.slice(0, 20)) }
    );
    say(
      (m.quiet || []).length === 1,
      `R2 at ${W}: the header says "Moonshine reads the text" while the changed text is read`,
      m.quiet
    );
    st.hold = null;
    st.held.splice(0).forEach(f => f());
    await p.waitForTimeout(2500);
    const c = await view(p);
    say(
      !c.gline && /alphakw/.test(c.card || "") && c.rows.includes("Invented alpha degree"),
      `R2 at ${W}: its search (keyword alphakw) and its criteria show, the failure line is gone`,
      c
    );
    await backTo(p);
    await next(p);
    const u = await view(p);
    say(
      st.calls.length === 2 && u.rows.includes("Invented alpha degree"),
      `R3 at ${W}: Back then Next with the text unchanged: no new reading`,
      { calls: st.calls.length }
    );
    /* R4: a reading in progress when the text changes again */
    await backTo(p);
    await setText(p, T3);
    st.hold = /BETA/;
    await next(p);
    const k1 = st.calls.length;
    await backTo(p);
    await setText(p, T2 + "\nInvented extra line.");
    st.hold = null;
    st.held.splice(0).forEach(f => f());
    await p.waitForTimeout(1500);
    await next(p);
    await p.waitForTimeout(1500);
    const r = await view(p);
    say(
      k1 === 3 &&
        !/betakw/.test(r.card || "") &&
        /alphakw/.test(r.card || "") &&
        !r.rows.includes("Invented beta degree") &&
        /ALPHA[\s\S]*extra/.test(st.calls[st.calls.length - 1].text),
      `R4 at ${W}: a reading of an older text that ends after a change does not land; the newest text is read`,
      { calls: st.calls.map(c => c.text.slice(0, 12)), rows: r.rows, card: (r.card || "").slice(0, 160) }
    );
    /* R5: the two buttons after a change */
    await backTo(p);
    await setText(p, T3);
    const k2 = st.calls.length;
    const rb = p.locator("[data-s-found] [data-s-read], .o01nn-rd2 [data-s-read]").first();
    if (await rb.count()) {
      await rb.click();
      await p.waitForTimeout(2000);
    }
    say(st.calls.length === k2 + 1, `R5 at ${W}: "Read the job description" on the changed text reads it once`, {
      before: k2,
      after: st.calls.length
    });
    await next(p);
    const k3 = st.calls.length;
    const v = await view(p);
    say(
      k3 === k2 + 1 && v.rows.includes("Invented beta degree"),
      `R5 at ${W}: then Next: criteria reads nothing more (that text was read)`,
      { calls: k3, rows: v.rows }
    );
    say(p.errs.length === 0, `R at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(
      false,
      `R at ${W}: ran to its end`,
      String(e).split("\n")[0].slice(0, 300) + " | step: " + JSON.stringify(await view(p0).catch(() => "?"))
    );
  }
}
await b.close();
clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
