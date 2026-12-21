// The card shows what the copy of CRM holds for the need's request (GET /api/v3/copy/request), says "Not in CRM" when the copy holds nothing,
// and every line a person owns is edited in place (kept in Moonshine only).
// Two fronts: REAL (APP_REAL, default http://localhost:5188, real mode over invented data) and SAMPLE (APP_BASE, default http://localhost:5198).
// Real mode: the store is answered by this test from memory; copy/request answers from the server for the invented requests it holds (opportunity:995),
// and from this test for the invented requests 9001 (a contact, every value) and 9002 (nothing but a reference): the invented database holds no request
// with a contact and none without a place. The bodies carry exactly the keys of journeys/v3/fixtures/copy-shapes.json (requestAnswer, requestDetail),
// plus, on 9001, an email, a phone, a date of birth, a civility and a picture the card must never show. Invented data only; every address carries nopdl=1;
// a request to a host that is not localhost is aborted; any request to /api/v3/crm/<route> or any write to a CRM route is counted and must stay 0.
// OUT=<folder> writes the pictures.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  SH = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/copy-shapes.json"), "utf8"));
const SAMPLE = process.env.APP_BASE || "http://localhost:5198/app/ui/index.html",
  REALB = process.env.APP_REAL || "http://localhost:5188/app/ui/index.html";
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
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
      String(n).padStart(2) +
      " " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600))
  );
};
const shape = (keys, o) => Object.fromEntries(keys.map(k => [k, o[k] === undefined ? null : o[k]]));
const BO0 = { idea: 0, sent: 0, meeting: 0, go: 0, "declined-client": 0, "declined-person": 0, unknown: 0 };
const FAKE = {
  "opportunity:9001": {
    ...shape(SH.requestDetail, {
      id: "opportunity:9001",
      reference: "REQ-9001",
      title: "Invented signalling lead",
      client: { id: "company:91", crmNumber: "91", name: "Invented Rail Company" },
      state: { code: 5, label: "Open" },
      open: true,
      team: "Rail projects",
      contact: {
        id: "contact:7",
        name: "Invented Person Alpha",
        role: "Project director",
        department: "Rail works",
        email: "alpha@example.test",
        phone: "+44 7700 900001",
        civility: "Mx",
        dateOfBirth: "1970-01-01",
        thumbnail: "https://example.test/a.png"
      },
      manager: null,
      place: "Invented Town",
      start: "2027-02-01",
      end: "2027-08-31",
      received: "2026-12-01",
      answerDue: "2026-12-28",
      closed: null,
      proposals: 0,
      byOutcome: BO0,
      text: "Invented text of request 9001.",
      expertise: "Rail signalling",
      activities: [],
      tools: [],
      textFrom: "description",
      startDate: "2027-02-01",
      endDate: "2027-08-31",
      closingDate: null
    }),
    dateOfBirth: "1970-01-01",
    civility: "Mx",
    thumbnail: "https://example.test/b.png"
  },
  "opportunity:9002": shape(SH.requestDetail, {
    id: "opportunity:9002",
    reference: "REQ-9002",
    title: "Invented empty request",
    client: { id: "company:92", crmNumber: "92", name: "Invented Empty Company" },
    state: { code: 5, label: "Open" },
    open: true,
    team: "No team stated",
    contact: null,
    manager: null,
    place: null,
    start: null,
    end: null,
    received: "2026-12-02",
    answerDue: null,
    closed: null,
    proposals: 0,
    byOutcome: BO0,
    text: null,
    expertise: null,
    activities: [],
    tools: [],
    textFrom: null,
    startDate: null,
    endDate: null,
    closingDate: null
  })
};
const BASEN = {
  clientTeam: "",
  closes: "",
  col: "",
  contacted: 0,
  domain: "",
  found: 0,
  g: 0,
  interview: 0,
  kept: 0,
  last_run: "",
  mine: true,
  new: 0,
  own: [],
  replied: 0,
  state: "running",
  submitted: 0,
  team: "",
  tone: "soft",
  week: 0,
  started: true
};
async function world(base, o = {}) {
  const p = await b.newPage({ viewport: { width: o.w || 1440, height: o.h || 900 } });
  p.setDefaultTimeout(5000);
  const W = {
    p,
    base,
    sample: !!o.sample,
    errs: [],
    one: [],
    live: [],
    writes: [],
    outside: [],
    db: o.db || {}
  }; /* sample: the page's own invented copy (nostore=1), the sample front */
  p.on("pageerror", e => W.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      W.outside.push(r.request().url());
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
      if (/crm/i.test(pa) && q.method() !== "GET" && pa !== "/api/v3/crm/people") W.writes.push(q.method() + " " + pa);
      if (pa.startsWith("/api/v3/crm/")) {
        if (!/\/crm\/(team|history|people|views)$/.test(pa)) W.live.push(pa);
        return J(200, {
          mode: "real",
          available: true,
          total: 0,
          needs: [],
          people: [],
          clients: [],
          history: [],
          views: []
        });
      } /* views: the saved views of the People page, a read */
      if (pa === "/api/v3/copy/request") {
        const id = U.searchParams.get("id");
        W.one.push(id);
        if (FAKE[id]) return J(200, shape(SH.requestAnswer, { mode: "real", available: true, request: FAKE[id] }));
        return r.continue();
      }
      if (pa === "/api/v3/boot")
        return J(404, {
          error: { code: "not-found", message: "the store of this test answers on the state route" }
        }); /* the start read falls back to the state route, answered here */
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
          : J(404, { error: { code: "not-found", message: "no document" } });
      }
      if (/people-search|\/pdl/.test(pa))
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      return r.continue();
    }
  );
  await p.goto(base + "?view=o01-home&nopdl=1&chrome=0" + (W.sample ? "&nostore=1" : ""), { waitUntil: "load" });
  await p.waitForTimeout(1200);
  if (o.needs)
    await p.evaluate(
      async ns => {
        const X = window.moonshine.O01X;
        ns.forEach(x => X.needs.push({ ...x, i: X.needs.length }));
        X.save("needs");
        await window.moonshine.AppStore.flush();
      },
      o.needs.map(x => ({ ...BASEN, ...x }))
    );
  return W;
}
const openNeed = async (W, need) => {
  await W.p.evaluate(nm => {
    const X = window.moonshine.O01X,
      i = X.needs.findIndex(x => x.need === nm);
    X.open = X.needs[i];
    X.ui.open = i;
    X.save("ui");
    try {
      localStorage.setItem("app.openNeed", String(X.open.id != null ? X.open.id : `${X.open.client}|${X.open.need}`));
    } catch (e) {
      /* none */
    }
    window.moonshine.APP.go("o01-need");
  }, need);
  await W.p.waitForTimeout(1300);
  await brief(W.p);
};
/* the card sits on the Brief tab; the page opens the tab it kept last (sessionStorage), so the test picks Brief */
const brief = async p => {
  const t = p.locator('#view [role="tab"][data-s-tab="brief"]');
  if (await t.count()) {
    await t.first().click();
    await p.waitForTimeout(400);
  }
};
const reload = async W => {
  await W.p.evaluate(() => window.moonshine.AppStore.flush());
  await W.p.goto(W.base + "?view=o01-need&nopdl=1&chrome=0" + (W.sample ? "&nostore=1" : ""), { waitUntil: "load" });
  await W.p.waitForTimeout(1600);
  await brief(W.p);
};
/* the card as a person reads it: per line its label, its value, the small line under it, its mark and the tip of the mark */
const card = p =>
  p.evaluate(() => {
    const c = document.querySelector('[data-tp="brief"] [data-s-client]') || document.querySelector("[data-s-client]");
    if (!c) return null;
    const rows = [...c.querySelectorAll(".o01nt-pr")].map(r => {
      const v = r.querySelector(".v"),
        sub = r.querySelector(".o01nc-sub"),
        m = r.querySelector(".o01nc-edm");
      return {
        k: ((r.querySelector(".k") || {}).innerText || "").trim(),
        v: v ? ((v.querySelector(".o01nc-t") || v).innerText || "").trim() : "",
        sub: sub ? sub.innerText.trim() : "",
        mark: m ? m.innerText.trim() : "",
        tip: m ? m.getAttribute("data-tip") || "" : "",
        field: !!r.querySelector("input"),
        top: r.getBoundingClientRect().top,
        h: r.getBoundingClientRect().height
      };
    });
    return {
      rows,
      by: Object.fromEntries(rows.map(r => [r.k, r])),
      text: c.innerText,
      imgs: c.querySelectorAll(".o01nt-props img").length,
      h: c.getBoundingClientRect().height
    };
  });
