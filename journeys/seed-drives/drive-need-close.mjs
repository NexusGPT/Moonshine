// Two fronts: APP_BASE (sample mode, default http://localhost:5288) and APP_REAL (real mode, default http://localhost:5289). Every route under /api
// is answered by this test from memory (the store, the mode question, the copy of CRM); a request to a host that is not localhost is aborted;
// any other /api route is answered 404 and listed. Invented needs only: "Invented Need Alpha", "Invented Need Beta" (client "Invented Client One")
// and "Invented Need Gamma" (client "Invented Client Two"). Every address carries nopdl=1. OUT=<folder> writes the pictures. SIZES, MODES narrow a run.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const SAMPLE = process.env.APP_BASE || "http://localhost:5288/app/ui/index.html",
  REALB = process.env.APP_REAL || "http://localhost:5289/app/ui/index.html";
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
      (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500))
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
const MINE = [
  { need: "Invented Need Alpha", client: "Invented Client One" },
  { need: "Invented Need Beta", client: "Invented Client One" },
  { need: "Invented Need Gamma", client: "Invented Client Two" }
];
async function world(mode, w, h, db) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(5000);
  const W = {
    p,
    mode,
    base: mode === "real" ? REALB : SAMPLE,
    errs: [],
    live: [],
    writes: [],
    outside: [],
    other: [],
    db: db || {},
    puts: [],
    stops: []
  };
  p.on("pageerror", e => W.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      W.outside.push(new URL(r.request().url()).hostname);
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
      /* the views the CRM connector offers are read from the app's own server (server/app/routes/v3/crm-views.mjs), no CRM call: answered with none */
      if (pa === "/api/v3/crm/views" && q.method() === "GET") return J(200, { views: [] });
      if (/crm/i.test(pa) && pa !== "/api/v3/crm") {
        W.live.push(q.method() + " " + pa);
        if (q.method() !== "GET") W.writes.push(q.method() + " " + pa);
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
            W.puts.push(k);
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, key: k, at: "t1" });
        }
        return W.db[k]
          ? J(200, { key: k, value: W.db[k], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document" } });
      }
      if (pa === "/api/v3/copy/requests") return J(200, { mode: mode, available: true, requests: [], total: 0 });
      if (pa === "/api/v3/people-search/run/stop" && q.method() === "POST") {
        try {
          W.stops.push(JSON.parse(q.postData() || "{}").runId);
        } catch (e) {
          W.stops.push("(not JSON)");
        }
        return J(200, { ok: true });
      }
      W.other.push(q.method() + " " + pa);
      return J(404, { error: { code: "not-found", message: "not answered in this test" } });
    }
  );
  await p.goto(W.base + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1200);
  if (!db)
    await p.evaluate(
      async ns => {
        const X = window.moonshine.O01X;
        ns.forEach(x => X.needs.push({ ...x, i: X.needs.length }));
        X.save("needs");
        if (window.moonshine.AppStore && window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
      },
      MINE.map(x => ({ ...BASEN, ...x }))
    );
  return W;
}
const go = async (W, view) => {
  await W.p.goto(W.base + `?view=${view}&nopdl=1&chrome=0`, { waitUntil: "load" });
  await W.p.waitForTimeout(1300);
};
const shot = async (W, f) => {
  if (OUT)
    await W.p.screenshot({
      path: path.join(OUT, `${W.mode}-${W.p.viewportSize().width}x${W.p.viewportSize().height}-${f}.png`)
    });
};
const cardOf = nm => `#view article.o01nc:has(.tt b:text-is("${nm}"))`;
const lineOf = nm => `#view .o01tb.needs a.o01tr:has(.t b:text-is("${nm}"))`;
const sideOf = nm => `.side .o01cl-n:has(.t:text-is("${nm}"))`;
const menuItems = p =>
  p.evaluate(() => {
    const m = document.querySelector(".o01nx-menu, [data-nx-menu]");
    return m
      ? {
          items: [...m.querySelectorAll("button")].map(x => x.innerText.trim()),
          app: m.classList.contains("o01nt-menu") && m.classList.contains("o01nt-pop")
        }
      : null;
  });
const tabs = p =>
  p.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("#view .o01tl .tabs .tab")].map(t => [
        t.dataset.sTab,
        +((t.querySelector(".cnt") || {}).innerText || -1)
      ])
    )
  );
const badge = p =>
  p.evaluate(() => {
    const c = document.querySelector('.side .nav .ni[data-go="o01-needs"] .cnt');
    return c ? +c.innerText : 0;
  });
const needOf = (p, nm) =>
  p.evaluate(nm => {
    const x = window.moonshine.O01X.needs.find(v => v.need === nm);
    return x ? { state: x.state, closed: x.closed === undefined ? "(none)" : x.closed } : null;
  }, nm);
