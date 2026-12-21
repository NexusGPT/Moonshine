// requests and the text of a request from the app's OWN COPY of CRM (POST /api/v3/copy/requests, GET /api/v3/copy/request), never from CRM live.
// Real mode with the store answered by this test; the two copy routes answered by this test with bodies of exactly the keys of journeys/v3/fixtures/copy-shapes.json
// (requestsPage, requestLine, requestLine.client, requestAnswer, requestDetail). Invented data only. Every address carries nostore=0 only through the faked store: nopdl=1.
// Any request to a host that is not localhost is aborted; any request to /api/v3/crm/<route> (CRM live) is counted and must stay 0.
import "./lib/env.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  SH = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/copy-shapes.json"), "utf8"));
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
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
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500))
  );
};
const load = () => os.loadavg()[0].toFixed(1);
const TEAMS = ["Rail projects", "No team stated", "Grid projects"];
const line = i => {
  const o = {
    id: "opportunity:" + (100 + i),
    reference: "REQ-" + (100 + i),
    title: "Request title " + i,
    client: { id: "company:" + (1 + (i % 3)), crmNumber: String(1 + (i % 3)), name: "Invented client " + "ABC"[i % 3] },
    state: { code: 5, label: "Open" },
    open: true,
    team: TEAMS[i % 3],
    contact: null,
    manager: null,
    place: "Ghent",
    start: null,
    end: null,
    received: "2026-12-0" + (1 + (i % 5)),
    answerDue: i % 2 ? "2026-12-1" + (i % 5) : null,
    closed: null,
    proposals: 0,
    byOutcome: { idea: 0, sent: 0, meeting: 0, go: 0, "declined-client": 0, "declined-person": 0, unknown: 0 }
  };
  return Object.fromEntries(SH.requestLine.map(k => [k, o[k]]));
};
const detail = (i, ov) => {
  const o = {
    ...line(i),
    text: "Invented text of request " + i + ". A site role with a crane licence.",
    expertise: null,
    activities: [],
    tools: [],
    ...(ov || {})
  };
  return Object.fromEntries(SH.requestDetail.map(k => [k, o[k]]));
};
const ALL = Array.from({ length: 25 }, (_, i) => line(i));
async function world(o = {}) {
  const p = await b.newPage({ viewport: { width: o.w || 1440, height: o.h || 900 } });
  p.setDefaultTimeout(5000);
  const W = { p, errs: [], reqs: [], one: [], live: [], outside: [], db: {} };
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
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa.startsWith("/api/v3/crm/")) {
        if (!/\/crm\/(team|history)$/.test(pa))
          W.live.push(pa); /* the team read of the whole app is not a request read */
        return J(200, { mode: "real", available: true, total: 0, needs: [], people: [], clients: [], history: [] });
      }
      if (pa === "/api/v3/copy/requests") {
        const body = JSON.parse(q.postData() || "{}");
        if (!(body.limit === 1 && !body.exclude))
          W.reqs.push(
            body
          ); /* the page start (screen.js hfLoad) asks this route for ONE line to count the list ({ open: true, limit: 1 }): not the Needs page's own call */
        if (o.empty)
          return J(200, { mode: "real", available: false, reason: "The copy holds no import yet", empty: true });
        let rows = ALL.filter(x => !(body.exclude || []).includes(x.id));
        const qq = String(body.q || "").toLowerCase();
        if (qq) rows = rows.filter(x => [x.title, x.client.name, x.team].join(" ").toLowerCase().includes(qq));
        if (o.slowQ && body.q === o.slowQ) await new Promise(ok => setTimeout(ok, 600));
        const off = body.offset || 0,
          lim = body.limit || 50;
        return J(
          200,
          Object.fromEntries(
            SH.requestsPage
              .map(k => [
                k.replace("?", ""),
                {
                  mode: "real",
                  available: true,
                  total: rows.length,
                  offset: off,
                  limit: lim,
                  tookMs: 1,
                  requests: rows.slice(off, off + lim)
                }[k.replace("?", "")]
              ])
              .filter(([k, v]) => v !== undefined)
          )
        );
      }
      if (pa === "/api/v3/copy/request") {
        const id = U.searchParams.get("id");
        W.one.push(id);
        const i = ALL.findIndex(x => x.id === id);
        if (i < 0) return J(404, { error: { code: "not-found", field: "id" } });
        return J(200, { mode: "real", available: true, request: detail(i, (o.det || {})[id]) });
      }
      if (pa === "/api/v3/ai/read-need") return J(200, { title: null, criteria: [] });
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
      return J(503, { error: { code: "unavailable", message: "not reached in this test" } });
    }
  );
  await p.goto(BASE + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1200);
  if (!o.emptyStore)
    await p.evaluate(async () => {
      const X = window.moonshine.O01X,
        base = {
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
          week: 0
        };
      X.needs.push({
        ...base,
        need: "CRM crane operator",
        client: "Invented client B",
        i: X.needs.length,
        boId: "opportunity:103"
      });
      X.needs.push({ ...base, need: "Moonshine welder", client: "Invented client D", i: X.needs.length });
      X.save("needs");
      await window.moonshine.AppStore.flush();
    });
  await p.goto(BASE + "?view=" + (o.view || "o01-needs") + "&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1600);
  return W;
}
const rows = p =>
  p.evaluate(() => ({
    rows: [...document.querySelectorAll("[data-s-bgrow]")].map(e => ({
      t: (e.querySelector("b") || {}).innerText || "",
      s: (e.querySelector("small") || {}).innerText || "",
      tag: (e.querySelector(".o01nsrc") || {}).innerText || ""
    })),
    count: (document.querySelector("[data-s-bgcount]") || {}).innerText || "",
    head: (document.querySelector("[data-s-bg] .mh .muted") || {}).innerText || "",
    headLine: (document.querySelector("[data-s-bg] .mh") || {}).innerText || "",
    off: (document.querySelector("[data-s-bgoff]") || {}).innerText || ""
  }));