const V = (c, k) => (c && c.by[k] ? c.by[k].v : "(no line)");
const valueEl = k => `[data-tp="brief"] [data-s-client] .o01nt-pr:has(> .k:text-is("${k}")) .v`;
const openField = async (p, k) => {
  await p.click(valueEl(k), { timeout: 2500 });
  await p.waitForTimeout(250);
  return p.evaluate(kk => {
    const r = [...document.querySelectorAll('[data-tp="brief"] [data-s-client] .o01nt-pr')].find(
        x => ((x.querySelector(".k") || {}).innerText || "").trim() === kk
      ),
      i = r && r.querySelector("input");
    return i ? { type: i.type, value: i.value, focus: document.activeElement === i } : null;
  }, k);
};
async function blk(name, f) {
  try {
    await f();
  } catch (e) {
    say(false, name + ": a block stopped", String(e).split("\n")[0].slice(0, 200));
  }
}
const shot = async (p, f) => {
  if (OUT) await p.screenshot({ path: path.join(OUT, f) });
};
const shotCard = async (p, f) => {
  if (!OUT) return;
  const el = await p.$('[data-tp="brief"] [data-s-client]');
  if (el) await el.screenshot({ path: path.join(OUT, f) });
};
const NEEDS = [
  {
    need: "Invented signalling lead",
    client: "Invented Rail Company",
    clientTeam: "Rail projects",
    boId: "opportunity:9001",
    closes: "20 December"
  },
  { need: "Invented empty request", client: "Invented Empty Company", boId: "opportunity:9002" },
  { need: "Invented server request", client: "Invented Company bmi", boId: "opportunity:995" },
  {
    need: "Invented older need",
    client: "Invented Rail Company",
    boId: "opportunity:9001",
    contact: "Invented typed contact",
    place: "Invented Town"
  },
  { need: "Invented Moonshine need", client: "Invented Moonshine Company" }
];
const CRMLINES = ["Contact", "Place", "Reference", "Start", "End", "Answer due", "Expertise", "Team"];
const ORDER = [
  "Contact",
  "Place",
  "Reference",
  "Start",
  "End",
  "Answer due",
  "Closes",
  "Expertise",
  "Team"
]; /* r12: Closes, the need's own date, after Answer due */

