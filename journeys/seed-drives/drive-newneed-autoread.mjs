// node journeys/v3/drive-newneed-autoread.mjs   New need, Criteria step: with real data, a typed job text that was not read is read ONCE by itself.
// Owner, on the Criteria step with a text that was not read ("Moonshine has not read this job description yet", Keywords empty):
// "i don't see keyword block. Please provide". Rules proven here: (A1) real data, typed text, Next with no click on a read button: one read starts by itself
// and the keyword block fills; (A2) going back and forward reads nothing again for the same text; (A3) a failed read is not tried again by itself and the
// line offers "Read again"; (A4) the sample data starts no read by itself and keeps its button. Every route is answered in the page: no AI call, invented data.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const APP_BASE = process.env.APP_BASE || "http://localhost:5271/app/ui/index.html";
const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/newneed-keywords.json", import.meta.url), "utf8"));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400)));
};
const TEXT = "Invented text of a typed need. A crane licence is required. Based in Ghent, French and Dutch.";
const READ = {
  title: null,
  criteria: [{ name: "Crane licence", type: "hard", weight: 3, assess: "Stated in the need" }],
  search: FX.search
};
async function open(o = {}) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(5000);
  const errs = [],
    ai = [];
  p.on("pageerror", x => errs.push(String(x.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (o.sample)
    await p.route("**/api/v3/ai/read-need", r => {
      ai.push(r.request().postData() || "");
      r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(READ) });
    });
  else
    await p.route(
      u => new URL(u).pathname.startsWith("/api/"),
      r => {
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
                town: "Ghent",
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
        if (pa.startsWith("/api/v3/crm/"))
          return J(200, { mode: "real", available: false, reason: "not in this test" });
        if (pa === "/api/v3/ai/read-need") {
          ai.push(q.postData() || "");
          return o.fail
            ? J(503, { error: { code: "unavailable", message: "not reached in this test" } })
            : J(200, READ);
        }
        if (pa === "/api/v3/state" && q.method() === "GET")
          return J(200, { docs: {}, at: {}, me: { userId: "u-test", email: "noa.vermeer@example.test" } });
        if (pa.startsWith("/api/v3/state/"))
          return q.method() === "PUT"
            ? J(200, { ok: true, at: "t1" })
            : J(404, { error: { code: "not-found", message: "no document under this key" } });
        return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
      }
    );
  await p.goto(APP_BASE + "?view=o01-newneed&nopdl=1&chrome=0" + (o.sample ? "&nostore=1" : ""), { waitUntil: "load" });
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
  await p.fill("[data-s-title]", "Invented Site Supervisor");
  await p.fill("[data-s-jd]", TEXT);
  await p.waitForTimeout(300);
  await p.click("[data-s-next]");
  await p.waitForTimeout(1800); /* no click on a read button */
  return { p, errs, ai };
}
const see = p =>
  p.evaluate(() => {
    const r = document.querySelector('[data-s-row="keywords"]'),
      t = document.body.innerText;
    return {
      step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step,
      groups: r ? r.querySelectorAll("[data-s-kg]").length : -1,
      unread: /Moonshine has not read this job description yet/.test(t),
      again: /Read again/.test(t),
      must: /Crane licence/.test(t),
      readBtn: !!document.querySelector("[data-s-reread]")
    };
  });
