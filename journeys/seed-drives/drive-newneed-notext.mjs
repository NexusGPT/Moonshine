// Rules proven here, real mode, at 1440x900 and 1280x800, every route answered in the page
// with two invented requests (one with a text, one without): N1 the list marks the request with no text ("No text in CRM"); N2 picking it shows at once,
// in view, under the tabs and above the list, one box with two sentences and "Paste the text" and "Upload a file"; "Paste the text" folds the list to the
// picked line with "Change" and puts the focus in the paste area; N3 the side box "Found in the text" offers no sample chip in real mode, reads "Nothing to
// read yet" with no text, and its read button is off with a tip; N4 "Next: criteria" works and the Criteria step prefills its sentence box with the title,
// the place and the client's sector, selected, under the line about CRM; "Write the search" sends it; N5 a request WITH a text behaves as before.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const APP_BASE = process.env.APP_BASE || "http://localhost:5283/app/ui/index.html";
const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/newneed-keywords.json", import.meta.url), "utf8"));
const SH = JSON.parse(fs.readFileSync(new URL("./fixtures/copy-shapes.json", import.meta.url), "utf8"));
const shape = (name, o) => {
  const miss = SH[name].filter(k => !(k in o));
  if (miss.length) throw new Error(`${name}: no value for ${miss.join(", ")}`);
  return Object.fromEntries(SH[name].map(k => [k, o[k]]));
};
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const OUT = process.env.NT_OUT || "",
  SIZES = (process.env.NT_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600)));
};
const shot = async (p, name) => {
  if (OUT) await p.screenshot({ path: path.join(OUT, name + ".png") });
};
const TEXT = "Invented Site Engineer for invented rail works in Antwerp. At least 4 years on site. Dutch and French.";
const CL = (id, name, sector) => ({
  id: "company:" + id,
  crmNumber: id,
  name,
  state: { code: 1, label: "Client" },
  town: null,
  sector,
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
});
const LINE = (id, title, cid, cname, place, hasText) =>
  shape("requestLine", {
    id: "opportunity:" + id,
    reference: "REF-INV-" + id,
    title,
    client: { id: "company:" + cid, crmNumber: cid, name: cname },
    state: { code: 0, label: "Lead" },
    open: true,
    received: "2026-11-30T10:00:00Z",
    place,
    team: null,
    contact: null,
    manager: null,
    start: null,
    end: null,
    answerDue: null,
    closed: null,
    proposals: 0,
    byOutcome: { idea: 0, sent: 0, meeting: 0, go: 0, "declined-client": 0, "declined-person": 0, unknown: 0 },
    hasText
  });
const NOTXT = LINE("91001", "Invented role", "81001", "Invented Energy Works", "Ghent", false),
  WITHTXT = LINE("91002", "Invented Site Engineer", "81002", "Invented Rail Works", "Antwerp", true);
const READ = {
  title: null,
  criteria: [{ name: "Invented site licence", type: "hard", weight: 3, assess: "Stated in the need" }],
  search: FX.search
};
async function open([w, h], st) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(5000);
  const errs = [];
  st.ai = [];
  st.store = st.store || {};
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
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/copy/clients")
        return J(200, {
          mode: "real",
          available: true,
          total: 2,
          offset: 0,
          limit: 50,
          clients: [CL("81001", "Invented Energy Works", "energy"), CL("81002", "Invented Rail Works", null)]
        });
      if (pa === "/api/v3/copy/requests")
        return J(
          200,
          shape("requestsPage", {
            mode: "real",
            available: true,
            total: 2,
            offset: 0,
            limit: 20,
            tookMs: 1,
            requests: [NOTXT, WITHTXT]
          })
        );
      if (pa === "/api/v3/copy/request") {
        const id = u.searchParams.get("id"),
          l = [NOTXT, WITHTXT].find(x => x.id === id);
        return l
          ? J(
              200,
              shape("requestAnswer", {
                mode: "real",
                available: true,
                request: shape("requestDetail", {
                  ...l,
                  text: l.hasText ? TEXT : null,
                  expertise: null,
                  activities: [],
                  tools: [],
                  textFrom: l.hasText ? "description" : null,
                  startDate: null,
                  endDate: null,
                  closingDate: null
                })
              })
            )
          : J(404, { available: false, reason: "no such request" });
      }
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: false, reason: "not in this test" });
      if (pa === "/api/v3/ai/read-need") {
        st.ai.push(q.postData() || "");
        return J(200, READ);
      }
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
          return J(200, { ok: true, at: "t" + Object.keys(st.store).length });
        }
        return key in st.store
          ? J(200, { value: st.store[key], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document under this key" } });
      }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
    }
  );
  await p.goto(APP_BASE + "?view=o01-newneed&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1500);
  p.errs = errs;
  return p;
}
/* the requests of a list: title, mark, the mark at the right of its line */
const rows = (p, sel) =>
  p.evaluate(
    sel =>
      [...document.querySelectorAll(sel + " [data-s-req]")].map(r => {
        const m = r.querySelector(".o01nn-notx"),
          t = r.querySelector(".t"),
          q = r.getBoundingClientRect();
        return {
          t: (r.querySelector("b") || {}).textContent,
          mark: m ? m.textContent.trim() : null,
          right: m
            ? Math.round(q.right - m.getBoundingClientRect().right) <= 16 &&
              m.getBoundingClientRect().left >= t.getBoundingClientRect().right - 1
            : null,
          muted: m ? getComputedStyle(m).fontSize : null
        };
      }),
    sel
  );