/* (1) and (7): a need made from a request with a contact, a place and dates */
/* Sample mode (SAMPLE), nostore=1, nopdl=1, at 1440x900 and 1280x800.
   CARD_ONLY=nf runs only this block. NF_OLD=<folder> serves the 80905e8 copy of screen-need.js (the red run). NF_SHOTS=<folder> keeps the pictures. */
await blk("NF-B6", async () => {
  const OLDF = process.env.NF_OLD || "",
    SHF = process.env.NF_SHOTS || "";
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.setDefaultTimeout(5000);
    const errs = [];
    p.on("pageerror", e => errs.push(String(e.message).slice(0, 200)));
    await p.route(
      u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
      r => r.abort()
    );
    await p.route(
      u => new URL(u).pathname.startsWith("/api/"),
      r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" })
    );
    if (OLDF)
      await p.route("**/app/ui/screen-need.js*", r =>
        r.fulfill({ status: 200, contentType: "text/javascript", path: path.join(OLDF, "screen-need.js") })
      );
    await p.goto(SAMPLE + "?view=o01-need&tab=brief&nopdl=1&nostore=1&chrome=0", { waitUntil: "load" });
    await p.waitForTimeout(1200);
    const m = await p.evaluate(() => {
      const c = document.querySelector('[data-tp="brief"] [data-s-client]'),
        v = c && c.querySelector('[data-s-cl="place"] .o01nc-t');
      if (!v) return null;
      const cs = getComputedStyle(v),
        r = v.getBoundingClientRect();
      return {
        text: v.textContent,
        tip: v.getAttribute("data-tip") || v.getAttribute("title"),
        h: Math.round(r.height),
        lh: parseFloat(cs.lineHeight),
        ws: cs.whiteSpace,
        to: cs.textOverflow,
        cut: v.scrollWidth > v.clientWidth,
        rows: [...c.querySelectorAll(".o01nt-pr > .k")].map(k => k.innerText.trim()),
        fold: [...c.querySelectorAll(".o01nc-fold")].map(f => f.innerText.replace(/\s+/g, " ").trim()).join(" | ")
      };
    });
    console.log(`NF-B6 measures at ${w} ` + JSON.stringify(m));
    if (SHF) {
      const el = await p.$('[data-tp="brief"] [data-s-client]');
      if (el) await el.screenshot({ path: path.join(SHF, `b6-card-${OLDF ? "red" : "green"}-${w}.png`) });
    }
    /* no value of the card is cut: a long Place wraps under itself (lane-need.css, "no value of the need's card is cut"); the fields the copy holds no
       value for are named on the folded line "Not in the CRM: ..." */
    say(
      !!m &&
        !!m.text &&
        m.tip === m.text &&
        !m.cut &&
        m.rows.includes("Place") &&
        ["Reference", "Start", "End", "Answer due", "Expertise"].every(
          k => m.rows.includes(k) || new RegExp("Not in the CRM:[^|]*\\b" + k + "\\b").test(m.fold)
        ) &&
        errs.length === 0,
      `NF-B6 at ${w}: the card's Place value shows whole (a long one wraps), its full text in its tooltip (title); Reference, Start, End, Answer due and Expertise each have a line or are named on the line "Not in the CRM"`,
      { m, errs }
    );
    await p.close();
  }
});
if (process.env.CARD_ONLY === "nf") {
  console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
  clearTimeout(kill);
  await b.close();
  process.exit(bad ? 1 : 0);
}
await blk("step 1", async () => {
  const W = await world(REALB, { needs: NEEDS }),
    p = W.p;
  await openNeed(W, "Invented signalling lead");
  const c = await card(p);
  const order = c ? c.rows.map(r => r.k) : [];
  say(
    !!c &&
      V(c, "Contact") === "Invented Person Alpha" &&
      /Project director/.test(c.by.Contact.sub) &&
      /Rail works/.test(c.by.Contact.sub) &&
      V(c, "Place") === "Invented Town" &&
      V(c, "Reference") === "REQ-9001" &&
      V(c, "Start") === "1 February 2027" &&
      V(c, "End") === "31 August 2027" &&
      V(c, "Answer due") === "28 December 2026" &&
      V(c, "Expertise") === "Rail signalling" &&
      V(c, "Team") === "Rail projects",
    "(1) real mode, a need made from a request with a contact: the card shows the contact's name, role and department under it, the place, the reference, start, end, answer due and expertise as the copy answers them",
    c && c.rows.map(r => [r.k, r.v, r.sub])
  );
  say(
    ORDER.every((k, i) => order.indexOf(k) === i) &&
      order.slice(9, -1).every(k => k === "Owner") &&
      order[order.length - 1] === "CRM",
    "(1) the order: Contact, Place, Reference, Start, End, Answer due, Closes, Expertise, Team, Owner, then the CRM tag",
    order
  );
  const t = c ? c.text : "";
  say(
    !!c &&
      V(c, "Contact") === "Invented Person Alpha" &&
      !/@|example\.test|\+32|400 00|1970|\bMx\b|civility|birth/i.test(t) &&
      c.imgs === 0 &&
      W.writes.length === 0 &&
      W.live.length === 0 &&
      W.outside.length === 0,
    "(7) the copy's answer also carried an email, a phone, a date of birth, a civility and a picture: the card shows the contact and none of them; nothing written to CRM, nothing asked from CRM live",
    {
      contact: V(c, "Contact"),
      imgs: c && c.imgs,
      writes: W.writes,
      live: W.live,
      outside: W.outside.slice(0, 2),
      hit: (t.match(/@|example\.test|\+32|1970|\bMx\b/gi) || []).slice(0, 3)
    }
  );
  await shot(p, "card-contact-1440.png");
  await shotCard(p, "card-contact-card.png");
  await p.close();
});

