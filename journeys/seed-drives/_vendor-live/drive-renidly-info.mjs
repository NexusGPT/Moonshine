// node journeys/v3/drive-renidly-info.mjs   The full record and the "Get full info" button of a person found by renidly (lane renidly-info, lead,
// PART=B1,B3,B4,B2,B6,B7,B8 (default: all).
// Every people-search route is answered inside the page with renidly-shaped answers built from invented people (60 rows of one run); each
// call and its body is counted; the store is answered in the page (boot 404, state GET = the scenario, PUTs kept in memory); every other non-GET
// /api is answered 503; nothing leaves this computer. APP_BASE: the app in sample mode; APP_REAL: the app in real mode. EMPTY_PUB=<folder>:
// serve that copy of public/ (the red runs). SIZES=1440x900,1280x800 (default). SHOTS=<folder>: pictures. Every address carries nopdl=1.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const pw = await import("@playwright/test");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 1200000);
let BASE = process.env.APP_BASE || "http://localhost:5278/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5279/app/ui/index.html";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const PART = new Set((process.env.PART || "B1,B3,B4,B2,B6,B7,B8").split(","));
const SHOTS = process.env.SHOTS || "";
async function serve(pub, upstream) {
  const up = new URL(upstream),
    TY = {
      ".html": "text/html",
      ".js": "text/javascript",
      ".css": "text/css",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".json": "application/json"
    };
  const s = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x");
    if (u.pathname.startsWith("/api/")) {
      const p = http.request(
        { host: up.hostname, port: up.port, path: q.url, method: q.method, headers: q.headers },
        a => {
          r.writeHead(a.statusCode, a.headers);
          a.pipe(r);
        }
      );
      p.on("error", () => {
        r.writeHead(502);
        r.end();
      });
      q.pipe(p);
      return;
    }
    const f = path.join(pub, decodeURIComponent(u.pathname));
    if (!f.startsWith(pub) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      r.writeHead(404);
      return r.end("no");
    }
    r.writeHead(200, {
      "content-type": TY[path.extname(f)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => s.listen(0, "127.0.0.1", ok));
  return [s, `http://127.0.0.1:${s.address().port}/app/ui/index.html`];
}
const servers = [];
if (process.env.EMPTY_PUB) {
  const pub = path.resolve(process.env.EMPTY_PUB);
  let s;
  [s, BASE] = await serve(pub, BASE);
  servers.push(s);
  [s, REAL] = await serve(pub, REAL);
  servers.push(s);
}
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 900)));
};
const ME = { userId: "u-test", email: "invented.reader@example.test" };
const clone = v => JSON.parse(JSON.stringify(v));
const OUT =
  "The people search has no credits left. The people already read are kept. Add credits, then press Continue.";
/* the invented renidly people: rn-1 .. rn-60, as the run route answers them (lite rows) and as the person route answers them (full) */
const RUN = "run-rn-1",
  N = 60;
const row = k => ({
  id: "rn-" + k,
  name: "Invented Renidly " + k,
  title: null,
  company: null,
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/invented-renidly-" + k,
  years: null,
  skills: [],
  languages: ["Dutch"],
  summary: "Invented summary " + k + ".",
  experience: [],
  education: [],
  workEmail: null,
  emailConfidence: null,
  emailCatchAll: null,
  contactAskedAt: null,
  personalEmails: [],
  emails: [],
  phoneNumbers: [],
  profiles: [],
  firstName: "Invented",
  lastName: "Renidly " + k,
  place: { name: "Ghent, Belgium", locality: "Ghent", country: "belgium" },
  source: "renidly",
  handle: "invented-renidly-" + k,
  headline: "Invented headline " + k,
  openToWork: null,
  lite: true
});
const fullOf = k => ({
  ...row(k),
  lite: false,
  title: "Invented planner " + k,
  company: "Invented Works",
  years: 8,
  skills: ["Invented skill A"],
  experience: [
    { title: "Invented planner " + k, company: "Invented Works", from: "2018", to: null, summary: "Invented work." },
    { title: "Invented assistant", company: "Invented Past Co", from: "2012", to: "2018" }
  ],
  education: [{ school: "Invented School", degree: "Master", from: "2008", to: "2012" }]
});
const AT0 = "2026-12-07T10:30:00.000Z";
const mail = k =>
  k === 13
    ? { workEmail: "invented.renidly.13@exampleco.test", emailConfidence: "87", emailCatchAll: true }
    : { workEmail: `invented.renidly.${k}@example.test`, emailConfidence: "high", emailCatchAll: k === 1 };
