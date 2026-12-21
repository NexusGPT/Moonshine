// TWO pages (two tabs of one browser) on ONE store that this test answers inside the
// page: GET /api/v3/state gives every document with its version ("at"); PUT /api/v3/state/<key> with a base that is not the current
// version is answered 409 with { current: { value, at } }, as store.js expects; else the document is kept and gets a new version.
// Two fronts: APP_BASE or SAMPLE_BASE (sample mode) and APP_REAL or REAL_BASE (real mode). Every address carries nopdl=1; a request to a host that
// is not localhost is aborted; any other /api route is answered 404 and listed. Invented needs only ("Invented Need Alpha" ... "Invented Need Epsilon",
// clients "Invented Client One" and "Invented Client Two"). OUT=<folder> writes the pictures. SIZES, MODES narrow a run.
// A name of a person never goes to the log: the name in a close record is printed as <by>.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const SAMPLE = process.env.APP_BASE || process.env.SAMPLE_BASE || "http://localhost:5288/app/ui/index.html",
  REALB = process.env.APP_REAL || process.env.REAL_BASE || "http://localhost:5289/app/ui/index.html";
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number)),
  MODES = (process.env.MODES || "sample,real").split(",");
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
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(3) +
      " " +
      l +
      (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600))
  );
};
const BASEN = {
  clientTeam: "Invented team",
  closes: "11 December",
  col: "",
  contacted: 2,
  domain: "",
  found: 9,
  g: 0,
  interview: 0,
  kept: 4,
  last_run: "today 07:00",
  mine: true,
  new: 0,
  own: [],
  replied: 1,
  state: "running",
  submitted: 0,
  team: "",
  tone: "soft",
  week: 0,
  started: true
};
const DELTA_CLOSED = {
  outcome: "cancelled",
  label: "Cancelled by the client",
  note: "",
  day: "2026-12-01",
  at: "2026-12-01T09:30:00.000Z",
  by: "Invented Closer",
  was: "running"
};
const MINE = [
  { need: "Invented Need Alpha", client: "Invented Client One" },
  { need: "Invented Need Beta", client: "Invented Client One" },
  { need: "Invented Need Gamma", client: "Invented Client Two" },
  { need: "Invented Need Delta", client: "Invented Client Two", state: "closed", closed: DELTA_CLOSED },
  { need: "Invented Need Epsilon", client: "Invented Client Two" }
];
const cardOf = nm => `#view article.o01nc:has(.tt b:text-is("${nm}"))`;
const sideOf = nm => `.side .o01cl-n:has(.t:text-is("${nm}"))`;
/* ONE store for both pages: documents and versions */
function store() {
  return { docs: {}, at: {}, k: 0, puts: [], c409: [] };
}
async function page(ctx, DB, mode, base, w, h, bag) {
  const p = await ctx.newPage();
  await p.setViewportSize({ width: w, height: h });
  p.setDefaultTimeout(5000);
  p.on("pageerror", e => bag.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      bag.outside.push(new URL(r.request().url()).hostname);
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
      if (/crm/i.test(pa) && pa !== "/api/v3/crm") {
        bag.live.push(q.method() + " " + pa);
        return J(503, { error: { code: "unavailable", message: "no CRM in this test" } });
      }
      if (pa === "/api/v3/crm")
        return mode === "real"
          ? J(200, { mode: "real", available: false, reason: "no CRM in this test" })
          : J(404, { error: { code: "not-found", message: "sample mode in this test" } });
      if (pa === "/api/v3/boot")
        return J(404, { error: { code: "not-found", message: "the store of this test answers on the state route" } });
      if (pa === "/api/v3/state" && q.method() === "GET") {
        const skip = (U.searchParams.get("skip") || "").split(",").filter(Boolean),
          ks = Object.keys(DB.docs).filter(k => !skip.some(x => k.startsWith(x)));
        return J(200, {
          docs: Object.fromEntries(ks.map(k => [k, DB.docs[k]])),
          at: Object.fromEntries(ks.map(k => [k, DB.at[k]])),
          me: { userId: "u-test", email: "person3@example.test" }
        });
      }
      if (pa.startsWith("/api/v3/state/")) {
        const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          let body = {};
          try {
            body = JSON.parse(q.postData() || "{}");
          } catch (e) {
            return J(400, { error: { code: "bad", message: "not JSON" } });
          }
          if (k in DB.docs && body.base !== DB.at[k]) {
            DB.c409.push(k);
            return J(409, {
              error: { code: "conflict", message: "a newer version" },
              current: { value: DB.docs[k], at: DB.at[k] }
            });
          }
          DB.docs[k] = body.value;
          DB.at[k] = "v" + ++DB.k;
          DB.puts.push(k);
          return J(200, { ok: true, key: k, at: DB.at[k] });
        }
        return k in DB.docs
          ? J(200, { key: k, value: DB.docs[k], at: DB.at[k] })
          : J(404, { error: { code: "not-found", message: "no document" } });
      }
      if (pa === "/api/v3/copy/requests") return J(200, { mode, available: true, requests: [], total: 0 });
      if (pa === "/api/v3/people-search/run/stop" && q.method() === "POST") return J(200, { ok: true });
      bag.other.push(q.method() + " " + pa);
      return J(404, { error: { code: "not-found", message: "not answered in this test" } });
    }
  );
  return p;
}
const go = async (p, base, view) => {
  await p.goto(base + `?view=${view}&nopdl=1&chrome=0`, { waitUntil: "load" });
  await p.waitForTimeout(1300);
};
const flush = p =>
  p.evaluate(() =>
    window.moonshine.AppStore && window.moonshine.AppStore.flush ? window.moonshine.AppStore.flush() : null
  );