try {
  {
    const { p, errs, ai } = await open(),
      s = await see(p);
    say(
      s.step === "criteria" && ai.length === 1 && /crane licence/i.test(ai[0]) && s.groups >= 1 && !s.unread && s.must,
      "A1 real data, a typed text, Next with no click on a read button: one read starts by itself, the keyword block and the criteria fill",
      { ...s, calls: ai.length }
    );
    await p.click('[data-s-step="jd"]').catch(() => {});
    await p.waitForTimeout(500);
    await p.click('[data-s-step="criteria"]').catch(() => {});
    await p.waitForTimeout(1200);
    const s2 = await see(p);
    say(
      s2.step === "criteria" && ai.length === 1 && s2.groups >= 1,
      "A2 back to the job step and forward again: no second read for the same text, the block stays",
      { ...s2, calls: ai.length }
    );
    say(errs.length === 0, "A1, A2 no page error", errs.slice(0, 2));
    await p.close();
  }
  {
    const { p, errs, ai } = await open({ fail: true }),
      s = await see(p);
    await p.waitForTimeout(1800);
    const later = ai.length;
    say(
      s.step === "criteria" && ai.length === 1 && later === 1 && s.again && !s.unread,
      "A3 real data, the read fails: one try only, the line offers Read again",
      { ...s, calls: ai.length, later }
    );
    say(errs.length === 0, "A3 no page error", errs.slice(0, 2));
    await p.close();
  }
  {
    const { p, errs, ai } = await open({ sample: true }),
      s = await see(p);
    say(
      s.step === "criteria" && ai.length === 0 && s.unread && s.readBtn,
      "A4 sample data: no read starts by itself, the line and its button stay",
      { ...s, calls: ai.length }
    );
    say(errs.length === 0, "A4 no page error", errs.slice(0, 2));
    await p.close();
  }
} catch (e) {
  say(false, "the file ran to its end", String(e).split("\n")[0].slice(0, 220));
}
/* Q1 (a): while a read runs the search card takes no hand edit (its controls are inert) and the line "Moonshine reads the job description…"
   shows; (b) "Read again" over a hand edit asks first in the app's popup, "Keep mine" keeps it, "Replace my changes" reads again; (c) an answer that arrives
   after the step was left and re-entered applies only when no hand edit exists. Q2: "Create the need" gives the need's first search the card's search, in the
   fields the search screen reads; the same after a reload. KW_OUT: a folder for the pictures (none: no picture). ---- */
const OUT = process.env.KW_OUT || "",
  SIZES = (process.env.KW_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const shot = async (p, name) => {
  if (OUT) await p.screenshot({ path: path.join(OUT, name + ".png") });
};
const once = xs => {
  const o = [],
    s = new Set();
  xs.forEach(x => {
    const l = x.toLowerCase();
    if (!s.has(l)) {
      s.add(l);
      o.push(x);
    }
  });
  return o;
};
const KW = FX.search.keywords,
  KWW = KW.map(g => once([...g.fr, ...g.nl, ...g.en]));
const READQ = {
  title: null,
  criteria: [{ name: "Crane licence", type: "hard", weight: 3, assess: "Stated in the need" }],
  search: FX.search,
  searchFields: {
    key: {
      inc: KWW[0],
      groups: [KWW[0]],
      labels: [KW[0].concept],
      more: KW.slice(1).map((g, i) => ({ label: g.concept, words: KWW[i + 1] }))
    }
  }
};
async function openQ([w, h], st) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(5000);
  const errs = [],
    ai = [];
  st.ai = ai;
  st.store = st.store || {};
  p.on("pageerror", x => errs.push(String(x.message).slice(0, 200)));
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
              town: "Ghent",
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
        ai.push(q.postData() || "");
        const d = st.delay || 0,
          f = st.fail;
        if (d) await new Promise(ok => setTimeout(ok, d));
        return f ? J(503, { error: { code: "unavailable", message: "not reached in this test" } }) : J(200, READQ);
      }
      if (pa === "/api/v3/state" && q.method() === "GET")
        return J(200, { docs: st.store, at: {}, me: { userId: "u-test", email: "invented.user@example.test" } });
      if (pa.startsWith("/api/v3/state/")) {
        const key = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          try {
            st.store[key] = JSON.parse(q.postData() || "{}").value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, at: "t" + Object.keys(st.store).length });
        }
        return key in st.store
          ? J(200, { value: st.store[key], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document under this key" } });
      }
      if (/^\/api\/app\/v3\/ai\//.test(pa)) {
        (st.other = st.other || []).push(pa);
      }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
    }
  );
  await p.goto(APP_BASE + "?view=o01-newneed&nopdl=1&chrome=0", { waitUntil: "load" });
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
  await p.fill("[data-s-title]", "Invented HR systems lead");
  await p.fill("[data-s-jd]", FX.jd);
  await p.waitForTimeout(300);
  await p.click("[data-s-next]");
  p.errs = errs;
  return p;
}
const blk = p =>
  p.evaluate(() => {
    const r = document.querySelector('[data-s-row="keywords"]'),
      card = document.querySelector("[data-s-scard]"),
      kn = document.querySelector("[data-s-scard] [data-knew]"),
      loc = document.querySelector('[data-s-row="location"]');
    return {
      step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step,
      req: r
        ? [...r.querySelectorAll("[data-s-kg]")].map(x => ({
            name:
              (x.querySelector("[data-krn]") || {}).textContent || (x.querySelector("[data-kname]") || {}).value || "",
            words: [...x.querySelectorAll("[data-kw]")].map(c => c.dataset.v)
          }))
        : null,
      loc: loc ? [...loc.querySelectorAll(".chip")].map(x => x.innerText.trim()) : null,
      busy: /Moonshine reads the job description|Writing your search/.test(card ? card.innerText : ""),
      inert: !!(kn ? kn.closest("[inert]") : card && card.matches("[inert]")),
      /* writer-wait W2: while the writer works the card shows its scene ("Writing your search"), the card itself inert */ text: card
        ? card.innerText.slice(0, 200)
        : null
    };
  });