const jdState = p =>
  p.evaluate(() => {
    const box = document.querySelector("[data-s-notext]"),
      tabs = document.querySelector(".o01nn-tabs"),
      list = document.querySelector("#view .o01nn-body .o01nn-rl"),
      fp = document.querySelector("[data-s-found]"),
      rb = document.querySelector("[data-s-found] [data-s-read]"),
      ta = document.querySelector("[data-s-jd]");
    const R = e => (e ? e.getBoundingClientRect() : null),
      bx = R(box),
      tb = R(tabs),
      ls = R(list),
      ae = document.activeElement;
    return {
      step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step,
      box: box ? box.innerText.replace(/\s+/g, " ").trim() : null,
      btns: box ? [...box.querySelectorAll("button")].map(x => x.innerText.trim()) : [],
      under: bx && tb && ls ? bx.top >= tb.bottom - 1 && bx.bottom <= ls.top + 1 : null,
      inView: bx ? bx.top >= 0 && bx.bottom <= innerHeight : null,
      anim: box ? getComputedStyle(box).animationName : null,
      oldNote: /This request has no description in the CRM copy/.test(document.querySelector("#view").innerText),
      reqs: list ? list.querySelectorAll("[data-s-req]").length : 0,
      change: !!document.querySelector("[data-s-rchg]"),
      focus: !!(ae && ae.matches && ae.matches("[data-s-jd]")),
      taInView: ta ? R(ta).top >= 0 && R(ta).top < innerHeight - 40 : null,
      found: fp ? fp.innerText.replace(/\s+/g, " ").trim().slice(0, 300) : null,
      chips: fp ? fp.querySelectorAll("[data-s-fadd]").length : -1,
      readOff: rb ? rb.disabled : null,
      readTip: rb ? rb.getAttribute("data-tip") || "" : null,
      next: !(document.querySelector("[data-s-next]") || {}).disabled,
      jd: ta ? ta.value : null
    };
  });
const crit = p =>
  p.evaluate(() => {
    const sq = document.querySelector("[data-s-sq]"),
      card = document.querySelector("[data-s-scard]"),
      ae = document.activeElement;
    return {
      step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step,
      card: card ? card.dataset.sScard : null,
      sq: sq ? sq.value : null,
      sel: sq ? [sq.selectionStart, sq.selectionEnd] : null,
      focus: !!(sq && ae === sq),
      line: card ? card.innerText.replace(/\s+/g, " ").trim().slice(0, 300) : null
    };
  });
const toJd = async p => {
  await p.click(".o01nn-cl[data-s-client] >> nth=0");
  await p.waitForTimeout(300);
  await p.click("[data-s-next]");
  await p.waitForTimeout(600);
  if (await p.locator('[data-s-tab="crm"]').count()) {
    await p.click('[data-s-tab="crm"]');
    await p.waitForTimeout(300);
  }
};
const pick = async (p, title) => {
  await p.click(`#view .o01nn-body .o01nn-rl [data-s-req]:has-text("${title}")`);
  await p.waitForTimeout(900);
};
const LINE1 = "The CRM holds no job description for this request.",
  LINE2 = "Paste it or upload the file. You can also go on: Moonshine then starts the search from the request's title.";
const CRITLINE =
  "The CRM holds no job description for this request. Start the search from its title, or describe the person.";