const needOf = (p, nm) =>
  p.evaluate(nm => {
    const x = window.moonshine.O01X.needs.find(v => v && v.need === nm);
    return x ? { state: x.state, closed: x.closed === undefined ? "(none)" : x.closed, closes: x.closes } : null;
  }, nm);
const dbNeed = (DB, nm) => {
  const L = (DB.docs["x.needs"] || {}).d;
  const x = Array.isArray(L) ? L.find(v => v && v.need === nm) : null;
  return x ? { state: x.state, closed: x.closed === undefined ? "(none)" : x.closed, closes: x.closes } : null;
};
const whole = DB => {
  const L = (DB.docs["x.needs"] || {}).d || [];
  return L.filter(Boolean)
    .filter(x => (x.state === "closed") !== !!(x.closed && typeof x.closed === "object"))
    .map(x => ({ need: x.need, state: x.state, closed: !!x.closed }));
};
const hide = (o, by) =>
  JSON.parse(
    JSON.stringify(o === undefined ? null : o)
      .split(by || "\u0000")
      .join("<by>")
  );
const toastTxt = p =>
  p.evaluate(() => {
    const t = document.getElementById("toast");
    return t && t.classList.contains("on") ? (t.querySelector("span") || t).innerText.trim() : null;
  });
const hhmm = (p, iso) =>
  p.evaluate(iso => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }, iso);
const tabs = p =>
  p.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("#view .o01tl .tabs .tab")].map(t => [
        t.dataset.sTab,
        +((t.querySelector(".cnt") || {}).innerText || -1)
      ])
    )
  );
const menuItems = p =>
  p.evaluate(() => {
    const m = document.querySelector(".o01nx-menu, [data-nx-menu]");
    return m ? [...m.querySelectorAll("button")].map(x => x.innerText.trim()) : null;
  });
const dots = async (p, nm, item) => {
  await p.hover(cardOf(nm));
  await p.click(`${cardOf(nm)} [data-nx-dots]`);
  await p.waitForTimeout(250);
  await p.click(`[data-nx-menu] button:has-text("${item}"), .o01nx-menu button:has-text("${item}")`);
  await p.waitForTimeout(450);
};
const closeA = async (p, nm, label) => {
  await dots(p, nm, "Close the need");
  await p.click(`.o01nx-ov label:has-text("${label}")`);
  await p.waitForTimeout(120);
  await p.click(".o01nx-ov [data-nx-ok]");
  await p.waitForTimeout(800);
};
const toNeeds = async p => {
  await p.click('.side .nav .ni[data-go="o01-needs"]');
  await p.waitForTimeout(600);
  await p.click('[data-s-view="cards"]').catch(() => {});
  await p.click('[data-s-tab="open"]').catch(() => {});
  await p.waitForTimeout(300);
};
async function blk(name, f) {
  try {
    await f();
  } catch (e) {
    say(false, name + ": the block stopped", String(e).split("\n")[0].slice(0, 220));
  }
}