/* (2) Not in CRM vs Not set */
await blk("step 2", async () => {
  const W = await world(REALB, { needs: NEEDS }),
    p = W.p;
  await openNeed(W, "Invented empty request");
  const c = await card(p);
  const empties = c ? CRMLINES.filter(k => k !== "Reference").map(k => [k, V(c, k)]) : [];
  /* a field the CRM holds no value for has no line of its own: ONE quiet line after the last names them, "Not in the CRM: Contact, Place, ..." (screen-need.js, CLF) */
  const folded = ((c ? c.text : "").match(/Not in the CRM: ([^\n]+)/) || [])[1] || "",
    named = folded.split(/,\s*/).map(x => x.trim());
  say(
    !!c &&
      empties.every(([k, v]) => v === "(no line)" && named.includes(k)) &&
      V(c, "Reference") === "REQ-9002" &&
      !/Not set/.test(c.text.replace(/Closes\s*Not set/, "")),
    "(2) a request whose copy holds no contact, place, dates, expertise or team: each of those fields is named on the one line 'Not in the CRM: ...', never 'Not set'",
    { folded, empties }
  );
  await shotCard(p, "card-not-in-crm.png");
  await openNeed(W, "Invented Moonshine need");
  const a = await card(p);
  say(
    !!a &&
      ["Contact", "Place", "Start", "End", "Answer due", "Expertise", "Team"].every(k => V(a, k) === "Not set") &&
      !a.by.Reference &&
      !/Not in the CRM/.test(a.text),
    "(2) a need not made from a request keeps 'Not set' on the lines a person fills, and has no Reference line",
    a && a.rows.map(r => [r.k, r.v])
  );
  await shotCard(p, "card-made-in-app.png");
  await p.close();
});