const tels = k => ({
  phoneNumbers: [`+44 7700 900003 ${String(k).padStart(2, "0")}`, `+44 7700 900005 ${String(k).padStart(2, "0")}`],
  phones: [
    {
      number: `+44 7700 900003 ${String(k).padStart(2, "0")}`,
      type: "mobile",
      lineType: "mobile",
      country: "BE",
      shared: false
    },
    {
      number: `+44 7700 900005 ${String(k).padStart(2, "0")}`,
      type: "work",
      lineType: "landline",
      country: "BE",
      shared: false
    }
  ]
});
/* special people: 2 partly failed (email read, phone failed), 3 busy (409), 4 out of credits (422), 5 the full record fails, 11 nothing found */
async function page(o) {
  const [w, h] = o.size || [1440, 900],
    ctx = await b.newContext({ viewport: { width: w, height: h } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const P = { pg, ctx, errs: [], puts: {}, putLog: [], calls: [], got: o.got || {}, hold: 0, recHold: 0 };
  pg.on("pageerror", e =>
    P.errs.push(
      (
        String(e.message) +
        " @ " +
        String(e.stack || "")
          .split("\n")
          .slice(1, 3)
          .map(x => x.trim().replace(/^.*\/ui\//, ""))
          .join(" < ")
      ).slice(0, 260)
    )
  );
  await pg.addInitScript(() => {
    window.__appPdlAsk = true;
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        u = new URL(q.url()),
        p = u.pathname,
        m = q.method(),
        J = (s, v) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(v) });
      if (p === "/api/v3/boot") return J(404, { error: { code: "not-found" } });
      if (p === "/api/v3/state" && m === "GET") return J(200, { docs: o.docs || {}, at: {}, me: ME });
      if (p.startsWith("/api/v3/state/") && m === "GET") return J(404, { error: { code: "not-found" } });
      if (p.startsWith("/api/v3/state/") && m === "PUT") {
        const k = decodeURIComponent(p.split("/").pop());
        try {
          P.puts[k] = JSON.parse(q.postData()).value;
        } catch (e) {
          P.puts[k] = "NOT JSON";
        }
        P.putLog.push(k);
        return J(200, { ok: true, at: "t1" });
      }
      if (p === "/api/v3/crm")
        return J(
          200,
          o.sample
            ? { mode: "sample", available: false, reason: "sample mode" }
            : { mode: "real", available: false, reason: "CRM is not connected" }
        );
      if (p.startsWith("/api/v3/crm/"))
        return J(200, { mode: "real", available: false, reason: "CRM is not connected" });
      if (p === "/api/v3/copy/team") return J(200, { people: [], teams: [], total: 0, at: null });
      if (p === "/api/v3/unipile/accounts") return J(200, { accounts: [] });
      if (p === "/api/v3/outlook/status") return J(200, { connected: false, account: null, since: null });
      if (p.startsWith("/api/v3/people-search")) {
        let body = null;
        try {
          body = JSON.parse(q.postData() || "null");
        } catch (e) {
          body = null;
        }
        P.calls.push({ m, p, body, t: Date.now() });
        if (p === "/api/v3/people-search/person/cost") return J(200, { record: 1, email: 5, phone: 5 });
        if (p === `/api/v3/people-search/run/${RUN}` && m === "GET") {
          const from = +u.searchParams.get("from") || 0;
          const people = Array.from({ length: N }, (_, i) => i + 1)
            .map(k => (P.got["rn-" + k] ? clone(P.got["rn-" + k]) : row(k)))
            .slice(from);
          return J(200, {
            runId: RUN,
            status: "done",
            source: "renidly",
            progress: { taken: N, total: N, done: true, filtered: 0 },
            people
          });
        }
        if (p === "/api/v3/people-search/person" && m === "POST") {
          const ids = body && typeof body.id === "string" ? [body.id] : body && Array.isArray(body.ids) ? body.ids : [],
            contact = !!(body && body.contact === true);
          if (body && body.runId !== RUN)
            return J(404, { error: { code: "not-found", message: "this run is not known on this server" } });
          if (contact && P.hold) await new Promise(ok => setTimeout(ok, P.hold));
          if (!contact && P.recHold) await new Promise(ok => setTimeout(ok, P.recHold));
          const one = typeof body.id === "string",
            people = [],
            busy = [];
          let error = null,
            out = false,
            credits = { record: 0, email: 0, phone: 0 };
          for (const id of ids) {
            const k = +String(id).replace(/^rn-/, "");
            if (!contact && k === 5) {
              if (one)
                return J(503, { error: { code: "unavailable", message: "The people search could not be reached." } });
              continue;
            }
            if (contact && k === 3) {
              if (one)
                return J(409, {
                  error: {
                    code: "conflict",
                    message: "this person is being asked by another request: try again in a moment"
                  }
                });
              busy.push(id);
              continue;
            }
            if (contact && k === 4 && one) return J(422, { error: { code: "refused", message: OUT } });
            const prev = P.got[id] || fullOf(k);
            if (!P.got[id]) credits.record += 1;
            let x = { ...prev };
            if (contact && !x.contactAskedAt) {
              const a = { ...(x.contactAsked || {}) };
              if (!a.email) {
                Object.assign(x, k === 11 ? { workEmail: null, emailConfidence: null, emailCatchAll: null } : mail(k));
                a.email = AT0;
                credits.email += 5;
              }
              if (!a.phone) {
                if (k === 2 && !P.phoneOk) {
                  error = "The people search could not read the phone.";
                } else {
                  Object.assign(x, k === 11 ? { phoneNumbers: [], phones: [] } : tels(k));
                  a.phone = AT0;
                  credits.phone += 5;
                }
              }
              x.contactAsked = a;
              x.contactAskedAt = a.email && a.phone ? AT0 : null;
            }
            P.got[id] = x;
            people.push(x);
          }
          return J(200, {
            people,
            credits: contact ? credits : credits.record,
            ...(busy.length
              ? { busy, busyReason: "this person is being asked by another request: try again in a moment" }
              : {}),
            ...(error ? { error, outOfCredits: out } : {})
          });
        }
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      }
      if (m !== "GET" || p.startsWith("/api/v3/ai/"))
        return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
      return r.continue();
    }
  );
  await pg.goto((o.sample ? BASE : REAL) + `?view=${o.view || "o01-home"}${o.arg ? "&" + o.arg : ""}&nopdl=1`, {
    waitUntil: "load"
  });
  await pg.waitForTimeout(o.wait || 1800);
  return P;
}
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ evalErr: String(e.message).slice(0, 200) }));
const flush = async P => {
  await ev(P, () => window.moonshine.AppStore && window.moonshine.AppStore.flush && window.moonshine.AppStore.flush());
  await P.pg.waitForTimeout(400);
};
const tap = async (P, sel, log) => {
  try {
    await P.pg.click(sel, { timeout: 4000 });
  } catch (e) {
    log.push("no " + sel);
  }
  await P.pg.waitForTimeout(450);
};
const toast = P =>
  ev(P, () => {
    const t = document.getElementById("toast");
    return t ? t.textContent.trim() : null;
  });
const shot = async (P, name) => {
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await P.pg
      .evaluate(() => {
        const b = [...document.querySelectorAll("[data-rn-box]")].pop();
        if (b) b.scrollIntoView({ block: "center" });
      })
      .catch(() => {});
    await P.pg.waitForTimeout(150);
    await P.pg.screenshot({ path: path.join(SHOTS, name + ".png") });
  }
}; /* the block in view: the picture shows the state */
const FIX = f => JSON.parse(fs.readFileSync(path.join(here, "fixtures", f), "utf8"));
const IDEAL = FIX("empty3-store-ideal.json"),
  PEOPLE0 = FIX("inbox-made-people.json");
const AT = "2026-12-06T09:00:00.000Z",
  OK = { at: AT, by: "Judge" };