for (const mode of MODES)
  for (const [w, h] of SIZES) {
    const Z = `${mode} ${w}x${h}`,
      base = mode === "real" ? REALB : SAMPLE,
      DB = store(),
      bag = { errs: [], live: [], outside: [], other: [] };
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    const A = await page(ctx, DB, mode, base, w, h, bag);
    await go(A, base, "o01-home");
    await A.evaluate(
      async ns => {
        const X = window.moonshine.O01X;
        ns.forEach(x => X.needs.push({ ...x, i: X.needs.length }));
        X.save("needs");
        await window.moonshine.AppStore.flush();
      },
      MINE.map(x => ({ ...BASEN, ...x }))
    );
    await go(A, base, "o01-needs");
    await A.click('[data-s-view="cards"]').catch(() => {});
    const B = await page(ctx, DB, mode, base, w, h, bag);
    await go(B, base, "o01-needs");
    await B.click('[data-s-view="cards"]').catch(() => {});
    await B.waitForTimeout(300);
    say(
      !!(await needOf(B, "Invented Need Alpha")) && ((await needOf(B, "Invented Need Delta")) || {}).state === "closed",
      `${Z} setup: both tabs read the five invented needs from one store (Delta stored closed)`,
      { A: !!(await needOf(A, "Invented Need Alpha")), B: await needOf(B, "Invented Need Alpha") }
    );

    await blk(`${Z} T1 T2 A closes, B pauses (Needs page)`, async () => {
      await closeA(A, "Invented Need Alpha", "No longer a priority");
      await flush(A);
      const a0 = dbNeed(DB, "Invented Need Alpha"),
        by = a0 && a0.closed && a0.closed.by,
        sb0 = await B.locator(sideOf("Invented Need Alpha")).count(),
        t0 = await tabs(B);
      say(
        !!a0 && a0.state === "closed" && a0.closed.outcome === "priority",
        `T1 ${Z} tab A closes Alpha: the store holds it closed`,
        hide(a0, by)
      );
      const c0 = DB.c409.length;
      await dots(B, "Invented Need Alpha", "Pause the searches");
      await flush(B);
      await B.waitForTimeout(500);
      const a1 = dbNeed(DB, "Invented Need Alpha"),
        sameRec = !!a1 && JSON.stringify(a1.closed) === JSON.stringify(a0.closed);
      say(DB.c409.length > c0, `T1 ${Z} B's save meets the newer version (409) and merges`, {
        conflicts: DB.c409.slice(c0)
      });
      say(
        !!a1 && a1.state === "closed" && sameRec,
        `T1 ${Z} after B pauses Alpha, the store holds Alpha closed with A's record`,
        hide(a1, by)
      );
      say(
        whole(DB).length === 0,
        `T1 ${Z} no stored need is paused or running with a closed record, or closed without one`,
        hide(whole(DB), by)
      );
      const want = `Invented Need Alpha was closed by ${by} at ${await hhmm(B, a0 && a0.closed && a0.closed.at)}. Your change was not kept.`,
        tt = await toastTxt(B);
      say(
        tt === want,
        `T2 ${Z} tab B is told in the app's toast: "<need> was closed by <who> at <time>. Your change was not kept."`,
        hide({ got: tt, want }, by)
      );
      if (OUT) await B.screenshot({ path: path.join(OUT, `${mode}-${w}x${h}-B-lost-needs.png`) });
      const bn = await needOf(B, "Invented Need Alpha"),
        t1 = await tabs(B);
      say(
        !!bn &&
          bn.state === "closed" &&
          (await B.locator(cardOf("Invented Need Alpha")).count()) === 0 &&
          t1.open === t0.open - 1 &&
          t1.closed === t0.closed + 1,
        `T2 ${Z} tab B draws Alpha as closed at once: it leaves B's Open tab, Open and Closed counts follow`,
        { need: hide(bn && bn.state), t0, t1 }
      );
      say(
        sb0 === 1 && (await B.locator(sideOf("Invented Need Alpha")).count()) === 0,
        `T2 ${Z} tab B's side bar drops Alpha at once`,
        { before: sb0, after: await B.locator(sideOf("Invented Need Alpha")).count() }
      );
    });

    await blk(`${Z} T1 T2 A closes, B pauses (the need's own page)`, async () => {
      await B.evaluate(() =>
        window.moonshine.O01NEED.open(
          window.moonshine.O01NEED.key(window.moonshine.O01X.needs.find(x => x && x.need === "Invented Need Beta"))
        )
      );
      await B.waitForTimeout(1200);
      await closeA(A, "Invented Need Beta", "Filled by someone else");
      await flush(A);
      const a0 = dbNeed(DB, "Invented Need Beta"),
        by = a0 && a0.closed && a0.closed.by;
      await B.click('#view .o01nh [data-s-nst="paused"]');
      await B.waitForTimeout(200);
      await flush(B);
      await B.waitForTimeout(600);
      const a1 = dbNeed(DB, "Invented Need Beta");
      say(
        !!a1 &&
          a1.state === "closed" &&
          JSON.stringify(a1.closed) === JSON.stringify(a0.closed) &&
          whole(DB).length === 0,
        `T1 ${Z} B pauses Beta from its page after A closed it: the store keeps Beta closed with A's record`,
        hide(a1, by)
      );
      const want = `Invented Need Beta was closed by ${by} at ${await hhmm(B, a0 && a0.closed && a0.closed.at)}. Your change was not kept.`,
        tt = await toastTxt(B);
      say(tt === want, `T2 ${Z} tab B, on the need's page, is told in the toast`, hide({ got: tt, want }, by));
      const H = await B.evaluate(() => {
        const h = document.querySelector("#view .o01nh");
        return h
          ? {
              reopen: [...h.querySelectorAll("button")].some(x => x.innerText.trim() === "Reopen"),
              close: [...h.querySelectorAll("button")].some(x => x.innerText.trim() === "Close need"),
              pause: !!h.querySelector("[data-s-nst]"),
              page: /v-o01-need(\s|$)/.test(document.querySelector("#view .scr").className)
            }
          : null;
      });
      say(
        !!H && H.page && H.reopen && !H.close && !H.pause,
        `T2 ${Z} tab B's need page draws Beta closed at once: Reopen in the header, no Close need, no pause`,
        H
      );
      if (OUT) await B.screenshot({ path: path.join(OUT, `${mode}-${w}x${h}-B-lost-needpage.png`) });
    });

    await blk(`${Z} T4 A closes, B writes a note and changes other fields`, async () => {
      await toNeeds(B);
      await B.evaluate(() =>
        window.moonshine.O01NEED.open(
          window.moonshine.O01NEED.key(window.moonshine.O01X.needs.find(x => x && x.need === "Invented Need Gamma"))
        )
      );
      await B.waitForTimeout(1200);
      await closeA(A, "Invented Need Gamma", "Cancelled by the client");
      await flush(A);
      const a0 = dbNeed(DB, "Invented Need Gamma"),
        by = a0 && a0.closed && a0.closed.by;
      await B.click('#view .o01nt-tabs [data-s-tab="notes"]');
      await B.waitForTimeout(500);
      await B.fill("#view [data-s-notein]", "Invented note from tab B.");
      await B.click("#view [data-s-noteadd]");
      await B.waitForTimeout(500);
      await flush(B);
      const noted = Object.entries(DB.docs).some(
        ([k, v]) => k.startsWith("needdoc.") && JSON.stringify(v).includes("Invented note from tab B.")
      );
      say(noted, `T4 ${Z} B's note on Gamma is kept in the store (its own document)`, {
        needdocs: Object.keys(DB.docs).filter(k => k.startsWith("needdoc."))
      });
      await toNeeds(B);
      /* a field of the same need in the needs document (no button writes it from this page: set through the page's data, then saved by the click below) */
      await B.evaluate(() => {
        const n = window.moonshine.O01X.needs.find(x => x && x.need === "Invented Need Gamma");
        n.closes = "Invented 20 December";
      });
      const tt0 = await toastTxt(B);
      await dots(B, "Invented Need Epsilon", "Pause the searches");
      await flush(B);
      await B.waitForTimeout(500);
      const g = dbNeed(DB, "Invented Need Gamma"),
        e = dbNeed(DB, "Invented Need Epsilon"),
        tt = await toastTxt(B);
      say(
        !!g &&
          g.state === "closed" &&
          JSON.stringify(g.closed) === JSON.stringify(a0.closed) &&
          g.closes === "Invented 20 December",
        `T4 ${Z} Gamma stays closed with A's record, and B's change of another field of Gamma (closes) is kept`,
        hide(g, by)
      );
      say(!!e && e.state === "paused", `T4 ${Z} B's pause of another need (Epsilon) is kept`, e);
      say(
        !/Your change was not kept/.test(tt || ""),
        `T2 T4 ${Z} B lost nothing on Gamma: no "not kept" message`,
        hide({ before: tt0, after: tt }, by)
      );
      say(
        (await B.locator(cardOf("Invented Need Gamma")).count()) === 0 &&
          ((await needOf(B, "Invented Need Gamma")) || {}).state === "closed",
        `T2 ${Z} tab B draws Gamma closed at once (it leaves B's Open tab)`,
        { card: await B.locator(cardOf("Invented Need Gamma")).count() }
      );
    });

    await blk(`${Z} T3 A reopens, B acts`, async () => {
      await toNeeds(B);
      await A.click('[data-s-tab="closed"]');
      await A.waitForTimeout(350);
      await A.click(`${cardOf("Invented Need Delta")} button:has-text("Reopen")`);
      await A.waitForTimeout(600);
      await flush(A);
      const d0 = dbNeed(DB, "Invented Need Delta");
      say(
        !!d0 && d0.state === "running" && d0.closed === "(none)",
        `T3 ${Z} tab A reopens Delta: the store holds it open, no closed record`,
        d0
      );
      await B.click('[data-s-tab="closed"]');
      await B.waitForTimeout(350);
      const shows = await B.locator(cardOf("Invented Need Delta")).count();
      let m = null;
      if (shows) {
        await B.hover(cardOf("Invented Need Delta"));
        await B.click(`${cardOf("Invented Need Delta")} [data-nx-dots]`);
        await B.waitForTimeout(250);
        m = await menuItems(B);
        await B.keyboard.press("Escape");
        await B.waitForTimeout(150);
      }
      say(
        shows === 1 && JSON.stringify(m) === JSON.stringify(["Open the need", "Reopen"]),
        `T3 ${Z} tab B still shows Delta closed; what B can do on it: Open the need, Reopen (no Close, no Pause)`,
        { shows, menu: m }
      );
      await B.click('[data-s-tab="open"]');
      await B.waitForTimeout(300);
      await dots(B, "Invented Need Epsilon", "Resume the searches");
      await flush(B);
      await B.waitForTimeout(500);
      const d1 = dbNeed(DB, "Invented Need Delta"),
        e1 = dbNeed(DB, "Invented Need Epsilon");
      say(
        !!d1 && d1.state === "running" && d1.closed === "(none)" && !!e1 && e1.state === "running",
        `T3 ${Z} a save from B (which shows Delta closed) does not close Delta again; B's resume of Epsilon is kept`,
        { delta: d1, epsilon: e1 && e1.state }
      );
      say(
        (await B.locator(cardOf("Invented Need Delta")).count()) === 1 &&
          ((await needOf(B, "Invented Need Delta")) || {}).state === "running",
        `T3 ${Z} tab B draws Delta open at once after its save`,
        { card: await B.locator(cardOf("Invented Need Delta")).count(), need: await needOf(B, "Invented Need Delta") }
      );
      await B.click('[data-s-tab="closed"]');
      await B.waitForTimeout(300);
      say(
        (await B.locator(cardOf("Invented Need Delta")).count()) === 0,
        `T3 ${Z} Delta is no longer under B's Closed tab`,
        await B.locator(cardOf("Invented Need Delta")).count()
      );
    });

    say(
      whole(DB).length === 0,
      `T1 ${Z} at the end: no stored need is paused or running with a closed record, or closed without one`,
      whole(DB)
    );
    say(bag.live.length === 0 && bag.outside.length === 0, `${Z} no call to CRM and none outside`, {
      crm: bag.live,
      outside: bag.outside
    });
    say(bag.errs.length === 0, `${Z} no page error`, bag.errs.slice(0, 3));
    if (bag.other.length)
      console.log(`INFO ${Z} other /api routes answered 404 by the test: ${[...new Set(bag.other)].join(", ")}`);
    await ctx.close();
  }
clearTimeout(kill);
await b.close();
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