/* (3) a need made before this change: its request's id, no contact; filled when opened with at most one call; a typed value is never replaced */
await blk("step 3", async () => {
  const W = await world(REALB, { needs: NEEDS }),
    p = W.p;
  await openNeed(W, "Invented older need");
  await p.waitForTimeout(600);
  await p.keyboard.press("4");
  await p.waitForTimeout(300);
  await p.keyboard.press("1");
  await p.waitForTimeout(300);
  await p.evaluate(() => window.moonshine.APP.redraw());
  await p.waitForTimeout(500);
  const c = await card(p),
    calls = W.one.filter(x => x === "opportunity:9001").length;
  say(
    !!c &&
      calls === 1 &&
      V(c, "Reference") === "REQ-9001" &&
      V(c, "Start") === "1 February 2027" &&
      V(c, "Expertise") === "Rail signalling" &&
      V(c, "Contact") === "Invented typed contact" &&
      c.by.Contact.mark === "edited" &&
      /Invented Person Alpha/.test(c.by.Contact.tip),
    "(3) an older need (request id, no CRM values held) fills its card when opened, with ONE call of copy/request across tab switches and a redraw; the contact the person typed stays, marked edited, its tip gives CRM's",
    { calls, rows: c && c.rows.map(r => [r.k, r.v, r.mark, r.tip]) }
  );
  await reload(W);
  const c2 = await card(p),
    calls2 = W.one.filter(x => x === "opportunity:9001").length;
  say(
    !!c2 && calls2 === 1 && V(c2, "Reference") === "REQ-9001",
    "(3) after a reload the card keeps CRM's values with no new call of copy/request",
    { calls2, ref: V(c2, "Reference") }
  );
  await p.close();
});