const toastTxt = p =>
  p.evaluate(() => {
    const t = document.getElementById("toast");
    return t && t.classList.contains("on")
      ? { text: (t.querySelector("span") || t).innerText.trim(), undo: !!t.querySelector("[data-nx-undo]") }
      : null;
  });
const popup = p =>
  p.evaluate(() => {
    const o = document.querySelector(".o01ov[data-nx-pop], .o01nx-ov");
    if (!o) return null;
    const bd = getComputedStyle(o, "::backdrop"),
      s = o.querySelector('[role="dialog"]') || o;
    return {
      open: o.matches(":popover-open"),
      blur: bd.backdropFilter || bd.webkitBackdropFilter || "",
      dark: bd.backgroundColor,
      title: ((s.querySelector("h2,h3") || {}).innerText || "").trim(),
      labels: [...s.querySelectorAll(".o01nx-lab")].map(x => x.innerText.trim()),
      radios: [...s.querySelectorAll('input[type="radio"]')].map(r => ({
        t: r.closest("label").innerText.trim(),
        on: r.checked
      })),
      note: !!s.querySelector("textarea"),
      muted: ((s.querySelector("footer small") || {}).innerText || "").trim(),
      buttons: [...s.querySelectorAll("footer .btn")].map(x => ({
        t: x.innerText.trim(),
        off: x.disabled,
        pri: x.classList.contains("pri")
      }))
    };
  });
const today = p =>
  p.evaluate(() => {
    const d = new Date(),
      M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return {
      short: `${d.getDate()} ${M[d.getMonth()]}`,
      iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    };
  });
const opa = async (p, sel) => {
  const l = p.locator(sel).first();
  return (await l.count()) ? l.evaluate(e => +getComputedStyle(e).opacity) : -1;
};
const pillOf = async (p, nm) => {
  const l = p.locator(`${cardOf(nm)} header .pill`).first();
  return (await l.count()) ? l.evaluate(e => ({ t: e.innerText.trim(), muted: e.classList.contains("t-mute") })) : null;
};
async function blk(name, f) {
  try {
    await f();
  } catch (e) {
    say(false, name + ": the block stopped", String(e).split("\n")[0].slice(0, 220));
  }
}
const pick = async (p, label) => {
  await p.click(`.o01nx-ov label:has-text("${label}")`);
  await p.waitForTimeout(120);
};