async function blk(f) {
  try {
    await f();
  } catch (e) {
    say(false, "a block stopped", String(e).split("\n")[0].slice(0, 200));
  }
}
/* the Needs list */
await blk(async () => {
  const W = await world(),
    p = W.p,
    a = await rows(p);
  say(
    a.rows.length === 20 &&
      a.count === "24" &&
      a.rows.every(r => r.tag === "In CRM") &&
      !a.rows.some(r => r.t === "Request title 3"),
    "the lines and the count come from the copy: 20 shown, the count 24 is the route's total (the request that is a need already left out)",
    { rows: a.rows.length, count: a.count }
  );
  if (process.env.OUT) {
    fs.mkdirSync(process.env.OUT, { recursive: true });
    await p.screenshot({ path: path.join(process.env.OUT, "needs-list-copy.png"), fullPage: true });
  }
  /* empty-states r2: on a store that holds needs, the list "From CRM" and its "Create the need" stay; the empty screen is not drawn */
  const kept = await p.evaluate(() => ({
    head: (document.querySelector("[data-s-bg] h3") || {}).innerText || "",
    creates: document.querySelectorAll("[data-s-bgnew]").length,
    empty: !!document.querySelector("[data-e29-needs]")
  }));
  say(
    kept.head === "From CRM" && kept.creates === 20 && !kept.empty,
    'a store that holds needs: the list "From CRM" with its "Create the need" on each line, no empty screen',
    kept
  );
  say(
    W.reqs.length === 1 &&
      W.reqs[0].open === true &&
      W.reqs[0].limit === 20 &&
      (W.reqs[0].offset || 0) === 0 &&
      JSON.stringify(W.reqs[0].exclude) === JSON.stringify(["opportunity:103"]),
    "the first question: open, 20 a page, offset 0, exclude holds the CRM number of the need that came from a request",
    W.reqs[0]
  );
  say(
    /^Invented client A · Rail projects · 1 December 2026$/.test(a.rows[0].s) &&
      /Invented client B/.test(a.rows[1].s) &&
      !/No team stated/.test(a.rows.map(r => r.s).join("|")) &&
      a.rows.some(r => /answer by \d+ December 2026$/.test(r.s)) &&
      a.head === "" &&
      !/Open requests from the CRM copy/.test(a.headLine),
    "a line reads: client, team (not 'No team stated'), the day received, the answer day when there is one; the head holds no quiet line (\"Open requests from the CRM copy\" is gone)",
    { first: a.rows[0], head: a.head, headLine: a.headLine }
  );
  await p.click("[data-s-bgmore]");
  await p.waitForTimeout(700);
  const b2 = await rows(p);
  say(
    b2.rows.length === 24 && W.reqs.length === 2 && W.reqs[1].offset === 20 && b2.count === "24",
    "Show more asks the next page (offset 20) and the count stays the route's total",
    { rows: b2.rows.length, asked: W.reqs.map(x => x.offset || 0), count: b2.count }
  );
  /* the search: q goes to the route, a stale answer is dropped, no call when the text did not change */
  await p.close();
});
await blk(async () => {
  const W = await world({ slowQ: "ti" }),
    p = W.p,
    qi = p.locator("[data-s-nq]");
  const before = W.reqs.length;
  await qi.fill("ti");
  await qi.fill("title 1");
  await p.waitForTimeout(1000);
  const a = await rows(p),
    qs = W.reqs.slice(before).map(x => x.q);
  say(
    JSON.stringify(qs) === JSON.stringify(["ti", "title 1"]) &&
      a.rows.length === 11 &&
      a.rows.every(r => /^Request title 1/.test(r.t)) &&
      a.count === "11",
    "the search box sends q to the route; the late answer of the older text 'ti' does not replace the answer of 'title 1' (11 lines)",
    { qs, rows: a.rows.length, count: a.count }
  );
  const c0 = W.reqs.length;
  await qi.focus();
  await p.keyboard.press("End");
  await p.keyboard.type(" ");
  await p.waitForTimeout(500);
  say(W.reqs.length === c0, "a key that does not change the text (a space at the end) makes no call", {
    calls: W.reqs.length - c0
  });
  await qi.fill("welder");
  await p.waitForTimeout(600);
  const w = await p.evaluate(() => ({
    cards: [...document.querySelectorAll(".o01nc .tt b")].map(e => e.innerText),
    rows: document.querySelectorAll("[data-s-bgrow]").length
  }));
  say(
    w.cards.length === 1 && /welder/.test(w.cards[0]) && w.rows === 0,
    "the same text filters the needs of Moonshine in the page (welder: one card) and the copy answers none",
    w
  );
  await qi.fill("");
  await p.waitForTimeout(600);
  /* speed: a key in the search box shows its first answer in under 100 ms */
  const ms = await p.evaluate(async () => {
    const i = document.querySelector("[data-s-nq]"),
      t0 = performance.now();
    i.focus();
    i.value = "request title 2";
    i.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { ms: performance.now() - t0, rows: document.querySelectorAll("[data-s-bgrow]").length };
  });
  console.log(`SPEED a key in the search box: first answer ${ms.ms.toFixed(1)} ms (limit 100), load ${load()}`);
  say(ms.ms < 100, "a key in the search box shows its first answer in under 100 ms", ms);
  say(
    W.live.length === 0 && W.outside.length === 0,
    "no request went to a live CRM address and none left localhost while the copy answered",
    { live: W.live, outside: W.outside.slice(0, 2) }
  );
  say(W.errs.length === 0, "no page error (search)", W.errs.slice(0, 2));
  await p.close();
});
const TPLKEYS = [
  "client",
  "clientTeam",
  "closes",
  "col",
  "contacted",
  "domain",
  "found",
  "g",
  "i",
  "interview",
  "kept",
  "last_run",
  "mine",
  "need",
  "new",
  "own",
  "replied",
  "state",
  "submitted",
  "team",
  "tone",
  "week"
];
const BADWORD = /\b(undefined|null|NaN)\b/;
const sweep = p =>
  p.evaluate(() => {
    const t = (document.querySelector("#view") || document.body).innerText,
      ls = t
        .split("\n")
        .map(x => x.trim())
        .filter(Boolean);
    return {
      bad: (t.match(/\b(undefined|null|NaN)\b/g) || []).length,
      dangling: ls.filter(l => /[·,:;|\-–—]$/.test(l) && !/^[A-Z][^.]*:$/.test(l)).slice(0, 5),
      len: t.length
    };
  });