for (const sz of SIZES) {
  const W = sz[0];
  try {
    const st = {},
      p = await open(sz, st);
    const r1 = await rows(p, "aside");
    await toJd(p);
    const r2 = await rows(p, "#view .o01nn-body");
    const m = rs => {
      const a = rs.find(x => x.t === NOTXT.title),
        c = rs.find(x => x.t === WITHTXT.title);
      return !!a && !!c && a.mark === "No text in the CRM" && a.right === true && c.mark === null;
    };
    say(
      m(r2),
      `N1 at ${W}: the Job description step's list marks the request with no text "No text in CRM" at the right of its line; the request with a text has no mark`,
      r2
    );
    say(m(r1), `N1 at ${W}: the Client step's list marks it the same way`, r1);
    await shot(p, `n1-list-mark-${W}`);
    await pick(p, NOTXT.title);
    const a = await jdState(p);
    await shot(p, `n2-box-after-pick-${W}`);
    say(
      a.box &&
        a.box.includes(LINE1) &&
        a.box.includes(LINE2) &&
        a.btns.includes("Paste the text") &&
        a.btns.includes("Upload a file"),
      `N2 at ${W}: picking it shows one box with the two sentences and the buttons "Paste the text" and "Upload a file"`,
      { box: a.box, btns: a.btns }
    );
    say(
      a.under === true && a.inView === true && a.anim === "o01nn-rise" && !a.oldNote,
      `N2 at ${W}: the box is in view, under the tabs and above the list, with the step's enter motion; the old note under the list is gone`,
      { under: a.under, inView: a.inView, anim: a.anim, oldNote: a.oldNote }
    );
    say(
      a.chips === 0 &&
        /Nothing to read yet/.test(a.found || "") &&
        a.readOff === true &&
        /paste|upload/i.test(a.readTip || ""),
      `N3 at ${W}: the side box offers no sample chip, reads "Nothing to read yet", its read button is off with a tip that says why`,
      { found: a.found, chips: a.chips, readOff: a.readOff, tip: a.readTip }
    );
    await shot(p, `n3-side-box-${W}`);
    await p.click('[data-s-notext] button:has-text("Paste the text")').catch(() => {});
    await p.waitForTimeout(600);
    const c = await jdState(p);
    await shot(p, `n2-paste-open-${W}`);
    say(
      c.reqs === 1 && c.change && c.focus && c.taInView,
      `N2 at ${W}: "Paste the text" folds the list to the picked line with "Change" and puts the focus in the paste area, in view`,
      { reqs: c.reqs, change: c.change, focus: c.focus, taInView: c.taInView }
    );
    await p.keyboard.type("Invented words with nothing to find.");
    await p.waitForTimeout(400);
    const t = await jdState(p);
    say(t.chips === 0, `N3 at ${W}: real mode with a text typed: still no sample chip in the side box`, {
      chips: t.chips,
      found: t.found
    });
    await p.fill("[data-s-jd]", "");
    await p.waitForTimeout(400);
    await p.click("[data-s-rchg]").catch(() => {});
    await p.waitForTimeout(500);
    const ch = await jdState(p);
    say(c.change && ch.reqs === 2, `N2 at ${W}: "Change" (shown on the folded list) opens the whole list again`, {
      changeShown: c.change,
      reqs: ch.reqs
    });
    say(ch.next === true, `N4 at ${W}: "Next: criteria" is on with no text`, { next: ch.next });
    await p.click("[data-s-next]");
    await p.waitForTimeout(1200);
    const k = await crit(p);
    await shot(p, `n4-criteria-prefilled-${W}`);
    say(
      k.step === "criteria" &&
        k.sq === "Invented role, Ghent, energy" &&
        k.focus &&
        k.sel &&
        k.sel[0] === 0 &&
        k.sel[1] === k.sq.length,
      `N4 at ${W}: the Criteria step prefills the sentence box "Invented role, Ghent, energy", focused and selected`,
      k
    );
    say(
      !!k.line && k.line.includes(CRITLINE) && st.ai.length === 0,
      `N4 at ${W}: the line above the box reads the sentence about CRM; no read was sent yet`,
      { line: k.line, calls: st.ai.length }
    );
    await p.click("[data-s-sgo]").catch(() => {});
    await p.waitForTimeout(1500);
    const g = await crit(p);
    say(
      st.ai.length === 1 && /"text":"Invented role, Ghent, energy"/.test(st.ai[0]) && g.card === "manual",
      `N4 at ${W}: one click on "Write the search" sends that sentence and the search card shows, as today`,
      { calls: st.ai, card: g.card }
    );
    say(p.errs.length === 0, `N1 to N4 at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `N1 to N4 at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 220));
  }
  /* N5: the request WITH a text */
  try {
    const st = {},
      p = await open(sz, st);
    await toJd(p);
    await pick(p, WITHTXT.title);
    await p.waitForTimeout(800);
    const a = await jdState(p);
    say(
      !a.box &&
        a.jd === TEXT &&
        st.ai.length === 1 &&
        /Antwerp/.test(st.ai[0]) &&
        !/Nothing to read yet/.test(a.found || "") &&
        a.readOff === false,
      `N5 at ${W}: a request with a text: no box, its text in the paste area, one read of that text, the side box reads it`,
      {
        box: a.box,
        jd: a.jd && a.jd.slice(0, 40),
        calls: st.ai.length,
        found: a.found && a.found.slice(0, 80),
        readOff: a.readOff
      }
    );
    await p.click("[data-s-next]");
    await p.waitForTimeout(1200);
    const k = await crit(p);
    say(
      k.step === "criteria" && k.card === "manual" && !(k.line || "").includes("The CRM holds no job description"),
      `N5 at ${W}: its Criteria step shows the search written from the text, no line about a missing text`,
      { card: k.card, line: k.line && k.line.slice(0, 120) }
    );
    say(p.errs.length === 0, `N5 at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `N5 at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 220));
  }
}
await b.close();
clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