/* an old-vendor list line (People Data Labs shape, no source) for B7 */
const oldLine = {
  id: "pdl-inv-old1",
  pdl: true,
  name: "Invented Oldvendor One",
  short: "Invented Oldvendor One",
  initials: "IO",
  headline: "Invented planner",
  current: "Invented planner at Invented Works",
  location: "Ghent, Belgium",
  linkedin: "https://www.linkedin.com/in/invented-oldvendor-one",
  years_total: 9,
  positions: [{ title: "Invented planner", company: "Invented Works", website: "", from: 2015, to: null }],
  languages: [{ name: "Dutch" }],
  skills: ["Invented skill A"],
  education: [],
  summary: "Invented.",
  cm: 1,
  ct: 0,
  score: null,
  computed: false,
  sig: ""
};
/* a renidly person already kept in need 1 (found record), never asked, added before (B6) */
const found9 = {
  person: {
    name: "Invented Renidly 9",
    short: "Invented Renidly 9",
    initials: "IR",
    headline: "Invented planner 9",
    current: "Invented planner 9 at Invented Works",
    location: "Ghent, Belgium",
    linkedin: "https://www.linkedin.com/in/invented-renidly-9",
    positions: [{ title: "Invented planner 9", company: "Invented Works", from: 2018, to: null }],
    languages: [{ name: "Dutch" }],
    skills: [],
    education: [],
    summary: "Invented summary 9.",
    contact: { workEmail: null, personalEmails: [], emails: [], phones: [], profiles: [] },
    vendor: "renidly",
    runId: RUN,
    lite: false
  },
  search: "Invented renidly search",
  at: AT,
  by: "Judge"
};
const store = () => {
  const d = clone(IDEAL);
  const byId = new Map(PEOPLE0.map(p => [p.bo.id, p]));
  d.data.d.people = ["bo-inv-1", "bo-inv-2", "bo-inv-3", "bo-inv-4", "bo-inv-5"].map(id => clone(byId.get(id)));
  delete d["x.inbox"];
  d["x.needs"].d.forEach(x => {
    x.people = [];
    delete x.gone;
    delete x.added;
  });
  d["ui.table"] = { v: 1, d: {} };
  d["x.needs"].d[1].added = [
    {
      who: "id:pdl-rn-9",
      id: "pdl-rn-9",
      mode: "real",
      status: "Kept",
      s: 1,
      search: "Invented renidly search",
      at: AT,
      by: "Judge"
    }
  ];
  d["x.found.0"] = { v: d["x.needs"].v, d: { "pdl-rn-9": clone(found9) } };
  const S = d["x.searches"].d;
  S[1] = {
    ...S[1],
    name: "Invented renidly search",
    state: "Done",
    found: N,
    run: { id: RUN, status: "done", taken: N, total: N, running: false, line: "" }
  };
  S.push({
    name: "Invented old vendor search",
    src: "LinkedIn",
    ic: "linkedin",
    sched: "Once",
    found: 1,
    fresh: 0,
    state: "Done",
    need: 1,
    at: AT,
    ok: OK,
    pdlPeople: [clone(oldLine)],
    pdl: { n: 1, total: 1 },
    run: { id: "run-inv-old", status: "done", taken: 1, total: 1, running: false }
  });
  S.push({
    name: "CRM",
    src: "CRM",
    ic: "database",
    sched: "Once",
    found: 1,
    fresh: 0,
    state: "Done",
    need: 1,
    at: AT,
    ok: OK,
    blines: [{ id: "bo-inv-3", name: "Invented Person Three" }],
    btotal: 1,
    bpage: 1
  });
  return d;
};
const merge = (docs, P) => {
  const a = clone(docs);
  for (const k of Object.keys(P.puts)) a[k] = clone(P.puts[k]);
  return a;
};
const putsD = (P, k) => {
  const v = P.puts[k];
  return v && typeof v === "object" && "d" in v && Object.keys(v).length <= 3 ? v.d : v;
};
const placeOf = (P, name) =>
  ev(
    P,
    nm => {
      const r = [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")].find(x =>
        (x.querySelector(".who") || x).textContent.includes(nm)
      );
      return r ? r.dataset.srPerson : null;
    },
    name
  );
const openRow = async (P, name, log) => {
  const pl = await placeOf(P, name);
  if (pl == null) {
    log.push("no row " + name);
    return null;
  }
  try {
    await P.pg.click(`.o01tb.ppl [data-sr-person="${pl}"] .who`, { timeout: 3000 });
  } catch (e) {
    try {
      await P.pg.click(`.o01tb.ppl [data-sr-person="${pl}"]`, { timeout: 3000 });
    } catch (e2) {
      log.push("no click " + name);
    }
  }
  await P.pg.waitForTimeout(500);
  return pl;
};
const srch = (docs, at, size, extra) =>
  page({ docs, size, view: "o01-searches", arg: "state=one&s=" + at, ...(extra || {}) });
const box = (P, root) =>
  ev(
    P,
    root => {
      const b = document.querySelector(`${root} [data-rn-box]`);
      if (!b) return null;
      const btn = b.querySelector("[data-rn-ask]");
      return {
        state: b.dataset.rnState,
        text: b.innerText.replace(/\s+/g, " ").trim(),
        btn: btn
          ? {
              text: btn.textContent.trim(),
              disabled: btn.disabled,
              w: Math.round(btn.getBoundingClientRect().width),
              bw: Math.round(b.getBoundingClientRect().width),
              pri: btn.classList.contains("pri"),
              icon: !!btn.querySelector("svg,[data-lucide],.ic"),
              spin: !!btn.querySelector(".o01sr-spin")
            }
          : null,
        sk: b.querySelectorAll(".o01rn-sk").length,
        none: !!document.querySelector(`${root} [data-ct-none]`),
        copy: b.querySelectorAll("[data-rn-copy]").length,
        conf: (b.querySelector("[data-rn-conf]") || {}).textContent || null,
        catchAll: !!b.querySelector("[data-rn-catch]"),
        phones: [...b.querySelectorAll("[data-rn-phone]")].map(x => x.innerText.replace(/\s+/g, " ").trim()),
        h: Math.round(b.getBoundingClientRect().height)
      };
    },
    root
  );
const contactCalls = P =>
  P.calls.filter(c => c.p === "/api/v3/people-search/person" && c.body && c.body.contact === true);