/* (4) and (5): edit in place */
await blk("step 4", async () => {
  const W = await world(REALB, { needs: NEEDS }),
    p = W.p;
  await openNeed(W, "Invented signalling lead");
  const f = {};
  for (const k of ["Contact", "Place", "Start", "End", "Answer due", "Expertise", "Team"]) {
    f[k] = await openField(p, k);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
  }
  say(
    f.Contact &&
      f.Contact.value === "Invented Person Alpha" &&
      f.Place &&
      f.Place.value === "Invented Town" &&
      f.Start &&
      f.Start.value === "2027-02-01" &&
      f["Answer due"] &&
      f["Answer due"].value === "2026-12-28" &&
      f.Expertise &&
      f.Expertise.value === "Rail signalling" &&
      f.Team &&
      f.Team.value === "Rail projects" &&
      f.End &&
      f.End.value === "2027-08-31" &&
      Object.values(f).every(x => x && x.focus),
    "(4) a click on the value of Contact, Place, Start, End, Answer due, Expertise or Team opens a field holding the value, with the caret in it",
    f
  );
  await openField(p, "Place");
  await p.keyboard.press("ControlOrMeta+a");
  await p.keyboard.type("Invented Harbour");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(400);
  let c = await card(p);
  say(
    !!c &&
      V(c, "Place") === "Invented Harbour" &&
      c.by.Place.mark === "edited" &&
      /Invented Town/.test(c.by.Place.tip) &&
      !c.by.Place.field,
    "(4) Enter saves the place on the need; the line carries the mark 'edited' whose tip gives CRM's value",
    c && c.by.Place
  );
  await openField(p, "Expertise");
  await p.keyboard.press("ControlOrMeta+a");
  await p.keyboard.type("zzz");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  c = await card(p);
  say(
    !!c &&
      V(c, "Expertise") === "Rail signalling" &&
      !c.by.Expertise.field &&
      !c.by.Expertise.mark &&
      (await p.evaluate(() => !!document.querySelector(".v-o01-need"))),
    "(4) Escape cancels: the value is unchanged, the field closes, the page stays",
    c && c.by.Expertise
  );
  await openField(p, "Team");
  await p.keyboard.press("ControlOrMeta+a");
  await p.keyboard.type("Invented team two");
  await p.click('[data-tp="brief"] [data-s-client] .o01nt-clh small');
  await p.waitForTimeout(400);
  c = await card(p);
  say(
    !!c && V(c, "Team") === "Invented team two" && c.by.Team.mark === "edited",
    "(4) leaving the field saves it (Team)",
    c && c.by.Team
  );
  const fd = await openField(p, "Start");
  await shotCard(p, "card-date-field.png");
  await p.fill('[data-tp="brief"] [data-s-client] input[type="date"]', "2027-03-15");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(400);
  c = await card(p);
  say(
    !!fd &&
      fd.type === "date" &&
      V(c, "Start") === "15 March 2027" &&
      c.by.Start.mark === "edited" &&
      /1 February 2027/.test(c.by.Start.tip),
    "(5) a date is edited with a date field and shown as the app writes dates (15 March 2027); the mark's tip gives CRM's date as written",
    { fd, start: c && c.by.Start }
  );
  await openField(p, "Contact");
  await p.keyboard.press("ControlOrMeta+a");
  await p.keyboard.type("Invented Person Beta");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(300);
  await shotCard(p, "card-edited.png");
  await shot(p, "card-edited-1440.png");
  await reload(W);
  c = await card(p);
  say(
    !!c &&
      V(c, "Place") === "Invented Harbour" &&
      V(c, "Team") === "Invented team two" &&
      V(c, "Start") === "15 March 2027" &&
      V(c, "Contact") === "Invented Person Beta" &&
      c.by.Contact.mark === "edited",
    "(4) after a reload the edited values stay, with their marks",
    c && c.rows.map(r => [r.k, r.v, r.mark])
  );
  const head = await p.evaluate(() => (document.querySelector(".o01nh .tt small") || {}).innerText || "");
  say(
    /Invented team two/.test(head),
    "(4) the team edited on the card is the need's team (the head of the page follows)",
    head
  );
  await openField(p, "Place");
  await p.keyboard.press("ControlOrMeta+a");
  await p.keyboard.press("Backspace");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(400);
  c = await card(p);
  say(
    !!c && V(c, "Place") === "Invented Town" && !c.by.Place.mark,
    "(4) emptying the field brings CRM's value back, without the mark",
    c && c.by.Place
  );
  say(W.writes.length === 0 && W.live.length === 0, "(7) editing wrote nothing to CRM", {
    writes: W.writes,
    live: W.live
  });
  say(W.errs.length === 0, "no page error (edit)", W.errs.slice(0, 3));
  await p.close();
});