const needState = p =>
  p.evaluate(() => {
    const X = window.moonshine.O01X,
      n = X.open;
    return {
      keys: Object.keys(n),
      counts: ["found", "kept", "contacted", "replied", "interview", "submitted", "new"].map(k => n[k]),
      n: X.needs.length
    };
  });
await blk(async () => {
  const W = await world({ emptyStore: true }),
    p = W.p;
  const n0 = await p.evaluate(() => window.moonshine.O01X.needs.length);
  await p.click('[data-e29-start="1"]'); /* request 1 of the copy names no team: its card must show no empty label */
  await p.waitForTimeout(1300);
  for (let i = 0; i < 6 && !(await p.evaluate(() => !!document.querySelector(".o01nn-hero"))); i++) {
    await p.click("[data-s-next]", { timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(700);
  }
  await p.evaluate(() => window.moonshine.APP.go("o01-needs"));
  await p.waitForTimeout(900);
  const c = await p.evaluate(() => {
    const a = document.querySelector(".o01nc");
    return a
      ? {
          t: a.innerText.replace(/\s+/g, " "),
          head: (a.querySelector("header .tt small") || {}).innerText || "",
          hasSep: !!a.querySelector("header .tt small i"),
          team: a.querySelectorAll("footer .o01tm").length,
          foot: (a.querySelector("footer") || {}).innerText || ""
        }
      : null;
  });
  say(
    n0 === 0 &&
      !!c &&
      /Request title 1/.test(c.t) &&
      /Sourced 0 Selected 0 Contacted 0 Replied 0 Interview 0 Submitted 0/.test(c.t) &&
      !BADWORD.test(c.t),
    "R6-1a an empty store, Start on a request of the box, then New need\'s Create: the six figures of its card read 0, no 'undefined' on the card",
    { n0, card: c && c.t.slice(0, 200) }
  );
  say(
    !!c && !c.hasSep && !/[·]\s*$/.test(c.head.trim()) && c.team === 0 && !/\bteam\b/i.test(c.foot),
    "R6-2 the card of that need: no separator after the client when there is no team, no bare 'team' in the foot",
    { head: c && c.head, hasSep: c && c.hasSep, team: c && c.team, foot: c && c.foot }
  );
  const st = await needState(p);
  say(
    TPLKEYS.every(k => st.keys.includes(k)) && st.counts.every(v => v === 0),
    "R6-1c the need made on an empty store holds every key of the template and every count is 0",
    { missing: TPLKEYS.filter(k => !st.keys.includes(k)), counts: st.counts }
  );
  /* the sweep of the page of that need: four tabs, two sizes */
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(() => window.moonshine.APP.go("o01-need"));
    await p.waitForTimeout(900);
    for (const [k, tab] of [
      ["1", "brief"],
      ["2", "people"],
      ["3", "searches"],
      ["4", "notes"]
    ]) {
      await p.keyboard.press(k);
      await p.waitForTimeout(350);
      const r = await sweep(p);
      if (process.env.OUT && (tab === "brief" || tab === "people")) {
        fs.mkdirSync(process.env.OUT, { recursive: true });
        await p.screenshot({ path: path.join(process.env.OUT, `r6-need-${tab}-${w}.png`) });
      }
      say(
        r.bad === 0 && r.dangling.length === 0 && r.len > 200,
        `R6-3 the need of an empty store at ${w}: the ${tab} tab holds no 'undefined', 'null', 'NaN' and no line ending on a separator`,
        r
      );
    }
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(() => window.moonshine.APP.go("o01-need"));
  await p.waitForTimeout(700);
  await p.keyboard.press("2");
  await p.waitForTimeout(300);
  const dd = await p.evaluate(() => ((document.querySelector(".o01dd") || {}).innerText || "").replace(/\s+/g, " "));
  say(
    /0 search criteria/.test(dd) && !/\b[1-9]\d* search criteria/.test(dd),
    "R6-3 the need of an empty store has no search, so its line says 0 search criteria (not the 8 of the invented groups)",
    dd.slice(0, 160)
  );
  say(W.errs.length === 0, "R6 no page error (empty store)", W.errs.slice(0, 2));
  await p.close();
});
/* (b) through the wizard: New need, a request of the copy, Next to the end, Create; then the list */
await blk(async () => {
  const W = await world({ emptyStore: true, view: "o01-newneed" }),
    p = W.p;
  await p.click('[data-s-req="0"]', { timeout: 3000 });
  await p.waitForTimeout(900);
  for (let i = 0; i < 6 && !(await p.evaluate(() => !!document.querySelector(".o01nn-hero"))); i++) {
    await p.click("[data-s-next]", { timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(700);
  }
  const made = await p.evaluate(() => window.moonshine.O01X.needs.length);
  await p.evaluate(() => window.moonshine.APP.go("o01-needs"));
  await p.waitForTimeout(900);
  const c = await p.evaluate(() => {
      const a = document.querySelector(".o01nc");
      return a ? a.innerText.replace(/\s+/g, " ") : "";
    }),
    st = await needState(p);
  say(
    made === 1 &&
      /Sourced 0 Selected 0 Contacted 0 Replied 0 Interview 0 Submitted 0/.test(c) &&
      !BADWORD.test(c) &&
      TPLKEYS.every(k => st.keys.includes(k)),
    "R6-1b the same through the wizard (New need, a request of the copy, Create): six figures read 0, no 'undefined', every key of the template",
    { made, card: c.slice(0, 160), missing: TPLKEYS.filter(k => !st.keys.includes(k)) }
  );
  say(W.errs.length === 0, "R6 no page error (wizard, empty store)", W.errs.slice(0, 2));
  await p.close();
});
await blk(async () => {
  const W = await world(),
    p = W.p;
  const l = await p.evaluate(() => ({
    t: [...document.querySelectorAll("[data-s-bgrow] b")].map(e => e.innerText),
    c: (document.querySelector("[data-s-bgcount]") || {}).innerText
  }));
  await p.evaluate(() => window.moonshine.APP.go("o01-newneed"));
  await p.waitForTimeout(1500);
  const w = await p.evaluate(() => ({
    t: [...document.querySelectorAll(".o01nn-rq b")].map(e => e.innerText),
    c: (() => {
      const h = [...document.querySelectorAll(".o01nn h3")].find(x => /Open requests in the CRM/.test(x.innerText));
      return h ? h.parentElement.querySelector(".cntb").innerText : "";
    })()
  }));
  say(
    !w.t.includes("Request title 3") &&
      !l.t.includes("Request title 3") &&
      w.c === l.c &&
      w.c === "24" &&
      w.t.length === 20 &&
      JSON.stringify(w.t) === JSON.stringify(l.t),
    "the Needs list and New need leave out the request that is a need already: same 20 first lines, same count 24",
    { needs: { c: l.c, n: l.t.length }, wiz: { c: w.c, n: w.t.length, has3: w.t.includes("Request title 3") } }
  );
  await p.close();
});
/* Create the need */
await blk(async () => {
  const W = await world(),
    p = W.p;
  await p.click('[data-s-bgnew="0"]');
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => ({
    view: (document.querySelector("#view .scr") || {}).className || "",
    h1: (document.querySelector(".o01nh h1") || {}).innerText || "",
    sub: (document.querySelector(".o01nh .tt small") || {}).innerText || "",
    job: (document.querySelector('[data-tp="brief"] .ned-job') || {}).innerText || "",
    client: ((document.querySelector("[data-s-client]") || {}).innerText || "").replace(/\s+/g, " "),
    boId: window.moonshine.O01X.open.boId
  }));
  say(
    /v-o01-need(\s|$)/.test(r.view) &&
      r.h1 === "Request title 0" &&
      /Invented client A/.test(r.client) &&
      /Rail projects/.test(r.client + r.sub) &&
      /Invented text of request 0\./.test(r.job) &&
      r.boId === "opportunity:100" &&
      W.one.join() === "opportunity:100",
    "Create the need opens the need with the client, the team and the text of the one-request answer",
    { ...r, one: W.one }
  );
  say(W.live.length === 0, "Create the need made no call to CRM live", W.live);
  await p.goto(BASE + "?view=o01-needs&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1500);
  const last = W.reqs[W.reqs.length - 1],
    a = await rows(p);
  say(
    last.exclude &&
      last.exclude.includes("opportunity:100") &&
      last.exclude.includes("opportunity:103") &&
      !a.rows.some(x => x.t === "Request title 0"),
    "back in the list the new need's request is excluded too (exclude holds both CRM numbers) and shows no more",
    { exclude: last.exclude, first: a.rows[0] && a.rows[0].t }
  );
  say(W.errs.length === 0, "no page error (create)", W.errs.slice(0, 2));
  await p.close();
});
/* the copy is empty */
await blk(async () => {
  const W = await world({ empty: true }),
    p = W.p,
    a = await rows(p);
  say(
    a.off === "The CRM copy is empty. Run the first import from the clients page." &&
      a.rows.length === 0 &&
      W.live.length === 0,
    "an empty copy: one quiet line, nothing asked from the CRM live",
    { off: a.off, live: W.live }
  );
  say(W.errs.length === 0, "no page error (empty copy)", W.errs.slice(0, 2));
  await p.close();
});
/* Use on an empty need */
await blk(async () => {
  const W = await world({ view: "o01-need" }),
    p = W.p;
  await p.evaluate(() => {
    const X = window.moonshine.O01X,
      K = window.moonshine.APP,
      t = X.needs[0],
      z = {};
    Object.keys(t).forEach(k => {
      const v = t[k];
      z[k] = typeof v === "number" ? 0 : typeof v === "boolean" ? false : Array.isArray(v) ? [] : "";
    });
    const nn = Object.assign(z, {
      need: "Untitled need",
      client: "",
      state: "running",
      mine: true,
      i: X.needs.length,
      g: 9,
      tone: "soft",
      col: "#aab2bd",
      own: []
    });
    X.needs.push(nn);
    X.open = nn;
    X.ui.open = nn.i;
    K.go("o01-need");
  });
  await p.waitForTimeout(1200);
  const l = await p.evaluate(() => [...document.querySelectorAll("[data-s-rq] b")].map(e => e.innerText));
  await p.click("[data-s-use] >> nth=1");
  await p.waitForTimeout(1200);
  const r = await p.evaluate(() => ({
    h1: document.querySelector(".o01nh h1").innerText,
    job: (document.querySelector('[data-tp="brief"] .ned-job') || {}).innerText || ""
  }));
  say(
    l.length === 3 &&
      l[0] === "Request title 0" &&
      r.h1 === "Request title 1" &&
      /Invented text of request 1\./.test(r.job) &&
      W.one.filter(x => x !== "opportunity:103").join() === "opportunity:101" &&
      W.one.filter(x => x === "opportunity:103").length <= 1 &&
      W.live.length === 0,
    "Use on an empty need: the three requests come from the copy, the text from the one-request answer (one read), nothing from CRM live",
    { l, ...r, one: W.one, live: W.live }
  );
  say(W.errs.length === 0, "no page error (use)", W.errs.slice(0, 2));
  await p.close();
});
/* ---- need-card: the Job of a need made from a request says where its text comes from, or that CRM holds none. The request's answer is faked
   here: text null (the online copy: 647 of 995 requests hold no text), textFrom "criteria" (the request's second text field) and textFrom "description". ---- */
const job = p =>
  p.evaluate(() => {
    const b = document.querySelector('[data-tp="brief"] .ned-b:has(.ned-job)');
    if (!b) return null;
    const t = b.querySelector(".ned-job"),
      notes = [...b.querySelectorAll("[data-ned-bnote]")].filter(x => !x.hidden),
      way = b.querySelector(".ned-quiet:not([hidden]),.ned-starts"),
      q = document.querySelector(".ned-quiet") || way,
      cs = e => (e ? getComputedStyle(e) : null);
    return {
      text: (t.innerText || "").trim(),
      notes: notes.map(x => x.innerText.trim()),
      above: notes[0] && way ? !!(notes[0].compareDocumentPosition(way) & 4) : null,
      under: notes[0] ? !!(t.compareDocumentPosition(notes[0]) & 4) : null,
      way: way ? way.className : "",
      color: notes[0] ? cs(notes[0]).color : "",
      qcolor: q ? cs(q).color : "",
      size: notes[0] ? parseFloat(cs(notes[0]).fontSize) : 0,
      box: notes[0] ? cs(notes[0]).borderStyle + "|" + cs(notes[0]).backgroundColor : ""
    };
  });
const SHOTS = process.env.OUT || "";
const jshot = async (p, f) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: path.join(SHOTS, f) });
};
const CRIT = "Invented criteria text: five years on rail sites, a crane licence, Dutch and French.";
await blk(async () => {
  const W = await world({ det: { "opportunity:100": { text: null, textFrom: null } } }),
    p = W.p;
  await p.click('[data-s-bgnew="0"]');
  await p.waitForTimeout(1500);
  const j = await job(p);
  say(
    !!j &&
      j.text === "" &&
      j.notes.length === 1 &&
      j.notes[0] === "The CRM holds no description for this request." &&
      j.above === true &&
      j.color === j.qcolor &&
      j.size <= 13 &&
      /none\|rgba\(0, 0, 0, 0\)/.test(j.box),
    "J1 a need made from a request whose text is null: the Job shows the muted line 'the CRM holds no description for this request.' above the usual ways to write one (no box)",
    j
  );
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(300);
    await jshot(p, `job-none-${w}.png`);
  }
  await p.click('[data-tp="brief"] .ned-job');
  await p.keyboard.type("Invented typed job.");
  await p.waitForTimeout(250);
  const j2 = await job(p);
  say(!!j2 && j2.notes.length === 0, "J1 typing a text in the Job hides the line about CRM", j2);
  say(W.errs.length === 0 && W.live.length === 0, "J1 no page error, nothing from CRM live", {
    errs: W.errs.slice(0, 2),
    live: W.live
  });
  await p.close();
});
await blk(async () => {
  const W = await world({ det: { "opportunity:100": { text: CRIT, textFrom: "criteria" } } }),
    p = W.p;
  await p.click('[data-s-bgnew="0"]');
  await p.waitForTimeout(1500);
  const j = await job(p);
  say(
    !!j &&
      j.text === CRIT &&
      j.notes.length === 1 &&
      j.notes[0] === "From the request's criteria field in the CRM" &&
      j.under === true &&
      j.size <= 13 &&
      /none\|rgba\(0, 0, 0, 0\)/.test(j.box),
    "J2 a request whose textFrom is 'criteria' fills the Job with that text and shows under it the small muted note 'From the request's criteria field in the CRM'",
    j
  );
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(300);
    await jshot(p, `job-criteria-${w}.png`);
  }
  say(W.errs.length === 0, "J2 no page error", W.errs.slice(0, 2));
  await p.close();
});
await blk(async () => {
  const W = await world({ det: { "opportunity:100": { textFrom: "description" } } }),
    p = W.p;
  await p.click('[data-s-bgnew="0"]');
  await p.waitForTimeout(1500);
  const j = await job(p);
  say(
    !!j && /^Invented text of request 0\./.test(j.text) && j.notes.length === 0,
    "J3 a request whose textFrom is 'description': its text in the Job, no note",
    j
  );
  await p.evaluate(() => {
    const X = window.moonshine.O01X,
      i = X.needs.findIndex(x => x.need === "Moonshine welder");
    X.open = X.needs[i];
    X.ui.open = i;
    window.moonshine.APP.go("o01-need");
  });
  await p.waitForTimeout(1300);
  const a = await job(p);
  say(
    !!a && a.notes.length === 0 && /ned-starts/.test(a.way),
    "J4 a need not made from a request: the Job is unchanged (the three ways to start, no line about CRM)",
    a
  );
  await jshot(p, "job-app-need-1440.png");
  say(W.errs.length === 0, "J3 no page error", W.errs.slice(0, 2));
  await p.close();
});
await blk(async () => {
  const W = await world({ view: "o01-need", det: { "opportunity:101": { text: null, textFrom: null } } }),
    p = W.p;
  await p.evaluate(() => {
    const X = window.moonshine.O01X,
      K = window.moonshine.APP,
      t = X.needs[0],
      z = {};
    Object.keys(t).forEach(k => {
      const v = t[k];
      z[k] = typeof v === "number" ? 0 : typeof v === "boolean" ? false : Array.isArray(v) ? [] : "";
    });
    const nn = Object.assign(z, {
      need: "Untitled need",
      client: "",
      state: "running",
      mine: true,
      i: X.needs.length,
      g: 9,
      tone: "soft",
      col: "#aab2bd",
      own: []
    });
    X.needs.push(nn);
    X.open = nn;
    X.ui.open = nn.i;
    K.go("o01-need");
  });
  await p.waitForTimeout(1200);
  await p.click("[data-s-use] >> nth=1");
  await p.waitForTimeout(1300);
  const j = await job(p);
  say(
    !!j &&
      j.text === "" &&
      j.notes.length === 1 &&
      j.notes[0] === "The CRM holds no description for this request." &&
      j.above === true,
    "J5 Use on an empty need, the request holds no text: once the copy answers, the Job shows the line about CRM",
    j
  );
  say(W.errs.length === 0, "J5 no page error", W.errs.slice(0, 2));
  await p.close();
});
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