const recCalls = P => P.calls.filter(c => c.p === "/api/v3/people-search/person" && c.body && c.body.contact !== true);
const PANEL = "aside.o01sr-pp";

for (const size of SIZES) {
  const Z = size.join("x");
  const docs = store();
  if (PART.has("B1") || PART.has("B3")) {
    const P = await srch(docs, 1, size);
    const log = [];
    P.recHold = 900;
    await openRow(P, "Invented Renidly 1", log);
    await P.pg.waitForTimeout(150);
    const w1 = await ev(
      P,
      s => {
        const e = document.querySelector(`${s} [data-full-state]`);
        return e ? e.textContent.trim() : null;
      },
      PANEL
    );
    const ex1 = await ev(
      P,
      s => !!document.querySelector(`${s} [data-psec="exp"]`),
      PANEL
    ); /* renidly-full F1: the open search reads every record by itself (chunks of 10), so person 1 may be read before it is opened */
    say(
      /Loading the full record of this person\./.test(w1 || "") || (w1 === null && ex1 === true),
      `B1 ${Z} the side panel of a lite renidly person says "Loading the full record of this person." while its record is read`,
      { w1, ex1, log }
    );
    await P.pg.waitForTimeout(1300);
    const r1 = recCalls(P).filter(
        c => c.body.id === "rn-1" || (Array.isArray(c.body.ids) && c.body.ids.includes("rn-1"))
      ),
      exp = await ev(
        P,
        s => {
          const e = document.querySelector(`${s} [data-psec="exp"]`);
          return e ? e.innerText.replace(/\s+/g, " ") : null;
        },
        PANEL
      );
    say(
      r1.length === 1 &&
        r1[0].body.runId === RUN &&
        (r1[0].body.id === "rn-1" || r1[0].body.ids.includes("rn-1")) &&
        !("contact" in r1[0].body) &&
        /Invented planner 1/.test(exp || ""),
      `B1 ${Z} one POST person { runId, id } reads the full record; the panel then shows the full person (Experience)`,
      { calls: r1.map(c => c.body), exp }
    );
    P.recHold = 0;
    /* B3 never asked */
    const b0 = await box(P, PANEL);
    await shot(P, `b3-never-panel-${Z}`);
    say(
      !!b0 &&
        b0.state === "never" &&
        b0.btn &&
        b0.btn.text === "Get full info" &&
        b0.btn.pri &&
        b0.btn.icon &&
        !b0.btn.disabled &&
        Math.abs(b0.btn.w - b0.btn.bw) <= 2 &&
        /Email and phone from renidly · 10 credits/.test(b0.text) &&
        !b0.none &&
        !/No email or phone found/.test(b0.text),
      `B3 ${Z} never asked: one primary full-width "Get full info" with the mail icon, "Email and phone from renidly · 10 credits", no "No email or phone found"`,
      b0
    );
    /* keyboard: Tab reaches the button */
    {
      let hit = false;
      await ev(
        P,
        s => {
          const a = document.querySelector(`${s} [data-sr-close]`) || document.querySelector(`${s} button`);
          if (a) a.focus();
        },
        PANEL
      );
      for (let k = 0; k < 80 && !hit; k++) {
        await P.pg.keyboard.press("Tab");
        hit = await ev(P, () => !!(document.activeElement && document.activeElement.matches("[data-rn-ask]")));
      }
      say(hit, `B3 ${Z} the button is reachable by Tab`, { hit });
    }
    /* close and open again: no second record call */
    await tap(P, `${PANEL} [data-sr-close]`, log);
    await openRow(P, "Invented Renidly 1", log);
    await P.pg.waitForTimeout(400);
    {
      const asked = recCalls(P).filter(
        c => c.body.id === "rn-1" || (Array.isArray(c.body.ids) && c.body.ids.includes("rn-1"))
      ).length; /* renidly-full F1, F8: the list's chunks read the others; person 1 is asked once in all */
      say(asked === 1, `B1 ${Z} a second open asks nothing`, { rec: recCalls(P).length, asked1: asked, log });
    }
    /* asking, then answered */
    P.hold = 1500;
    await P.pg.click(`${PANEL} [data-rn-ask]`).catch(() => log.push("no button 1"));
    await P.pg.waitForTimeout(250);
    const b1 = await box(P, PANEL);
    await shot(P, `b3-asking-panel-${Z}`);
    say(
      !!b1 &&
        b1.state === "ask" &&
        b1.btn &&
        b1.btn.disabled &&
        b1.btn.text === "Asking renidly…" &&
        b1.btn.spin &&
        b1.sk === 2 &&
        contactCalls(P).length === 1,
      `B3 ${Z} asking: the button is disabled, reads "Asking renidly…" with the spinner, two skeleton lines`,
      { ...b1, calls: contactCalls(P).map(c => c.body) }
    );
    await P.pg.waitForTimeout(1700);
    P.hold = 0;
    const b2 = await box(P, PANEL);
    await shot(P, `b3-answered-panel-${Z}`);
    const cc = contactCalls(P);
    say(
      cc.length === 1 &&
        cc[0].body.runId === RUN &&
        cc[0].body.id === "rn-1" &&
        cc[0].body.contact === true &&
        !!b2 &&
        b2.state === "answered" &&
        !b2.btn &&
        /invented\.renidly\.1@example\.test/.test(b2.text) &&
        b2.copy >= 1 &&
        b2.conf === "high confidence" &&
        b2.catchAll &&
        b2.phones.length === 2 &&
        /\+44 7700 900006 Mobile/.test(b2.phones[0]) &&
        /\+44 7700 900007 Landline/.test(b2.phones[1]) &&
        /Asked on 7 December\. Nothing more to ask\./.test(b2.text),
      `B3 ${Z} answered: the email with its copy button, its confidence and "catch-all domain"; the phones best first with their kind; "Asked on 7 December. Nothing more to ask."; the button is gone`,
      { b2, calls: cc.map(c => c.body) }
    );
    say(
      Math.abs((b1 ? b1.h : 0) - 0) > 0 && b2 && b1 && b2.h >= b1.h - 40,
      `B3 ${Z} the box keeps its height while asking (asking ${b1 && b1.h}px, answered ${b2 && b2.h}px)`,
      { asking: b1 && b1.h, answered: b2 && b2.h }
    );
    /* partly failed */
    await openRow(P, "Invented Renidly 2", log);
    await P.pg.waitForTimeout(500);
    await P.pg.click(`${PANEL} [data-rn-ask]`).catch(() => log.push("no button 2"));
    await P.pg.waitForTimeout(700);
    const b3 = await box(P, PANEL);
    await shot(P, `b3-partial-panel-${Z}`);
    say(
      !!b3 &&
        b3.state === "partial" &&
        b3.btn &&
        b3.btn.text === "Try again" &&
        !b3.btn.disabled &&
        /invented\.renidly\.2@example\.test/.test(b3.text) &&
        /The phone could not be read\. Only the missing part is asked again · 5 credits/.test(b3.text),
      `B3 ${Z} partly failed: the email arrived is shown; "Try again"; the line names the phone and "Only the missing part is asked again · 5 credits"`,
      b3
    );
    P.phoneOk = true;
    await P.pg.click(`${PANEL} [data-rn-ask]`).catch(() => log.push("no try again"));
    await P.pg.waitForTimeout(700);
    const b3b = await box(P, PANEL),
      c2 = contactCalls(P).filter(c => c.body.id === "rn-2");
    say(
      !!b3b && b3b.state === "answered" && c2.length === 2 && b3b.phones.length === 2,
      `B3 ${Z} "Try again" asks again and the person is answered`,
      { b3b, n: c2.length }
    );
    /* busy */
    await openRow(P, "Invented Renidly 3", log);
    await P.pg.waitForTimeout(500);
    await P.pg.click(`${PANEL} [data-rn-ask]`).catch(() => log.push("no button 3"));
    await P.pg.waitForTimeout(600);
    const b4 = await box(P, PANEL);
    await shot(P, `b3-busy-panel-${Z}`);
    say(
      !!b4 &&
        b4.state === "busy" &&
        b4.btn &&
        !b4.btn.disabled &&
        /This person is being asked by another request\. Try again in a moment\./.test(b4.text),
      `B3 ${Z} busy (409): the line says so, the button is enabled again`,
      b4
    );
    /* out of credits */
    await openRow(P, "Invented Renidly 4", log);
    await P.pg.waitForTimeout(500);
    await P.pg.click(`${PANEL} [data-rn-ask]`).catch(() => log.push("no button 4"));
    await P.pg.waitForTimeout(600);
    const b5 = await box(P, PANEL);
    await shot(P, `b3-out-panel-${Z}`);
    say(
      !!b5 &&
        b5.state === "out" &&
        /renidly/.test(b5.text) &&
        /no credits left/.test(b5.text) &&
        b5.btn &&
        !b5.btn.spin &&
        !b5.btn.disabled,
      `B3 ${Z} out of credits: the server's sentence with renidly named, no spinner left`,
      b5
    );
    /* B1: a failed record read keeps the short line and offers Try again; the cost line then counts the record (11) */
    await openRow(P, "Invented Renidly 5", log);
    await P.pg.waitForTimeout(900);
    const f5 = await ev(
        P,
        s => {
          const e = document.querySelector(`${s} [data-full-state]`);
          return e ? { text: e.textContent.trim(), again: !!e.querySelector("[data-rn-refull]") } : null;
        },
        PANEL
      ),
      b6 = await box(P, PANEL);
    say(
      !!f5 &&
        /could not be loaded/.test(f5.text) &&
        f5.again &&
        /Invented Renidly 5/.test(await ev(P, s => document.querySelector(s).innerText, PANEL)) &&
        !(await ev(P, s => !!document.querySelector(`${s} [data-psec="exp"]`), PANEL)),
      `B1 ${Z} a failed read keeps the short line (the row's name, no Experience) and offers "Try again"`,
      { f5, log }
    );
    say(
      !!b6 && /Email and phone from renidly · 11 credits/.test(b6.text),
      `B3 ${Z} the record still not read: the line says 11 credits`,
      b6 && b6.text
    );
    const before5 = recCalls(P).filter(c => c.body.id === "rn-5").length;
    await tap(P, `${PANEL} [data-rn-refull]`, log);
    await P.pg.waitForTimeout(700);
    say(
      recCalls(P).filter(c => c.body.id === "rn-5").length === before5 + 1,
      `B1 ${Z} "Try again" reads the record once more`,
      { before5, after: recCalls(P).filter(c => c.body.id === "rn-5").length }
    );
    /* the expanded profile: the same block and button */
    await openRow(P, "Invented Renidly 7", log);
    await P.pg.waitForTimeout(600);
    await tap(P, `${PANEL} [data-sr-full]`, log);
    await P.pg.waitForTimeout(500);
    const bf = await box(P, "[data-sr-fullbox]");
    await shot(P, `b3-never-full-${Z}`);
    say(
      !!bf && bf.state === "never" && bf.btn && bf.btn.text === "Get full info" && /10 credits/.test(bf.text),
      `B3 ${Z} the expanded profile's Contact box has the same block and button`,
      bf
    );
    await P.pg.click("[data-sr-fullbox] [data-rn-ask]").catch(() => log.push("no full button"));
    await P.pg.waitForTimeout(700);
    const bf2 = await box(P, "[data-sr-fullbox]");
    await shot(P, `b3-answered-full-${Z}`);
    say(
      !!bf2 && bf2.state === "answered" && /invented\.renidly\.7@example\.test/.test(bf2.text) && !bf2.btn,
      `B3 ${Z} a press in the expanded profile answers there`,
      bf2
    );
    await tap(P, "[data-sr-fullbox] [data-sr-full]", log);
    await openRow(P, "Invented Renidly 13", log);
    await P.pg.waitForTimeout(500);
    await P.pg.click(`${PANEL} [data-rn-ask]`).catch(() => log.push("no button 13"));
    await P.pg.waitForTimeout(700);
    const m13 = await ev(
      P,
      s => {
        const a = document.querySelector(`${s} [data-rn-mail] a.e`),
          tg = document.querySelector(`${s} [data-rn-tags]`),
          cp = document.querySelector(`${s} [data-rn-mail] [data-rn-copy]`);
        if (!a) return null;
        const ra = a.getBoundingClientRect(),
          rt = tg ? tg.getBoundingClientRect() : null;
        return {
          text: a.textContent,
          len: a.textContent.length,
          whole: a.scrollWidth <= a.clientWidth + 1,
          tip: a.dataset.tip,
          tagsLine: !!rt && rt.top >= ra.bottom - 1,
          sameLeft: !!rt && Math.abs(rt.left - ra.left) <= 2,
          copyOnLine:
            !!cp &&
            Math.abs(
              cp.getBoundingClientRect().top + cp.getBoundingClientRect().height / 2 - (ra.top + ra.height / 2)
            ) <= 6,
          tags: tg ? [...tg.querySelectorAll(".o01rn-tag")].map(x => x.textContent) : []
        };
      },
      PANEL
    );
    await shot(P, `r2-address-panel-${Z}`);
    say(
      !!m13 &&
        m13.text === "invented.renidly.13@exampleco.test" &&
        m13.len === 34 &&
        m13.whole &&
        m13.tip === m13.text &&
        m13.tagsLine &&
        m13.sameLeft &&
        m13.copyOnLine &&
        m13.tags.length === 2,
      `R2 ${Z} a 34-character address with both tags shows whole in the side panel; the tags on their own line under it, same left edge; the copy button on the address line`,
      m13
    );
    say(
      !!m13 && m13.tags[0] === "87% confidence" && m13.tags[1] === "catch-all domain",
      `R2 ${Z} a number reads "87% confidence"; the catch-all tag stays`,
      m13 && m13.tags
    );
    say(P.errs.length === 0, `B3 ${Z} no page error`, P.errs);
    await P.ctx.close();
  }
  if (PART.has("B4")) {
    const P = await srch(docs, 1, size);
    const log = [];
    await ev(P, () => {
      const a = document.querySelector("[data-sr-tickall]");
      if (a) {
        a.checked = true;
        a.dispatchEvent(new Event("change", { bubbles: true }));
        a.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await P.pg.waitForTimeout(500);
    let nt = await ev(P, () => (document.querySelector(".o01selb b") || {}).textContent || null);
    if (!nt || +nt < N) {
      await tap(P, "[data-sr-tickall]", log);
      nt = await ev(P, () => (document.querySelector(".o01selb b") || {}).textContent || null);
    }
    const bb = await ev(P, () => {
      const x = document.querySelector("[data-rn-bulk]");
      return x ? x.textContent.trim() : null;
    });
    say(bb === `Get full info (${N})`, `B4 ${Z} the bulk bar gains "Get full info (N)" for the ticked renidly people`, {
      bb,
      nt,
      log
    });
    await tap(P, "[data-rn-bulk]", log);
    await P.pg.waitForTimeout(300);
    const pp = await ev(P, () => {
      const x = document.querySelector("[data-rn-pop]");
      if (!x) return null;
      let top = false;
      try {
        top = x.matches(":popover-open");
      } catch (e) {
        top = false;
      }
      const bd = top ? getComputedStyle(x, "::backdrop") : null;
      return {
        title: (x.querySelector("[data-rn-ptitle]") || {}).textContent,
        body: (x.querySelector("[data-rn-pbody]") || {}).textContent,
        btns: [...x.querySelectorAll(".e29-pf button")].map(y => y.textContent.trim()),
        top,
        blur: bd ? bd.backdropFilter || bd.webkitBackdropFilter : null,
        bg: bd ? bd.backgroundColor : null
      };
    });
    await shot(P, `b4-confirm-${Z}`);
    say(
      !!pp &&
        pp.title === `Get full info for ${N} people` &&
        /the first 50 now/.test(pp.body) &&
        /up to 501 credits \(10 a person, plus 1 for the 1 person whose full record is not read yet; a person already asked costs nothing\)/.test(
          pp.body
        ) &&
        pp.btns.join("|") === "Cancel|Get full info" &&
        pp.top &&
        /blur/.test(pp.blur || ""),
      `B4 ${Z} the confirm popup: title, body (the first 50 now, up to 501 credits: 50 x 10 and 1 record not read yet), Cancel and Get full info; the window darkens and blurs`,
      pp
    );
    await P.pg.keyboard.press("Escape");
    await P.pg.waitForTimeout(300);
    say(
      !(await ev(P, () => !!document.querySelector("[data-rn-pop]"))) && contactCalls(P).length === 0,
      `B4 ${Z} Escape closes the popup; nothing asked`,
      { calls: contactCalls(P).length }
    );
    await tap(P, "[data-rn-bulk]", log);
    await P.pg.waitForTimeout(250);
    await tap(P, "[data-rn-pop] [data-rn-pgo]", log);
    await P.pg.waitForTimeout(1200);
    const cc = contactCalls(P),
      t = await toast(P);
    say(
      cc.length === 1 &&
        Array.isArray(cc[0].body.ids) &&
        cc[0].body.ids.length === 50 &&
        cc[0].body.contact === true &&
        cc[0].body.runId === RUN,
      `B4 ${Z} one press asks 50 (one request, ids 50, contact true)`,
      { n: cc.length, ids: cc[0] && cc[0].body.ids && cc[0].body.ids.length }
    );
    say(
      /Full info read: 48 emails and 47 phones; 1 person is being asked by another request/.test(t || ""),
      `B4 ${Z} one toast counts the emails and phones read and the busy people`,
      { t }
    );
    await shot(P, `b4-after-${Z}`);
    say(P.errs.length === 0, `B4 ${Z} no page error`, P.errs);
    await P.ctx.close();
  }
  if (PART.has("B2")) {
    const P = await srch(docs, 1, size);
    const log = [];
    /* one person from the panel: read in full, then stored with its run's id */
    await openRow(P, "Invented Renidly 8", log);
    await P.pg.waitForTimeout(700);
    const before = recCalls(P).length;
    await ev(P, () => {
      const K = window.moonshine.APP;
      const p = window.moonshine.O01PDL.people().find(q => q.id === "pdl-rn-8");
      if (p) {
        p.lite = true;
      }
    }); /* the open read it; a lite row again, as an add from the list without opening */
    await tap(
      P,
      `${PANEL} footer [data-sr-add]`,
      log
    ); /* stacked over the Why Selected work: an add now opens the pop-up first; this answers it when it is open */
    await P.pg.waitForTimeout(350);
    if (await P.pg.$("[data-rs-pop]")) {
      await P.pg.click("[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input");
      await P.pg.keyboard.type("Invented reason", { delay: 10 });
      await P.pg.waitForTimeout(150);
      await P.pg.click("[data-rs-pop] .o01rs-dh b");
      await P.pg.waitForTimeout(150);
      await P.pg.click("[data-rs-pop] [data-rs-ok]");
      await P.pg.waitForTimeout(600);
    }
    await P.pg.waitForTimeout(800);
    await flush(P);
    const F = putsD(P, "x.found.0"),
      rec = F && F["pdl-rn-8"],
      rc = recCalls(P).slice(before);
    say(
      rc.length === 1 &&
        Array.isArray(rc[0].body.ids) &&
        rc[0].body.ids.join() === "rn-8" &&
        !!rec &&
        rec.person.vendor === "renidly" &&
        rec.person.runId === RUN &&
        rec.person.positions &&
        rec.person.positions[0].title === "Invented planner 8" &&
        !rec.person.lite,
      `B2 ${Z} an add reads the full record of a lite person first (ids) and stores the full person with its run's id (field runId)`,
      {
        rc: rc.map(c => c.body),
        rec: rec
          ? { vendor: rec.person.vendor, runId: rec.person.runId, pos: rec.person.positions, lite: rec.person.lite }
          : null,
        keys: F ? Object.keys(F) : null,
        log
      }
    );
    /* B5: a press on the added person stores the answer in its found record */
    await P.pg.click(`${PANEL} [data-rn-ask]`).catch(() => log.push("no button 8"));
    await P.pg.waitForTimeout(900);
    await flush(P);
    const F2 = putsD(P, "x.found.0"),
      c8 = F2 && F2["pdl-rn-8"] && F2["pdl-rn-8"].person.contact;
    say(
      !!c8 &&
        c8.workEmail === "invented.renidly.8@example.test" &&
        c8.emailConfidence === "high" &&
        c8.emailCatchAll === false &&
        Array.isArray(c8.phoneNumbers) &&
        c8.phoneNumbers.length === 2 &&
        Array.isArray(c8.phones) &&
        Array.isArray(c8.phoneDetails) &&
        c8.phoneDetails[0].lineType === "mobile" &&
        c8.contactAsked &&
        c8.contactAsked.email &&
        c8.contactAsked.phone &&
        c8.contactAskedAt === AT0,
      `B5 ${Z} the found record's contact holds workEmail, emailConfidence, emailCatchAll, phoneNumbers, phones (numbers), phoneDetails, contactAsked, contactAskedAt`,
      c8
    );
    if (Z === "1440x900" && process.env.OUTDIR)
      fs.writeFileSync(
        path.join(process.env.OUTDIR, "renidly-info-stored-record.json"),
        JSON.stringify(F2 && F2["pdl-rn-8"], null, 2)
      );
    /* the bulk add of 60 ticked people: one read per 50 lite ids; a person whose record fails is added with its line and named */
    await tap(P, `${PANEL} [data-sr-close]`, log);
    const b2 = recCalls(P).length;
    await tap(P, "[data-sr-tickall]", log);
    await tap(P, "[data-sr-addsel]", log);
    if (await ev(P, () => !!document.querySelector("[data-sr-addsel-yes]")))
      await tap(
        P,
        "[data-sr-addsel-yes]",
        log
      ); /* stacked over the Why Selected work: an add now opens the pop-up first; this answers it when it is open */
    await P.pg.waitForTimeout(350);
    if (await P.pg.$("[data-rs-pop]")) {
      await P.pg.click("[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input");
      await P.pg.keyboard.type("Invented reason", { delay: 10 });
      await P.pg.waitForTimeout(150);
      await P.pg.click("[data-rs-pop] .o01rs-dh b");
      await P.pg.waitForTimeout(150);
      await P.pg.click("[data-rs-pop] [data-rs-ok]");
      await P.pg.waitForTimeout(600);
    }
    await P.pg.waitForTimeout(1200);
    const t1 = await toast(P);
    await P.pg.waitForTimeout(2600);
    const t2 = await toast(P);
    await flush(P);
    const rc2 = recCalls(P).slice(b2),
      F3 = putsD(P, "x.found.0") || {},
      F4 = putsD(P, "x.found.1") || {},
      all = { ...F3, ...F4 };
    say(
      rc2.length >= 1 &&
        rc2.every(c => Array.isArray(c.body.ids) && c.body.ids.length <= 50) &&
        rc2.length === Math.ceil(rc2.reduce((a, c) => a + c.body.ids.length, 0) / 50),
      `B2 ${Z} the ticked lite people are read 50 ids a call at most`,
      { calls: rc2.map(c => c.body.ids.length) }
    );
    say(
      !!all["pdl-rn-5"] && all["pdl-rn-5"].person.positions && /Invented Renidly 5/.test(t2 || ""),
      `B2 ${Z} a person whose record could not be read is added with what its line holds and named in a toast`,
      { t1, t2, has5: !!all["pdl-rn-5"] }
    );
    say(P.errs.length === 0, `B2 ${Z} no page error`, P.errs);
    await P.ctx.close();
  }
  if (PART.has("B6")) {
    /* the person page of a found renidly person of need 1 */
    const P0 = await page({ docs, size });
    const pi = await ev(P0, () => window.moonshine.APP.P.findIndex(p => p && p.id === "pdl-rn-9"));
    await P0.ctx.close();
    const P = await page({ docs, size, view: "o01-person", arg: "p=" + pi });
    const log = [];
    const b0 = await box(P, "#view");
    await shot(P, `b6-person-never-${Z}`);
    say(
      !!b0 && b0.state === "never" && b0.btn && b0.btn.text === "Get email and phone" && /10 credits/.test(b0.text),
      `B6 ${Z} the person page of a found renidly person shows the same Contact block, its button named "Get email and phone" there (person-full round 2, L3)`,
      { pi, b0 }
    );
    await P.pg.click("#view [data-rn-ask]").catch(() => log.push("no person button"));
    await P.pg.waitForTimeout(900);
    await flush(P);
    const cc = contactCalls(P),
      b1 = await box(P, "#view"),
      F = putsD(P, "x.found.0"),
      c9 = F && F["pdl-rn-9"] && F["pdl-rn-9"].person.contact;
    await shot(P, `b6-person-answered-${Z}`);
    say(
      cc.length === 1 &&
        cc[0].body.runId === RUN &&
        cc[0].body.id === "rn-9" &&
        !!b1 &&
        b1.state === "answered" &&
        !!c9 &&
        c9.workEmail === "invented.renidly.9@example.test" &&
        c9.contactAskedAt === AT0,
      `B6 ${Z} a press on the person page asks the run kept on the found record (runId) and stores the answer`,
      { calls: cc.map(c => c.body), b1, c9 }
    );
    /* B5 reload: the person page and the search's profile show the answered state with no call */
    const m9 = await ev(P, () => {
      const a = document.querySelector("#view [data-rn-mail] a.e"),
        tg = document.querySelector("#view [data-rn-tags]");
      if (!a) return null;
      const ra = a.getBoundingClientRect(),
        rt = tg ? tg.getBoundingClientRect() : null;
      return {
        whole: a.scrollWidth <= a.clientWidth + 1,
        tagsLine: !!rt && rt.top >= ra.bottom - 1,
        sameLeft: !!rt && Math.abs(rt.left - ra.left) <= 2,
        tags: tg ? [...tg.querySelectorAll(".o01rn-tag")].map(x => x.textContent) : []
      };
    });
    say(
      !!m9 && m9.whole && m9.tagsLine && m9.sameLeft && m9.tags.join() === "high confidence",
      `R2 ${Z} the person page: the address whole, its tag "high confidence" on its own line under it`,
      m9
    );
    const docs2 = merge(docs, P);
    await P.ctx.close();
    const P2 = await page({ docs: docs2, size, view: "o01-person", arg: "p=" + pi });
    const b2 = await box(P2, "#view");
    await P2.pg.mouse.move(200, 300);
    await P2.pg.waitForTimeout(300);
    say(
      !!b2 && b2.state === "answered" && contactCalls(P2).length === 0,
      `B5 ${Z} after a reload the person page shows the answered state with no call`,
      { b2, calls: P2.calls.length }
    );
    await P2.ctx.close();
    const P3 = await srch(docs2, 1, size, { got: clone(P.got) });
    await openRow(P3, "Invented Renidly 9", log);
    await P3.pg.waitForTimeout(600);
    const b3 = await box(P3, PANEL);
    say(
      !!b3 && b3.state === "answered" && contactCalls(P3).length === 0,
      `B5 ${Z} after a reload the search's profile shows the answered state with no contact call`,
      { b3, log }
    );
    await P3.ctx.close();
  }
  if (PART.has("B7")) {
    const P = await srch(docs, 3, size);
    const log = [];
    await openRow(P, "Invented Oldvendor", log);
    await P.pg.waitForTimeout(500);
    const a = await ev(
      P,
      s => ({
        panel: !!document.querySelector(s),
        btn: !!document.querySelector("[data-rn-ask]"),
        box: !!document.querySelector("[data-rn-box]")
      }),
      PANEL
    );
    say(a.panel && !a.btn && !a.box, `B7 ${Z} a person of the old vendor never shows the button`, { a, log });
    await P.ctx.close();
    const P2 = await srch(docs, 4, size);
    await openRow(P2, "Invented", log);
    await P2.pg.waitForTimeout(500);
    const a2 = await ev(P2, () => ({
      panel: !!document.querySelector("aside.o01sr-pp"),
      btn: !!document.querySelector("[data-rn-ask]")
    }));
    say(a2.panel && !a2.btn, `B7 ${Z} a person of CRM never shows the button`, a2);
    await P2.ctx.close();
    const P3 = await page({ size, sample: true, view: "o01-searches" });
    await ev(P3, () => {
      const r = document.querySelector("[data-sr-open]");
      if (r) r.click();
    });
    await P3.pg.waitForTimeout(800);
    await ev(P3, () => {
      const r = document.querySelector(".o01tb.ppl [data-sr-person] .who");
      if (r) r.click();
    });
    await P3.pg.waitForTimeout(600);
    const a3 = await ev(P3, () => ({
      panel: !!document.querySelector("aside.o01sr-pp"),
      btn: !!document.querySelector("[data-rn-ask]")
    }));
    say(a3.panel && !a3.btn, `B7 ${Z} a person of the sample data never shows the button`, a3);
    await P3.ctx.close();
  }
  if (PART.has("B8")) {
    /* open, hover and reload: no contact call */
    const P = await srch(docs, 1, size);
    const log = [];
    for (const k of [1, 6, 10, 12]) {
      await openRow(P, "Invented Renidly " + k, log);
      await P.pg.hover(`${PANEL} [data-rn-ask]`).catch(() => log.push("no hover " + k));
      await P.pg.waitForTimeout(200);
    }
    await tap(P, `${PANEL} [data-sr-full]`, log);
    await P.pg.hover("[data-sr-fullbox] [data-rn-ask]").catch(() => log.push("no hover full"));
    await P.pg.waitForTimeout(300);
    await P.pg.reload({ waitUntil: "load" });
    await P.pg.waitForTimeout(1800);
    await openRow(P, "Invented Renidly 6", log);
    await P.pg.waitForTimeout(400);
    const pi = await ev(P, () => window.moonshine.APP.P.findIndex(p => p && p.id === "pdl-rn-9"));
    await P.pg.goto(REAL.replace(/\?.*$/, "") + `?view=o01-person&p=${pi}&nopdl=1`);
    await P.pg.waitForTimeout(1500);
    await P.pg.hover("#view [data-rn-ask]").catch(() => log.push("no hover person"));
    say(
      contactCalls(P).length === 0 && P.calls.some(c => /\/run\//.test(c.p)),
      `B8 ${Z} opens, hovers and reloads make 0 contact calls`,
      { contact: contactCalls(P).length, all: P.calls.length, log }
    );
    await P.ctx.close();
  }
}
console.log(`${n - bad} of ${n} OK${bad ? `, ${bad} BAD` : ""}`);
await b.close();
servers.forEach(s => s.close());
clearTimeout(kill);
process.exit(bad ? 1 : 0);