/* (6) sample mode */
await blk("step 6", async () => {
  const W = await world(SAMPLE, { sample: true }),
    p = W.p;
  await openNeed(W, await p.evaluate(() => window.moonshine.O01X.needs[0].need));
  let c = await card(p);
  say(
    !!c && V(c, "Contact") === "Project director" && V(c, "Place") === "Antwerp · 4 days on site",
    "(6) sample mode: the sample need keeps its invented lines",
    c && c.rows.map(r => [r.k, r.v])
  );
  const f = await openField(p, "Place");
  await p.keyboard.press("ControlOrMeta+a");
  await p.keyboard.type("Invented sample town");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(400);
  c = await card(p);
  say(
    !!f &&
      f.value === "Antwerp · 4 days on site" &&
      V(c, "Place") === "Invented sample town" &&
      c.by.Place.mark === "edited",
    "(6) sample mode: the place opens in a field and saves the same way",
    { f, place: c && c.by.Place }
  );
  await shotCard(p, "card-sample.png");
  await reload(W);
  c = await card(p);
  /* the sample front (nostore=1) keeps an edit in memory only and writes nothing, so a reload shows the sample value again; real mode keeps an edit across a reload (checked above) */
  say(
    !!c && V(c, "Place") === "Antwerp · 4 days on site",
    "(6) sample mode: the edit is kept in memory only; after a reload the sample value is back",
    c && c.by.Place
  );
  say(W.errs.length === 0 && W.outside.length === 0, "no page error, nothing outside localhost (sample)", {
    errs: W.errs.slice(0, 2),
    outside: W.outside.slice(0, 2)
  });
  await p.close();
});

/* (8) two sizes: no page error, opening a field moves no other line */
for (const [w, h] of [
  [1440, 900],
  [1280, 800]
])
  await blk("step 8 " + w, async () => {
    const W = await world(REALB, { needs: NEEDS, w, h }),
      p = W.p;
    await openNeed(W, "Invented signalling lead");
    const moves = {};
    for (const k of ["Contact", "Place", "Start", "Closes", "Expertise"]) {
      const a = await card(p);
      const f = await openField(p, k);
      const z = await card(p);
      moves[k] = !f
        ? "no field"
        : Math.max(
            Math.abs(a.h - z.h),
            ...a.rows.map((r, i) => Math.abs(r.top - z.rows[i].top) + Math.abs(r.h - z.rows[i].h))
          );
      if (k === "Contact") {
        await shot(p, `card-field-${w}.png`);
        await shotCard(p, `card-field-card-${w}.png`);
      }
      await p.keyboard.press("Escape");
      await p.waitForTimeout(250);
    }
    await shot(p, `card-${w}.png`);
    say(
      Object.values(moves).every(v => typeof v === "number" && v <= 0.5) && W.errs.length === 0,
      `(8) at ${w}x${h}: 0 page errors and opening a field (Contact, Place, Start, Closes, Expertise) moves no other line of the card`,
      { moves, errs: W.errs.slice(0, 2) }
    );
    await p.close();
  });