for (const mode of MODES)
  for (const [w, h] of SIZES) {
    const Z = `${mode} ${w}x${h}`,
      W = await world(mode, w, h),
      p = W.p,
      D = await today(p);
    await blk(`${Z} C2 cards`, async () => {
      await go(W, "o01-needs");
      await p.click('[data-s-view="cards"]').catch(() => {});
      await p.waitForTimeout(300);
      const t0 = await tabs(p);
      W.t0 = t0;
      await p.hover(cardOf("Invented Need Beta"));
      await p.waitForTimeout(250);
      const hid = await opa(p, `${cardOf("Invented Need Alpha")} [data-nx-dots]`);
      await p.hover(cardOf("Invented Need Alpha"));
      await p.waitForTimeout(250);
      const sh = await opa(p, `${cardOf("Invented Need Alpha")} [data-nx-dots]`),
        pos = await p
          .locator(cardOf("Invented Need Alpha"))
          .first()
          .evaluate(c => {
            const d = c && c.querySelector("[data-nx-dots]"),
              pl = c && c.querySelector("header .pill");
            if (!d) return null;
            const a = d.getBoundingClientRect(),
              r = c.getBoundingClientRect(),
              q = pl.getBoundingClientRect();
            return {
              right: Math.round(r.right - a.right),
              top: Math.round(a.top - r.top),
              afterPill: a.left >= q.right
            };
          })
          .catch(() => null);
      say(
        hid === 0 && sh === 1 && pos && pos.right <= 20 && pos.top <= 24 && pos.afterPill,
        `C2 ${Z} the three dots show at the top right of a card on hover only`,
        { hidden: hid, shown: sh, pos }
      );
      await p.keyboard.press("Shift");
      await p
        .locator(`${cardOf("Invented Need Beta")} [data-nx-dots]`)
        .first()
        .evaluate(e => e.focus());
      await p.mouse.move(5, h - 5);
      await p.waitForTimeout(250);
      say(
        (await opa(p, `${cardOf("Invented Need Beta")} [data-nx-dots]`)) === 1,
        `C2 ${Z} the three dots show on keyboard focus`,
        await opa(p, `${cardOf("Invented Need Beta")} [data-nx-dots]`)
      );
      await p.hover(cardOf("Invented Need Alpha"));
      await p.click(`${cardOf("Invented Need Alpha")} [data-nx-dots]`);
      await p.waitForTimeout(250);
      const m = await menuItems(p);
      say(
        !!m &&
          m.app &&
          JSON.stringify(m.items) === JSON.stringify(["Open the need", "Pause the searches", "Close the need…"]) &&
          /v-o01-needs/.test(await p.evaluate(() => document.querySelector("#view .scr").className)),
        `C2 ${Z} its menu: Open the need, Pause the searches, Close the need… (the app's menu); the page stays`,
        m
      );
      await shot(W, "1-card-menu");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(200);
      say(!(await menuItems(p)), `C2 ${Z} Escape closes the menu`, await menuItems(p));
      await p.hover(cardOf("Invented Need Alpha"));
      await p.click(`${cardOf("Invented Need Alpha")} [data-nx-dots]`);
      await p.click('[data-nx-menu] button:has-text("Pause the searches")');
      await p.waitForTimeout(350);
      const ps = ((await pillOf(p, "Invented Need Alpha")) || {}).t;
      await p.hover(cardOf("Invented Need Alpha"));
      await p.click(`${cardOf("Invented Need Alpha")} [data-nx-dots]`);
      await p.waitForTimeout(200);
      const m2 = await menuItems(p);
      await p.click('[data-nx-menu] button:has-text("Resume the searches")').catch(() => {});
      await p.waitForTimeout(350);
      say(
        /Paused/.test(ps || "") &&
          m2 &&
          m2.items[1] === "Resume the searches" &&
          (await needOf(p, "Invented Need Alpha")).state === "running",
        `C2 ${Z} Pause the searches pauses; on a paused need the menu reads Resume the searches`,
        { pill: ps, items: m2 && m2.items }
      );
    });
    await blk(`${Z} C6 C7 the popup and the close`, async () => {
      await p.hover(cardOf("Invented Need Alpha"));
      await p.click(`${cardOf("Invented Need Alpha")} [data-nx-dots]`);
      await p.click('[data-nx-menu] button:has-text("Close the need")');
      await p.waitForTimeout(400);
      const P = await popup(p);
      const ok =
        P &&
        P.open &&
        /blur\(\d/.test(P.blur) &&
        P.title === "Close Invented Need Alpha?" &&
        P.labels.join("|") === "How did it end?|Note, if you want" &&
        JSON.stringify(P.radios.map(r => r.t)) ===
          JSON.stringify([
            "Filled by us",
            "Filled by someone else",
            "Cancelled by the client",
            "No longer a priority"
          ]) &&
        P.radios.every(r => !r.on) &&
        P.note &&
        P.muted === "The CRM is not changed." &&
        P.buttons.length === 2 &&
        P.buttons[0].t === "Cancel" &&
        P.buttons[1].t === "Close the need" &&
        P.buttons[1].pri &&
        P.buttons[1].off;
      say(
        !!ok,
        `C6 ${Z} "Close the need…" opens the app's popup (the window darkens and blurs), its title, four outcomes none chosen, the note, "CRM is not changed.", Close off`,
        P
      );
      await shot(W, "5-popup");
      await p.keyboard.press("Enter");
      await p.waitForTimeout(250);
      const still = await popup(p);
      await p.keyboard.press("Escape");
      await p.waitForTimeout(300);
      say(
        !!still && !(await popup(p)) && (await needOf(p, "Invented Need Alpha")).state === "running",
        `C6 ${Z} Enter does nothing while Close is off; Escape cancels and the need stays open`,
        { afterEnter: !!still, afterEsc: await popup(p) }
      );
      await p.hover(cardOf("Invented Need Alpha"));
      await p.click(`${cardOf("Invented Need Alpha")} [data-nx-dots]`);
      await p.click('[data-nx-menu] button:has-text("Close the need")');
      await p.waitForTimeout(400);
      await pick(p, "Filled by us");
      const on = await popup(p);
      await p.fill(".o01nx-ov textarea", "Invented note: placed through the test.");
      await p.focus(".o01nx-ov textarea");
      say(
        on && on.buttons[1] && !on.buttons[1].off,
        `C6 ${Z} choosing an outcome turns Close the need on`,
        on && on.buttons
      );
      const sb0 = await p.locator(sideOf("Invented Need Alpha")).count(),
        bd0 = await badge(p);
      await p.keyboard.press("Enter");
      await p.waitForTimeout(700);
      const st = await needOf(p, "Invented Need Alpha"),
        c = st && st.closed,
        t1 = await tabs(p),
        tt = await toastTxt(p);
      await shot(W, "7-toast");
      say(
        !(await popup(p)) &&
          st.state === "closed" &&
          c.outcome === "us" &&
          c.label === "Filled by us" &&
          c.note === "Invented note: placed through the test." &&
          c.day === D.iso &&
          /^\d{4}-\d\d-\d\dT/.test(c.at || "") &&
          typeof c.by === "string" &&
          c.by.length > 1 &&
          c.was === "running",
        `C7 ${Z} Enter confirms: the need is stored closed with its outcome, note, day, time and the person who closed it`,
        st
      );
      say(
        (await p.locator(cardOf("Invented Need Alpha")).count()) === 0 &&
          t1.open === W.t0.open - 1 &&
          t1.closed === W.t0.closed + 1 &&
          sb0 === 1 &&
          (await p.locator(sideOf("Invented Need Alpha")).count()) === 0 &&
          (await badge(p)) === bd0 - 1,
        `C7 C10 ${Z} it leaves the Open tab and the side bar; Open, Closed and the side bar's Needs count follow`,
        { t0: W.t0, t1, sideBefore: sb0, badge: [bd0, await badge(p)] }
      );
      say(
        tt && tt.text === "Need closed. It is under Closed." && tt.undo,
        `C7 ${Z} the toast "Need closed. It is under Closed." with Undo`,
        tt
      );
      if (mode === "real") {
        await p.evaluate(() => window.moonshine.AppStore.flush());
        const find = (v, d) => {
            if (!v || typeof v !== "object" || d > 4) return null;
            if (Array.isArray(v)) {
              const f = v.find(x => x && x.need === "Invented Need Alpha");
              if (f) return f;
            }
            for (const k of Object.keys(v)) {
              const r = find(v[k], d + 1);
              if (r) return r;
            }
            return null;
          },
          a = find(W.db["x.needs"], 0);
        say(
          !!a && a.state === "closed" && a.closed && a.closed.outcome === "us",
          `C11 ${Z} real mode: the need document is saved closed`,
          a ? { state: a.state, closed: a.closed } : { keys: Object.keys(W.db) }
        );
      }
      await p.click('[data-s-tab="closed"]');
      await p.waitForTimeout(350);
      const ink = await pillOf(p, "Invented Need Alpha"),
        inkCls = await p
          .locator(`${cardOf("Invented Need Alpha")} header .pill`)
          .first()
          .evaluate(e => e.classList.contains("t-ink"))
          .catch(() => false);
      say(
        !!ink && ink.t === `Filled by us · ${D.short}` && inkCls,
        `C8 ${Z} "Filled by us" reads "Filled by us · ${D.short}" in the app's ink pill`,
        { ink, inkCls }
      );
      await p.click('[data-s-tab="open"]');
      await p.waitForTimeout(300);
      await p.click("#toast [data-nx-undo]");
      await p.waitForTimeout(600);
      const u = await needOf(p, "Invented Need Alpha");
      say(
        u.state === "running" &&
          u.closed === "(none)" &&
          (await p.locator(cardOf("Invented Need Alpha")).count()) === 1 &&
          JSON.stringify(await tabs(p)) === JSON.stringify(W.t0) &&
          (await p.locator(sideOf("Invented Need Alpha")).count()) === 1,
        `C7 ${Z} Undo restores the state it had (Open, in the side bar)`,
        { u, tabs: await tabs(p) }
      );
    });
    await blk(`${Z} C3 the table`, async () => {
      await p.click('[data-s-view="table"]');
      await p.waitForTimeout(400);
      const L = await p.evaluate(() => {
        const ls = [...document.querySelectorAll("#view .o01tb.needs a.o01tr")];
        return {
          lines: ls.length,
          ticks: ls.filter(l => l.querySelector('input[type="checkbox"]')).length,
          dots: ls.filter(l => {
            const d = l.querySelector("[data-nx-dots]");
            return d && d.getBoundingClientRect().left > l.querySelector(".pill").getBoundingClientRect().right;
          }).length
        };
      });
      say(
        L.lines > 0 && L.ticks === L.lines && L.dots === L.lines,
        `C3 ${Z} each line has a tick box and the three dots at its end`,
        L
      );
      await p.hover(lineOf("Invented Need Gamma"));
      await p.click(`${lineOf("Invented Need Gamma")} [data-nx-dots]`);
      await p.waitForTimeout(250);
      const m = await menuItems(p);
      say(
        !!m &&
          JSON.stringify(m.items) === JSON.stringify(["Open the need", "Pause the searches", "Close the need…"]) &&
          /v-o01-needs/.test(await p.evaluate(() => document.querySelector("#view .scr").className)),
        `C3 ${Z} the dots of a line open the same menu, the page stays`,
        m
      );
      await p.keyboard.press("Escape");
      await p.waitForTimeout(150);
      await p.click(`${lineOf("Invented Need Alpha")} input[type="checkbox"]`);
      await p.click(`${lineOf("Invented Need Beta")} input[type="checkbox"]`);
      await p.waitForTimeout(300);
      const B = await p.evaluate(() => {
        const b = document.querySelector("[data-nx-bulk]"),
          t = document.querySelector("#view .o01tbw");
        return b && !b.hidden
          ? {
              text: b.innerText.replace(/\s+/g, " ").trim(),
              above: t ? b.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1 : false,
              buttons: [...b.querySelectorAll("button")].map(x => x.innerText.trim()).filter(Boolean)
            }
          : null;
      });
      say(
        !!B &&
          /^2 needs ticked/.test(B.text) &&
          B.above &&
          B.buttons.includes("Pause the searches") &&
          B.buttons.includes("Close 2 needs…") &&
          /v-o01-needs/.test(await p.evaluate(() => document.querySelector("#view .scr").className)),
        `C3 ${Z} two lines ticked: the bar over the table "2 needs ticked", "Pause the searches", "Close 2 needs…"`,
        B
      );
      await p.hover(lineOf("Invented Need Beta"));
      await p.waitForTimeout(200);
      await shot(W, "2-table-bar");
      await p.click('[data-nx-bulk] button:has-text("Close 2 needs")');
      await p.waitForTimeout(400);
      const P = await popup(p);
      say(
        !!P && P.title === "Close 2 needs?" && P.radios.every(r => !r.on),
        `C6 ${Z} "Close 2 needs…" opens the popup "Close 2 needs?"`,
        P && { title: P.title, buttons: P.buttons }
      );
      await pick(p, "Cancelled by the client");
      await p.click(".o01nx-ov [data-nx-ok]");
      await p.waitForTimeout(700);
      const a = await needOf(p, "Invented Need Alpha"),
        be = await needOf(p, "Invented Need Beta");
      say(
        a.state === "closed" &&
          be.state === "closed" &&
          a.closed.outcome === "cancelled" &&
          be.closed.outcome === "cancelled" &&
          (await p.locator(lineOf("Invented Need Alpha")).count()) === 0 &&
          (await p.locator(lineOf("Invented Need Beta")).count()) === 0 &&
          (await tabs(p)).closed === W.t0.closed + 2,
        `C3 C7 ${Z} both needs are closed at once and leave the Open table`,
        { a: a.state, b: be.state, tabs: await tabs(p) }
      );
    });
    await blk(`${Z} C8 the Closed tab`, async () => {
      await p.click('[data-s-view="cards"]');
      await p.click('[data-s-tab="closed"]');
      await p.waitForTimeout(400);
      const C = await p.evaluate(nm => {
        const c = [...document.querySelectorAll("#view article.o01nc")].find(
          a => a.querySelector(".tt b").innerText === nm
        );
        if (!c) return null;
        const pl = c.querySelector("header .pill"),
          run = c.querySelector(".o01nm");
        return {
          pill: pl && pl.innerText.trim(),
          muted: pl && pl.classList.contains("t-mute"),
          reopen: [...c.querySelectorAll("header button")].some(x => x.innerText.trim() === "Reopen"),
          dots: !!c.querySelector("[data-nx-dots]"),
          grey: /aab2bd/i.test(c.querySelector(".o01fsvg") ? c.querySelector(".o01fsvg").outerHTML : ""),
          blue: /stop-color="#0078d7" stop-opacity="0\.9/i.test(
            c.querySelector(".o01fsvg") ? c.querySelector(".o01fsvg").outerHTML : ""
          ),
          line: run && run.innerText.replace(/\s+/g, " ").trim()
        };
      }, "Invented Need Alpha");
      say(
        !!C &&
          C.pill === `Cancelled · ${D.short}` &&
          C.muted &&
          C.reopen &&
          C.dots &&
          C.grey &&
          !C.blue &&
          new RegExp(`Searches stopped ${D.short}`).test(C.line) &&
          !/Review|Last run/.test(C.line),
        `C8 ${Z} a closed card: the muted pill "Cancelled · ${D.short}", Reopen, the dots, a grey funnel, "Searches stopped ${D.short}"`,
        C
      );
      await p.click(`${cardOf("Invented Need Alpha")} [data-nx-dots]`);
      await p.waitForTimeout(250);
      const m = await menuItems(p);
      say(
        !!m && JSON.stringify(m.items) === JSON.stringify(["Open the need", "Reopen"]),
        `C8 ${Z} the menu of a closed need: Open the need, Reopen`,
        m
      );
      await p.keyboard.press("Escape");
      await shot(W, "6-closed-tab");
      const t0 = await tabs(p);
      await p.click(`${cardOf("Invented Need Beta")} button:has-text("Reopen")`);
      await p.waitForTimeout(500);
      const be = await needOf(p, "Invented Need Beta"),
        tt = await toastTxt(p),
        t1 = await tabs(p);
      say(
        be.state === "running" &&
          be.closed === "(none)" &&
          t1.open === t0.open + 1 &&
          t1.closed === t0.closed - 1 &&
          tt &&
          /reopened/i.test(tt.text) &&
          (await p.locator(sideOf("Invented Need Beta")).count()) === 1,
        `C8 ${Z} Reopen brings the need back to Open at once, with a toast`,
        { be, t0, t1, tt }
      );
      const word = await p.evaluate(() => /Archiv/i.test(document.querySelector("#view").innerText));
      say(!word, `C1 ${Z} no "Archive" word on the Closed tab`, word);
    });
    await blk(`${Z} C4 the side bar`, async () => {
      await p.click('[data-s-tab="open"]');
      await p.waitForTimeout(300);
      await p.evaluate(() => {
        const c = document.querySelector('.side .o01cl-c[data-sb-c="Invented Client Two"]');
        if (c && c.dataset.exp !== "true") c.querySelector(".o01cl-tg").click();
      });
      await p.waitForTimeout(300);
      await p.hover(sideOf("Invented Need Gamma"));
      await p.waitForTimeout(250);
      const so = await opa(p, `${sideOf("Invented Need Gamma")} [data-sb-dots]`);
      await p.mouse.move(w - 10, h - 10);
      await p.waitForTimeout(250);
      const sh = await opa(p, `${sideOf("Invented Need Gamma")} [data-sb-dots]`);
      say(so === 1 && sh === 0, `C4 ${Z} the three dots show on a side bar line on hover only`, {
        hover: so,
        away: sh
      });
      await p.keyboard.press("Shift");
      await p
        .locator(`${sideOf("Invented Need Gamma")} [data-sb-dots]`)
        .first()
        .evaluate(e => e.focus());
      await p.waitForTimeout(250);
      say(
        (await opa(p, `${sideOf("Invented Need Gamma")} [data-sb-dots]`)) === 1,
        `C4 ${Z} the side bar dots show on keyboard focus`,
        await opa(p, `${sideOf("Invented Need Gamma")} [data-sb-dots]`)
      );
      await p.keyboard.press("Enter");
      await p.waitForTimeout(250);
      const m = await menuItems(p),
        scr = await p.evaluate(() => document.querySelector("#view .scr").className);
      say(
        !!m &&
          m.app &&
          JSON.stringify(m.items) === JSON.stringify(["Open the need", "Pause the searches", "Close the need…"]) &&
          /v-o01-needs/.test(scr),
        `C4 ${Z} the same menu opens from the side bar line (Enter on the dots); the page stays`,
        m
      );
      await shot(W, "3-side-menu");
      await p.click('[data-nx-menu] button:has-text("Close the need")');
      await p.waitForTimeout(400);
      await pick(p, "No longer a priority");
      await p.click(".o01nx-ov [data-nx-ok]");
      await p.waitForTimeout(700);
      const g = await needOf(p, "Invented Need Gamma"),
        t = await tabs(p);
      say(
        g.state === "closed" &&
          g.closed.outcome === "priority" &&
          (await p.locator(sideOf("Invented Need Gamma")).count()) === 0 &&
          (await badge(p)) === t.open,
        `C4 C10 ${Z} closed from the side bar: the line leaves, the Needs count equals the Open tab`,
        { g: g.state, badge: await badge(p), tabs: t }
      );
      await p.click('[data-s-tab="closed"]');
      await p.waitForTimeout(300);
      const pl = await pillOf(p, "Invented Need Gamma");
      say(
        pl && pl.t === `Closed · ${D.short}` && pl.muted,
        `C8 ${Z} "No longer a priority" reads "Closed · ${D.short}", muted`,
        pl
      );
      await p.click(`${cardOf("Invented Need Gamma")} button:has-text("Reopen")`);
      await p.waitForTimeout(400);
      await p.click('[data-s-tab="open"]');
    });
    await blk(`${Z} C5 the need's page`, async () => {
      await p.evaluate(() => {
        const X = window.moonshine.O01X,
          i = X.needs.findIndex(x => x.need === "Invented Need Alpha");
        X.needs[i].state = "running";
        delete X.needs[i].closed;
        X.save("needs");
      });
      await p.evaluate(() =>
        window.moonshine.O01NEED.open(
          window.moonshine.O01NEED.key(window.moonshine.O01X.needs.find(x => x.need === "Invented Need Alpha"))
        )
      );
      await p.waitForTimeout(1200);
      const H = await p.evaluate(() => {
        const h = document.querySelector("#view .o01nh");
        if (!h) return null;
        const bs = [...h.querySelectorAll("button")],
          cb = bs.find(x => x.innerText.trim() === "Close need"),
          r = h.getBoundingClientRect();
        return {
          close: !!cb,
          visible: !!cb && cb.getBoundingClientRect().width > 60 && !cb.classList.contains("pri"),
          right: cb ? Math.round(r.right - cb.getBoundingClientRect().right) : null,
          pause: (h.querySelector('[data-s-nst="paused"]') || {}).dataset
            ? h.querySelector('[data-s-nst="paused"]').getAttribute("data-tip")
            : null,
          archive:
            !!h.querySelector('[data-s-nst="closed"]') ||
            /archiv/i.test(h.innerHTML.replace(/<svg[\s\S]*?<\/svg>/g, ""))
        };
      });
      say(
        !!H && H.close && H.visible && H.right <= 2 && /Pause the searches/.test(H.pause || "") && !H.archive,
        `C5 ${Z} the header shows "Close need" (secondary, at the right), the pause icon with the tip "Pause the searches", no archive button`,
        H
      );
      await shot(W, "4-need-header");
      await p.click('#view .o01nh button:has-text("Close need")');
      await p.waitForTimeout(400);
      const P = await popup(p);
      say(
        !!P && P.title === "Close Invented Need Alpha?" && P.open,
        `C5 C6 ${Z} "Close need" opens the same popup`,
        P && P.title
      );
      await pick(p, "Filled by someone else");
      await p.click(".o01nx-ov [data-nx-ok]");
      await p.waitForTimeout(800);
      const H2 = await p.evaluate(() => {
        const h = document.querySelector("#view .o01nh");
        return h
          ? {
              reopen: [...h.querySelectorAll("button")].some(x => x.innerText.trim() === "Reopen"),
              close: [...h.querySelectorAll("button")].some(x => x.innerText.trim() === "Close need"),
              pill: (h.querySelector(".pill") || {}).innerText
            }
          : null;
      });
      say(
        !!H2 &&
          H2.reopen &&
          !H2.close &&
          H2.pill === `Lost · ${(await today(p)).short}` &&
          /v-o01-need(\s|$)/.test(await p.evaluate(() => document.querySelector("#view .scr").className)),
        `C5 C8 ${Z} closed: the header shows "Lost · ${D.short}" and "Reopen" in the place of Close need`,
        H2
      );
      const word = await p.evaluate(() => /Archiv/i.test(document.querySelector("#view").innerText));
      say(!word, `C1 ${Z} no "Archive" word on a closed need's page`, word);
    });
    await blk(`${Z} C11 reload`, async () => {
      if (mode === "sample")
        await p.evaluate(
          () => window.moonshine.AppStore && window.moonshine.AppStore.flush && window.moonshine.AppStore.flush()
        );
      else await p.evaluate(() => window.moonshine.AppStore.flush());
      await go(W, "o01-needs");
      await p.click('[data-s-tab="closed"]').catch(() => {});
      await p.waitForTimeout(400);
      const a = await needOf(p, "Invented Need Alpha"),
        pl = ((await pillOf(p, "Invented Need Alpha")) || {}).t || null;
      say(
        !!a && a.state === "closed" && a.closed.outcome === "other" && pl === `Lost · ${D.short}`,
        `C11 ${Z} after a reload the need is still closed, under Closed, with its outcome`,
        { a: a && a.state, pill: pl }
      );
      const t = await tabs(p);
      say((await badge(p)) === t.open, `C10 ${Z} after the reload the side bar's Needs count equals the Open tab`, {
        badge: await badge(p),
        tabs: t
      });
    });
    await blk(`${Z} C8 a paused need closed and reopened`, async () => {
      await p.click('[data-s-tab="open"]');
      await p.waitForTimeout(350);
      await p.click('[data-s-view="cards"]').catch(() => {});
      await p.waitForTimeout(300);
      const nm = await p.evaluate(() => {
        const c = [...document.querySelectorAll("#view article.o01nc .tt b")].map(b => b.innerText);
        return c[0] || null;
      });
      const dots = async item => {
        await p.hover(cardOf(nm));
        await p.click(`${cardOf(nm)} [data-nx-dots]`);
        await p.waitForTimeout(250);
        await p.click(`.o01nx-menu button:has-text("${item}"), [data-nx-menu] button:has-text("${item}")`);
        await p.waitForTimeout(450);
      };
      await dots("Pause the searches");
      const pz = await needOf(p, nm);
      await dots("Close the need");
      await pick(p, "No longer a priority");
      await p.click(".o01nx-ov [data-nx-ok]");
      await p.waitForTimeout(700);
      const cz = await needOf(p, nm);
      await p.click('[data-s-tab="closed"]');
      await p.waitForTimeout(350);
      await p.click(`${cardOf(nm)} button:has-text("Reopen")`);
      await p.waitForTimeout(500);
      const rz = await needOf(p, nm);
      say(
        !!nm &&
          !!pz &&
          pz.state === "paused" &&
          !!cz &&
          cz.state === "closed" &&
          !!rz &&
          rz.state === "paused" &&
          rz.closed === "(none)",
        `C8 ${Z} a need paused before its close comes back paused when reopened`,
        {
          found: !!nm,
          paused: pz && pz.state,
          closed: cz && cz.state,
          was: cz && cz.closed && cz.closed.was,
          reopened: rz && rz.state
        }
      );
    });
    await blk(`${Z} C9 a need with a running search, closed`, async () => {
      await p.click('[data-s-tab="open"]');
      await p.waitForTimeout(350);
      await p.click('[data-s-view="cards"]').catch(() => {});
      await p.waitForTimeout(300);
      const nm = await p.evaluate(() => {
        const X = window.moonshine.O01X,
          cards = [...document.querySelectorAll("#view article.o01nc .tt b")].map(b => b.innerText),
          n = X.needs.find(v => v && v.state !== "closed" && v.state !== "paused" && cards.includes(v.need));
        if (!n) return null;
        const i = X.needs.indexOf(n);
        X.searches.push(
          {
            name: "Invented running search",
            need: i,
            state: "Running",
            run: { id: "run-test-1", running: true, taken: 10, total: 100, status: "running" }
          },
          {
            name: "Invented finished search",
            need: i,
            state: "Done",
            run: { id: "run-test-0", running: false, taken: 50, total: 50, status: "done" }
          }
        );
        X.save("searches");
        return n.need;
      });
      const srch = () =>
        p.evaluate(() => {
          const s = window.moonshine.O01X.searches.find(v => v && v.name === "Invented running search");
          return s ? { state: s.state, running: !!(s.run && s.run.running), status: s.run && s.run.status } : null;
        });
      const s0 = W.stops.length,
        o0 = W.other.length;
      await p.hover(cardOf(nm));
      await p.click(`${cardOf(nm)} [data-nx-dots]`);
      await p.waitForTimeout(250);
      await p.click('.o01nx-menu button:has-text("Close the need"), [data-nx-menu] button:has-text("Close the need")');
      await p.waitForTimeout(450);
      await pick(p, "Cancelled by the client");
      await p.click(".o01nx-ov [data-nx-ok]");
      await p.waitForTimeout(900);
      const cz = await needOf(p, nm),
        sz = await srch(),
        stops = W.stops.slice(s0);
      say(
        !!nm &&
          !!cz &&
          cz.state === "closed" &&
          JSON.stringify(stops) === JSON.stringify(["run-test-1"]) &&
          !!sz &&
          sz.running === false &&
          /stopped/i.test(sz.state),
        `C9 ${Z} closing a need stops its running search (one stop call, for that run only) and the search reads Stopped`,
        { found: !!nm, need: cz && cz.state, stops, search: sz }
      );
      await p.click('[data-s-tab="closed"]');
      await p.waitForTimeout(350);
      await p.click(`${cardOf(nm)} button:has-text("Reopen")`);
      await p.waitForTimeout(600);
      const rz = await needOf(p, nm),
        sr = await srch(),
        runs = W.other.slice(o0).filter(x => /people-search\/(run|tick)/.test(x) && /^POST/.test(x));
      say(
        !!rz && rz.state !== "closed" && runs.length === 0 && W.stops.length === s0 + 1 && !!sr && sr.running === false,
        `C9 ${Z} reopening the need starts no search by itself`,
        { need: rz && rz.state, runCalls: runs, stops: W.stops.slice(s0), search: sr }
      );
    });
    say(
      W.live.length === 0 && W.writes.length === 0 && W.outside.length === 0,
      `C7 ${Z} no call to CRM and none outside`,
      { crm: W.live, writes: W.writes, outside: W.outside }
    );
    say(W.errs.length === 0, `${Z} no page error`, W.errs.slice(0, 3));
    if (W.other.length)
      console.log(`INFO ${Z} other /api routes answered 404 by the test: ${[...new Set(W.other)].join(", ")}`);
    await p.close();
  }
clearTimeout(kill);
await b.close();
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