const hasHand = B =>
  JSON.stringify(B).includes("handword") ||
  JSON.stringify(B).includes("Hand group") ||
  JSON.stringify(B).includes("Handtown");
const addLoc = async (p, v) => {
  await p.fill('[data-s-xadd="location"]', v, { timeout: 1500 }).catch(() => {});
  await p.press('[data-s-xadd="location"]', "Enter", { timeout: 1500 }).catch(() => {});
  await p.waitForTimeout(300);
};
const askOf = p =>
  p.evaluate(() => {
    const o = [...document.querySelectorAll(".o01ov")].find(x => /Read the text again\?/.test(x.innerText));
    if (!o) return null;
    let bd = "";
    try {
      bd =
        getComputedStyle(o, "::backdrop").backdropFilter ||
        getComputedStyle(o, "::backdrop").webkitBackdropFilter ||
        "";
    } catch (e) {
      bd = String(e);
    }
    return {
      text: o.innerText.replace(/\s+/g, " ").trim(),
      open: o.matches(":popover-open"),
      blur: /blur/.test(bd),
      btns: [...o.querySelectorAll("button")].map(x => x.innerText.trim()).filter(Boolean)
    };
  });
for (const sz of SIZES) {
  const W = sz[0];
  /* Q1 (a): the automatic read answered after 3 seconds; a hand edit is tried while it runs */
  try {
    const st = { delay: 3000 },
      p = await openQ(sz, st);
    await p.waitForTimeout(500);
    const d0 = await blk(p);
    await shot(p, `q1-card-during-read-${W}`);
    const t0 = Date.now();
    await p.click("[data-knew]", { timeout: 400 }).catch(() => {});
    await p.waitForTimeout(100);
    await p.keyboard.type("Hand group");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(100);
    await p.keyboard.type("handword");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(100);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(150);
    const mid = await blk(p);
    mid.ms = Date.now() - t0;
    await p.fill('[data-s-xadd="location"]', "Handtown", { timeout: 300 }).catch(() => {});
    await p.press('[data-s-xadd="location"]', "Enter", { timeout: 300 }).catch(() => {});
    await p.waitForTimeout(3600);
    const a = await blk(p);
    say(
      d0.busy && d0.inert && mid.busy && mid.inert,
      `Q1a at ${W}: while the read runs the writer's scene "Writing your search" shows (writer-wait W2; was the line "Moonshine reads the job description…") and the card is inert`,
      { d0, mid }
    );
    say(
      st.ai.length === 1 &&
        a.req &&
        a.req[0] &&
        a.req[0].name === KW[0].concept &&
        (hasHand(a) || !hasHand(mid)) &&
        !a.busy &&
        !a.inert,
      `Q1a at ${W}: an edit tried during the read is not lost: none could be made, and the answer fills the block (judge R1: handKept true or no edit possible)`,
      {
        mid: { req: mid.req, loc: mid.loc },
        after: { req: a.req && a.req.map(g => g.name), loc: a.loc, busy: a.busy },
        calls: st.ai.length
      }
    );
    say(p.errs.length === 0, `Q1a at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `Q1a at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 220));
  }
  /* Q1 (b): the read fails, a place is added by hand, "Read again" asks first; Keep mine, then Replace my changes */
  try {
    const st = { fail: true },
      p = await openQ(sz, st);
    await p.waitForTimeout(1800);
    await addLoc(p, "Handtown");
    st.fail = false;
    await p.click("[data-s-reread]", { timeout: 1500 }).catch(() => {});
    await p.waitForTimeout(600);
    const q = await askOf(p),
      c1 = st.ai.length;
    await shot(p, `q1-popup-${W}`);
    say(
      !!q &&
        q.open &&
        q.blur &&
        /Read the text again\? This replaces your changes\./.test(q.text) &&
        q.btns.includes("Replace my changes") &&
        q.btns.includes("Keep mine") &&
        c1 === 1,
      `Q1b at ${W}: "Read again" over a hand edit asks in the app's popup (dark blurred backdrop) "Read the text again? This replaces your changes." with "Replace my changes" and "Keep mine", and reads nothing yet`,
      { q, calls: c1 }
    );
    await p
      .getByRole("button", { name: "Keep mine" })
      .click({ timeout: 1500 })
      .catch(() => {});
    await p.waitForTimeout(800);
    const k = await blk(p),
      q2 = await askOf(p);
    say(
      !q2 && st.ai.length === 1 && (k.loc || []).includes("Handtown"),
      `Q1b at ${W}: "Keep mine" closes the popup, reads nothing and keeps the hand edit`,
      { pop: q2, calls: st.ai.length, loc: k.loc }
    );
    await p.click("[data-s-reread]", { timeout: 1500 }).catch(() => {});
    await p.waitForTimeout(600);
    await p
      .getByRole("button", { name: "Replace my changes" })
      .click({ timeout: 1500 })
      .catch(() => {});
    await p.waitForTimeout(1800);
    const r = await blk(p),
      q3 = await askOf(p);
    say(
      !q3 &&
        st.ai.length === 2 &&
        !(r.loc || []).includes("Handtown") &&
        r.req &&
        r.req[0] &&
        r.req[0].name === KW[0].concept,
      `Q1b at ${W}: "Replace my changes" reads again and the answer replaces the card`,
      { pop: q3, calls: st.ai.length, loc: r.loc, req: r.req && r.req.map(g => g.name) }
    );
    say(p.errs.length === 0, `Q1b at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `Q1b at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 220));
  }
  /* Q1 (c): a hand edit exists, a read is started from the job step, the step is left and re-entered before the answer: the answer keeps the hand edit */
  try {
    const st = { fail: true },
      p = await openQ(sz, st);
    await p.waitForTimeout(1800);
    await addLoc(p, "Handtown");
    st.fail = false;
    st.delay = 3000;
    await p.click('[data-s-step="jd"]').catch(() => {});
    await p.waitForTimeout(500);
    await p.click("[data-s-read]", { timeout: 1500 }).catch(() => {});
    await p.waitForTimeout(300);
    await p.click('[data-s-step="criteria"]').catch(() => {});
    await p.waitForTimeout(600);
    const mid = await blk(p);
    await p.waitForTimeout(3600);
    const a = await blk(p);
    say(
      st.ai.length === 2 && mid.step === "criteria" && (a.loc || []).includes("Handtown") && !a.busy,
      `Q1c at ${W}: an answer that arrives after the step was left and re-entered keeps the hand edit`,
      {
        mid: { busy: mid.busy, inert: mid.inert, loc: mid.loc },
        after: { loc: a.loc, busy: a.busy },
        calls: st.ai.length
      }
    );
    say(p.errs.length === 0, `Q1c at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `Q1c at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 220));
  }
  /* Q2: hand edits (a place, a word added, a word removed), then Create; the need's Searches tab and the first search, then the same after a reload */
  try {
    const st = {},
      p = await openQ(sz, st);
    await p.waitForTimeout(1800);
    await addLoc(p, "Ghent");
    await p.click('[data-s-kg="0"] [data-kadd]').catch(() => {});
    await p.waitForTimeout(200);
    await p.keyboard.type("handword");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(200);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    const gone = KWW[0][1];
    await p.hover(`[data-s-kg="0"] [data-kw][data-v="${gone}"]`).catch(() => {});
    await p.waitForTimeout(200);
    await p.click(`[data-s-kg="0"] [data-kwx][data-v="${gone}"]`).catch(() => {});
    await p.waitForTimeout(300);
    const e0 = await blk(p);
    say(
      (e0.loc || []).includes("Ghent") &&
        e0.req &&
        e0.req[0].words.includes("handword") &&
        !e0.req[0].words.includes(gone),
      `Q2 at ${W}: set-up: Ghent added, "handword" added and "${gone}" removed by hand`,
      e0
    );
    for (let i = 0; i < 3; i++) {
      await p.click("[data-s-next]");
      await p.waitForTimeout(900);
    }
    const done = await p.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step);
    await p.click('[data-go="o01-need"]').catch(() => {});
    await p.waitForTimeout(2000);
    await p.click('[data-s-tab="searches"]').catch(() => {});
    await p.waitForTimeout(1500);
    const tab = await p.evaluate(() => {
      const ch = document.querySelector("[data-s-sxchips]"),
        t = document.querySelector("#view").innerText,
        m = t.match(/(\d+) search criteria/);
      return {
        chips: ch ? ch.innerText.replace(/\s+/g, " ").slice(0, 300) : null,
        n: m ? +m[1] : null,
        lines: document.querySelectorAll("[data-s-sline]").length
      };
    });
    await p.click('[data-s-tab="people"]').catch(() => {});
    await p.waitForTimeout(1500);
    const head = await p.evaluate(() => {
      const m = document.querySelector("#view").innerText.match(/(\d+) search criteria/);
      return m ? +m[1] : null;
    });
    say(
      done === "done" && tab.lines === 1 && !!tab.chips && /handword/.test(tab.chips) && head > 0,
      `Q2 at ${W}: after Create the need's Searches tab shows the search's criteria and the need counts them (not "0 search criteria")`,
      { done, tab, head }
    );
    const at = Object.values((st.store["x.searches"] && st.store["x.searches"].d) || []).length - 1;
    const item = () => {
        const d = (st.store["x.searches"] && st.store["x.searches"].d) || [];
        return d[d.length - 1] || {};
      },
      offL = () => (item().kgo || []).map(o => o.label);
    const sOpen = async () => {
      await p.goto(APP_BASE + `?view=o01-searches&state=one&s=${at}&nopdl=1&chrome=0`, { waitUntil: "load" });
      await p.waitForTimeout(2500);
      return p.evaluate(g => {
        const t = document.querySelector("#view").innerText;
        return {
          name: /Invented HR systems lead/.test(t),
          ghent: /Ghent/.test(t),
          belgium: /Belgium/.test(t),
          french: /French/.test(t),
          dutch: /Dutch/.test(t),
          hand: /handword/.test(t),
          gone: t.split(/\s*\n\s*/).includes(g),
          sap: /SAP HR/.test(t),
          offered: /Project management/.test(t),
          zero: /\b0 search criteria/.test(t),
          text: t.slice(0, 600)
        };
      }, gone);
    };
    if (process.env.Q2_DUMP) {
      const it = item();
      console.log(
        `Q2 stored first search at ${W}: ` +
          JSON.stringify({
            keys: Object.keys(it),
            way: it.way,
            need: it.need,
            fields: it.fields,
            kg: it.kg,
            kgl: it.kgl,
            kgf: it.kgf,
            kgo: (it.kgo || []).map(o => ({ label: o.label, words: o.words.length })),
            search: it.search
              ? { location: it.search.location, languages: it.search.languages, groups: it.search.keywords.length }
              : null
          })
      );
    }
    const o1 = await sOpen();
    o1.offL = offL();
    o1.keyMore = ((item().fields || {}).key || {}).more ? item().fields.key.more.length : 0;
    await shot(p, `q2-first-search-${W}`);
    /* the offered groups: the confirm view of a search not yet confirmed draws no "Narrow with" (screen-searches.js confirmView, any search), so they are
       read where the search screen reads them: kgo of the stored search (fields.key.more), as the store holds it */
    const okS = o =>
      o.name &&
      o.ghent &&
      o.belgium &&
      o.french &&
      o.dutch &&
      o.hand &&
      !o.gone &&
      o.sap &&
      KW.slice(1).every(g => o.offL.includes(g.concept));
    say(
      okS(o1),
      `Q2 at ${W}: the first search opened shows Belgium and Ghent, French and Dutch, the required group with "handword" and without "${gone}"; the search holds the ${KW.length - 1} optional groups as offered (kgo)`,
      o1
    );
    await p.reload({ waitUntil: "load" });
    await p.waitForTimeout(2500);
    const o2 = await p.evaluate(g => {
      const t = document.querySelector("#view").innerText;
      return {
        name: /Invented HR systems lead/.test(t),
        ghent: /Ghent/.test(t),
        belgium: /Belgium/.test(t),
        french: /French/.test(t),
        dutch: /Dutch/.test(t),
        hand: /handword/.test(t),
        gone: t.split(/\s*\n\s*/).includes(g),
        sap: /SAP HR/.test(t),
        offered: /Project management/.test(t),
        text: t.slice(0, 300)
      };
    }, gone);
    o2.offL = offL();
    say(okS(o2), `Q2 at ${W}: the same after a reload (the store answered in the page)`, o2);
    say(p.errs.length === 0 && !(st.other || []).length, `Q2 at ${W}: no page error and no other AI route asked`, {
      errs: p.errs,
      other: st.other
    });
    await p.close();
  } catch (e) {
    say(false, `Q2 at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 220));
  }
}
await b.close();
clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