for (const [w, h] of [
  [1440, 900],
  [1280, 800]
])
  await blk("step 9 " + w, async () => {
    const W = await world(REALB, { needs: NEEDS, w, h }),
      p = W.p;
    await openNeed(W, "Invented signalling lead");
    let c = await card(p);
    const order = c ? c.rows.map(r => r.k) : [];
    say(
      !!c &&
        V(c, "Closes") === "20 December 2026" &&
        order.indexOf("Closes") === order.indexOf("Answer due") + 1 &&
        !c.by.Closes.mark,
      `(9) at ${w}: the card shows 'Closes' right after 'Answer due', the need's closing date written as the card writes dates, with no 'edited' mark`,
      { closes: c && c.by.Closes, order }
    );
    const f = await openField(p, "Closes");
    if (w === 1440) await shotCard(p, "card-closes-field.png");
    say(
      !!f && f.type === "date" && f.value === "2026-12-20" && f.focus,
      `(9) at ${w}: a click on the closing date opens a date field holding it`,
      f
    );
    if (f) {
      await p.fill('[data-tp="brief"] [data-s-client] .o01nt-pr:has(> .k:text-is("Closes")) input', "2027-01-15");
      await p.keyboard.press("Enter");
      await p.waitForTimeout(400);
    }
    c = await card(p);
    const st = await p.evaluate(() => ({
      closes: window.moonshine.O01X.open.closes,
      edits: window.moonshine.O01X.open.edits || null,
      head: (document.querySelector(".o01nh .tt small") || {}).innerText || ""
    }));
    say(
      !!c &&
        V(c, "Closes") === "15 January 2027" &&
        !c.by.Closes.mark &&
        !c.by.Closes.field &&
        st.closes === "15 January" &&
        !(st.edits && "closes" in st.edits) &&
        /closes 15 January$/.test(st.head) &&
        !/20 December/.test(st.head),
      `(9) at ${w}: Enter saves it on the need (n.closes '15 January', no mark) and the head of the page shows the new date at once`,
      { closes: c && c.by.Closes, st }
    );
    if (w === 1440) {
      await shotCard(p, "card-closes-saved.png");
      await shot(p, "card-closes-1440.png");
    } else await shot(p, "card-closes-1280.png");
    if (f) {
      await openField(p, "Closes");
      await p.fill('[data-tp="brief"] [data-s-client] .o01nt-pr:has(> .k:text-is("Closes")) input', "2027-03-03");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(300);
    }
    c = await card(p);
    const st2 = await p.evaluate(() => window.moonshine.O01X.open.closes);
    say(
      !!c && V(c, "Closes") === "15 January 2027" && !c.by.Closes.field && st2 === "15 January",
      `(9) at ${w}: Escape cancels`,
      { closes: c && c.by.Closes, st2 }
    );
    await p.evaluate(() => window.moonshine.APP.go("o01-needs"));
    await p.waitForTimeout(900);
    const l = await p.evaluate(() => {
      const a = [...document.querySelectorAll(".o01nc")].find(x => /Invented signalling lead/.test(x.innerText));
      return a ? (a.querySelector(".o01due") || {}).innerText || "" : null;
    });
    say(/15 January/.test(l || ""), `(9) at ${w}: the needs list shows the new date`, l);
    await openNeed(W, "Invented Moonshine need");
    const a = await card(p);
    await openNeed(W, "Invented empty request");
    const e = await card(p);
    say(
      !!a && V(a, "Closes") === "Not set" && !!e && V(e, "Closes") === "Not set",
      `(9) at ${w}: 'Not set' when the need has no closing date (made in Moonshine, or from a request)`,
      { app: a && a.by.Closes, req: e && e.by.Closes }
    );
    say(W.errs.length === 0 && W.writes.length === 0, `(9) at ${w}: 0 page errors, nothing written to CRM`, {
      errs: W.errs.slice(0, 2),
      writes: W.writes
    });
    await p.close();
  });
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
