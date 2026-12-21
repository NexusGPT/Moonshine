// (board 31-search-in-need, e1-needs-empty): "Yes, as drawn (Recommended)".
// at 1440x900 and 1280x800, in sample mode and in real mode, in the cards view and the table view.
// Two fronts: APP_BASE (sample mode, default http://localhost:5294) and APP_REAL (real mode, default http://localhost:5295). Every route under /api
// is answered by this test from memory (the store, the mode question, the copy of CRM); a request to a host that is not localhost is aborted;
// any other /api route is answered 404 and listed. Invented needs and requests only. Every address carries nopdl=1. OUT=<folder> writes the pictures.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const SAMPLE = process.env.APP_BASE || "http://localhost:5294/app/ui/index.html",
  REALB = process.env.APP_REAL || "http://localhost:5295/app/ui/index.html";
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
const MINE = [
  { need: "Invented Need Alpha", client: "Invented Client One" },
  { need: "Invented Need Beta", client: "Invented Client One" },
  { need: "Invented Need Gamma", client: "Invented Client Two" }
];
const RQ = [
  {
    id: "opportunity:900001",
    title: "Invented Request One",
    client: { name: "Invented Client Three" },
    received: "2026-11-24"
  },
  {
    id: "opportunity:900002",
    title: "Invented Request Two",
    client: { name: "Invented Client Four" },
    received: "2026-11-19"
  }
];
async function world(mode, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(5000);
  const W = { p, mode, base: mode === "real" ? REALB : SAMPLE, errs: [], outside: [], other: [], db: {}, rq: RQ };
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
      if (pa === "/api/v3/copy/requests") return J(200, { mode, available: true, requests: W.rq, total: W.rq.length });
      if (/crm/i.test(pa) && pa !== "/api/v3/crm")
        return J(503, { error: { code: "unavailable", message: "no CRM in this test" } });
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
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, key: k, at: "t1" });
        }
        return W.db[k]
          ? J(200, { key: k, value: W.db[k], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no such key" } });
      }
      W.other.push(q.method() + " " + pa);
      return J(404, { error: { code: "not-found", message: "not answered in this test" } });
    }
  );
  await p.goto(W.base + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1200);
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
/* the data: f(state of each need) in the page, saved and flushed; then a redraw by a click on the tab that is on */
const setNeeds = (p, fn) =>
  p.evaluate(async src => {
    const X = window.moonshine.O01X,
      f = eval(src);
    X.needs.forEach((x, i) => x && f(x, i));
    X.save("needs");
    if (window.moonshine.AppStore && window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
  }, String(fn));
const redraw = async p => {
  const on = await p.evaluate(() => {
    const t = document.querySelector("#view .o01tl .tab.on");
    return t ? t.dataset.sTab : null;
  });
  if (on) await p.click(`#view [data-s-tab="${on}"]`);
  await p.waitForTimeout(350);
};
const tab = async (p, t) => {
  await p.click(`#view [data-s-tab="${t}"]`);
  await p.waitForTimeout(350);
};
const scope = async (p, i) => {
  await p.click(`#view [data-s-scope="${i}"]`);
  await p.waitForTimeout(350);
};
const view = async (p, v) => {
  await p.click(`#view [data-s-view="${v}"]`);
  await p.waitForTimeout(350);
};
const tabs = p =>
  p.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("#view .o01tl .tabs .tab")].map(t => [
        t.dataset.sTab,
        +((t.querySelector(".cnt") || {}).innerText || -1)
      ])
    )
  );
/* the counts the page holds at this moment, by the page's own data (not by the card) */
const counts = p =>
  p.evaluate(() => {
    const X = window.moonshine.O01X,
      ns = X.needs.filter(Boolean);
    return {
      closedMine: ns.filter(n => n.state === "closed" && n.mine).length,
      closed: ns.filter(n => n.state === "closed").length,
      open: ns.filter(n => n.state !== "closed").length
    };
  });
const card = p =>
  p.evaluate(() => {
    const c = document.querySelector("#view [data-s-nempty]");
    if (!c) return null;
    const r = c.getBoundingClientRect(),
      tile = c.querySelector(".tile"),
      t = c.querySelector("b"),
      s = c.querySelector("p"),
      bs = [...c.querySelectorAll("button")],
      cs = getComputedStyle(c),
      bg = document.querySelector("#view [data-s-bg]");
    return {
      title: t && t.innerText.trim(),
      text: s && s.innerText.trim(),
      buttons: bs.map(x => ({
        t: x.innerText.trim(),
        pri: x.classList.contains("pri"),
        h: Math.round(x.getBoundingClientRect().height)
      })),
      isCard: c.classList.contains("card"),
      tile: tile && [Math.round(tile.getBoundingClientRect().width), Math.round(tile.getBoundingClientRect().height)],
      tfont: t && [getComputedStyle(t).fontSize, getComputedStyle(t).fontWeight],
      pmax: s && getComputedStyle(s).maxWidth,
      pcolor: s && getComputedStyle(s).color,
      gap: bs[0] ? getComputedStyle(bs[0].parentElement).marginTop : null,
      centered: bs.length
        ? Math.abs(
            (r.left + r.right) / 2 -
              (bs[0].getBoundingClientRect().left + bs[bs.length - 1].getBoundingClientRect().right) / 2
          ) < 2
        : null,
      leftEdge: cs.borderLeftColor === cs.borderTopColor && cs.borderLeftWidth === cs.borderTopWidth,
      anim: cs.animationName,
      aboveCrm: bg
        ? !!(c.compareDocumentPosition(bg) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          r.bottom <= bg.getBoundingClientRect().top
        : "no CRM list",
      tabline: !!document.querySelector("#view [data-e29-tabline]")
    };
  });
const sub = p => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--sub").trim());
const has = (p, sel) => p.evaluate(s => !!document.querySelector(s), sel);
const scr = p => p.evaluate(() => (document.querySelector("#view .scr") || {}).className || "");
const plural = (k, one, many) => (k === 1 ? one : many);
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
      W = await world(mode, w, h),
      p = W.p;
    await go(W, "o01-needs");
    await scope(p, 1);
    await tab(p, "open");
    for (const v of ["cards", "table"])
      await blk(`${Z} E1a ${v}`, async () => {
        await view(p, v);
        await setNeeds(p, x => {
          x.state = "closed";
        });
        await redraw(p);
        const C = await card(p),
          k = await counts(p),
          t = await tabs(p);
        const want = `Your ${k.closed} needs are closed. Reopen one, or start a need from a CRM request below.`;
        say(
          !!C && C.title === "No open need" && C.text === want && !C.tabline,
          `E1a ${Z} ${v}: every need closed, the card: "No open need", the sentence with the real count, no grey line`,
          { C: C && { title: C.title, text: C.text, tabline: C.tabline }, want }
        );
        say(
          !!C &&
            JSON.stringify(C.buttons.map(x => [x.t, x.pri])) ===
              JSON.stringify([
                ["New need", true],
                [`See the ${k.closed} closed needs`, false]
              ]) &&
            t.closed === k.closed,
          `E1a ${Z} ${v}: its buttons New need (primary) and See the ${k.closed} closed needs; the Closed tab says ${t.closed}`,
          { b: C && C.buttons, tabs: t }
        );
        say(
          !!C && C.aboveCrm === true,
          `E1a E6 ${Z} ${v}: the card stands above "From CRM", which stays`,
          C && C.aboveCrm
        );
        if (v === "cards") {
          const S = await sub(p);
          say(
            !!C &&
              C.isCard &&
              C.tile + "" === "44,44" &&
              C.tfont + "" === "17px,600" &&
              C.pmax === "460px" &&
              C.buttons.every(x => x.h === 36) &&
              C.gap === "14px" &&
              C.centered &&
              C.leftEdge,
            `E4 ${Z}: as drawn: a card, tile 44, title 17px semibold, sentence at most 460px, buttons 36px, 14px under the sentence, centered, no coloured left edge`,
            C && {
              isCard: C.isCard,
              tile: C.tile,
              tfont: C.tfont,
              pmax: C.pmax,
              gap: C.gap,
              centered: C.centered,
              leftEdge: C.leftEdge,
              pcolor: C.pcolor,
              sub: S
            }
          );
          await shot(W, "e1a-all-closed");
        }
      });
    await blk(`${Z} E1a buttons`, async () => {
      await view(p, "cards");
      const k = await counts(p);
      await p.click(`#view [data-s-nempty] button:has-text("See the ${k.closed} closed needs")`);
      await p.waitForTimeout(400);
      const t1 = await p.evaluate(() => (document.querySelector("#view .o01tl .tab.on") || {}).dataset?.sTab),
        nc = await p.locator("#view article.o01nc").count();
      say(
        t1 === "closed" && nc === k.closed,
        `E1a ${Z}: "See the closed needs" opens the Closed tab with its ${k.closed} needs`,
        { tab: t1, cards: nc }
      );
      await tab(p, "open");
      await p.click('#view [data-s-nempty] button:has-text("New need")');
      await p.waitForTimeout(700);
      say(
        /v-o01-newneed/.test(await scr(p)),
        `E1a ${Z}: "New need" opens New need, as the top bar's button`,
        await scr(p)
      );
      await go(W, "o01-needs");
    });
    await blk(`${Z} E4 keyboard`, async () => {
      await tab(p, "open");
      await p.focus("#view [data-s-nq]");
      let hit = null;
      for (let i = 0; i < 12 && !hit; i++) {
        await p.keyboard.press("Tab");
        hit = await p.evaluate(() => {
          const a = document.activeElement;
          return a && a.closest("[data-s-nempty]") ? a.innerText.trim() : null;
        });
      }
      say(hit === "New need", `E4 ${Z}: Tab reaches the card's first button`, hit);
      await p.keyboard.press("Tab");
      const second = await p.evaluate(() => document.activeElement.innerText.trim());
      await p.keyboard.press("Enter");
      await p.waitForTimeout(400);
      const t1 = await p.evaluate(() => (document.querySelector("#view .o01tl .tab.on") || {}).dataset?.sTab);
      say(
        /^See the \d+ closed needs$/.test(second) && t1 === "closed",
        `E4 ${Z}: Enter on "${second}" acts (the Closed tab opens)`,
        { second, tab: t1 }
      );
      await tab(p, "open");
      await p.focus("#view [data-s-nq]");
      let h2 = null;
      for (let i = 0; i < 13 && !/^See/.test(h2 || ""); i++) {
        await p.keyboard.press("Tab");
        h2 = await p.evaluate(() => {
          const a = document.activeElement;
          return a && a.closest("[data-s-nempty]") ? a.innerText.trim() : null;
        });
      }
      await p.keyboard.press(" ");
      await p.waitForTimeout(400);
      const t2 = await p.evaluate(() => (document.querySelector("#view .o01tl .tab.on") || {}).dataset?.sTab);
      say(t2 === "closed", `E4 ${Z}: Space on "${h2}" acts too`, { h2, tab: t2 });
      await tab(p, "open");
    });
    await blk(`${Z} E4 motion`, async () => {
      await tab(p, "closed");
      await tab(p, "open");
      const a = ((await card(p)) || {}).anim;
      await p.emulateMedia({ reducedMotion: "reduce" });
      await tab(p, "closed");
      await tab(p, "open");
      const r = ((await card(p)) || {}).anim;
      await p.emulateMedia({ reducedMotion: "no-preference" });
      await p.fill("#view [data-s-nq]", "x");
      await p.waitForTimeout(80);
      const t0 = await p.evaluate(() => {
        const c = document.querySelector("#view [data-s-nempty]");
        return c ? c.getAnimations().length : -1;
      });
      await p.fill("#view [data-s-nq]", "xy");
      await p.waitForTimeout(80);
      const t1 = await p.evaluate(() => {
        const c = document.querySelector("#view [data-s-nempty]");
        return c ? c.getAnimations().map(x => x.playState) : -1;
      });
      say(
        t0 === 0 && Array.isArray(t1) && t1.length === 0,
        `E4 ${Z}: a letter typed redraws the card with no motion (the kit's o01-keep, _kit/app.js line 432), no flicker`,
        { first: t0, next: t1 }
      );
      await p.fill("#view [data-s-nq]", "");
      await p.waitForTimeout(300);
      say(
        a === "o01in" && r === "none",
        `E4 ${Z}: the card enters with the app's rise (o01in), none with reduce motion`,
        { normal: a, reduce: r }
      );
    });
    await blk(`${Z} E3 counts`, async () => {
      await tab(p, "open");
      const k0 = await counts(p);
      await p.evaluate(async b => {
        const X = window.moonshine.O01X;
        X.needs.push({
          ...b,
          need: "Invented Need Delta",
          client: "Invented Client Two",
          state: "closed",
          i: X.needs.length
        });
        X.save("needs");
      }, BASEN);
      await redraw(p);
      const C1 = await card(p),
        k1 = await counts(p);
      say(
        k1.closed === k0.closed + 1 &&
          C1 &&
          C1.text.startsWith(`Your ${k1.closed} needs are closed.`) &&
          C1.buttons[1].t === `See the ${k1.closed} closed needs`,
        `E3 ${Z}: one more closed need: the card reads ${k1.closed} (was ${k0.closed})`,
        { before: k0.closed, after: k1.closed, text: C1 && C1.text, b: C1 && C1.buttons[1].t }
      );
      await setNeeds(p, x => {
        if (x.need === "Invented Need Delta") x.state = "running";
      });
      await redraw(p);
      const C2 = await card(p),
        nc = await p.locator("#view article.o01nc").count();
      say(!C2 && nc === 1, `E3 ${Z}: a reopen: the card goes and the open need shows`, { card: !!C2, cards: nc });
      await setNeeds(p, x => {
        if (x.need === "Invented Need Delta") x.state = "closed";
      });
      await redraw(p);
      const C3 = await card(p),
        k3 = await counts(p);
      say(
        !!C3 && C3.text.startsWith(`Your ${k3.closed} needs are closed.`),
        `E3 ${Z}: closed again: the card is back with ${k3.closed}`,
        C3 && C3.text
      );
    });
    await blk(`${Z} E1a one need, no request`, async () => {
      await setNeeds(p, (x, i) => {
        x.mine = x.need === "Invented Need Alpha";
      });
      await scope(p, 0);
      const C = await card(p);
      say(
        !!C &&
          C.text === "Your need is closed. Reopen it, or start a need from a CRM request below." &&
          C.buttons[1] &&
          C.buttons[1].t === "See the closed need",
        `E1a ${Z}: one closed need in the scope: "Your need is closed. Reopen it…", "See the closed need"`,
        C && { text: C.text, b: C.buttons.map(x => x.t) }
      );
      if (mode === "real") {
        W.rq = [];
        await go(W, "o01-needs");
        await p.waitForTimeout(600);
        await scope(p, 0);
      } else {
        await p.evaluate(() => {
          window.__keepCrm = JSON.stringify((window.moonshine.O01X.crm || []).map(x => !!x.on));
          (window.moonshine.O01X.crm || []).forEach(x => {
            x.on = true;
          });
        });
        await redraw(p);
      }
      const D = await card(p);
      say(
        !!D && D.text === "Your need is closed. Reopen it, or create a need.",
        `E1a ${Z}: no CRM request listed: the sentence ends "Reopen it, or create a need."`,
        D && D.text
      );
      if (mode === "real") {
        W.rq = RQ;
        await go(W, "o01-needs");
      } else {
        await p.evaluate(() => {
          const k = JSON.parse(window.__keepCrm);
          (window.moonshine.O01X.crm || []).forEach((x, i) => {
            x.on = k[i];
          });
        });
        await redraw(p);
      }
      await setNeeds(p, x => {
        x.mine = true;
      });
      await scope(p, 1);
    });
    await blk(`${Z} E1b`, async () => {
      await setNeeds(p, x => {
        x.state = "running";
        x.mine = false;
      });
      await scope(p, 0);
      const C = await card(p),
        k = await counts(p);
      say(
        !!C &&
          C.title === "No open need here" &&
          C.text === `${k.open} open needs are in All teams.` &&
          JSON.stringify(C.buttons.map(x => [x.t, x.pri])) ===
            JSON.stringify([
              ["Show all teams", true],
              ["New need", false]
            ]),
        `E1b ${Z}: none of mine is open, ${k.open} are elsewhere: "No open need here", the count, Show all teams and New need`,
        C && { title: C.title, text: C.text, b: C.buttons }
      );
      await shot(W, "e1b-other-scope");
      await p.click('#view [data-s-nempty] button:has-text("Show all teams")');
      await p.waitForTimeout(400);
      const on = await p.evaluate(() => (document.querySelector("#view [data-s-scope].on") || {}).innerText),
        nc = await p.locator("#view article.o01nc").count();
      say(
        on === "All teams" && nc === k.open && !(await card(p)),
        `E1b ${Z}: Show all teams sets the scope; the ${k.open} needs show`,
        { scope: on, cards: nc }
      );
      await setNeeds(p, x => {
        x.mine = true;
      });
      await scope(p, 1);
    });
    await blk(`${Z} E1c`, async () => {
      await tab(p, "open");
      await p.fill("#view [data-s-nq]", "zzqx");
      await p.waitForTimeout(500);
      const C = await card(p);
      say(
        !!C &&
          C.title === "No need matches" &&
          /[“"]zzqx[”"]/.test(C.text) &&
          JSON.stringify(C.buttons.map(x => x.t)) === JSON.stringify(["Clear the search"]),
        `E1c ${Z}: a search that matches nothing: "No need matches", the typed text in quotes, one button Clear the search`,
        C && { title: C.title, text: C.text, b: C.buttons.map(x => x.t) }
      );
      await shot(W, "e1c-search");
      await p.click('#view [data-s-nempty] button:has-text("Clear the search")');
      await p.waitForTimeout(500);
      const q = await p.inputValue("#view [data-s-nq]"),
        on = await p.evaluate(() => (document.querySelector("#view [data-s-scope].on") || {}).innerText),
        nc = await p.locator("#view article.o01nc").count();
      say(
        q === "" && on === "My team" && nc > 0 && !(await card(p)),
        `E1c ${Z}: Clear the search empties the field and keeps the scope`,
        { q, scope: on, cards: nc }
      );
    });
    for (const v of ["cards", "table"])
      await blk(`${Z} E2 ${v}`, async () => {
        await view(p, v);
        await tab(p, "closed");
        const C = await card(p);
        say(
          !!C &&
            C.title === "No closed need" &&
            C.text === "A closed need comes here, with its people and its searches." &&
            JSON.stringify(C.buttons.map(x => x.t)) === JSON.stringify(["See the open needs"]) &&
            !C.tabline,
          `E2 ${Z} ${v}: the Closed tab with nothing: "No closed need", its sentence, See the open needs`,
          C && { title: C.title, text: C.text, b: C.buttons.map(x => x.t), tabline: C.tabline }
        );
        if (v === "cards") await shot(W, "e2-closed-empty");
        await p.click('#view [data-s-nempty] button:has-text("See the open needs")');
        await p.waitForTimeout(400);
        const t = await p.evaluate(() => (document.querySelector("#view .o01tl .tab.on") || {}).dataset?.sTab);
        say(t === "open", `E2 ${Z} ${v}: See the open needs opens the Open tab`, t);
      });
    await blk(`${Z} E6`, async () => {
      await view(p, "cards");
      const nc = await p.locator("#view article.o01nc").count();
      say(
        nc > 0 && !(await card(p)) && (await has(p, "#view [data-s-bg]")),
        `E6 ${Z}: open needs: the cards and "From CRM", no empty card`,
        { cards: nc }
      );
      await view(p, "table");
      const nt = await p.locator("#view .o01tb.needs a.o01tr").count();
      await view(p, "cards");
      say(nt > 0 && !(await card(p)), `E6 ${Z}: the table stays`, { rows: nt });
      await p.evaluate(async () => {
        const X = window.moonshine.O01X;
        X.needs.splice(0, X.needs.length);
        X.save("needs");
        if (window.moonshine.AppStore && window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
      });
      await redraw(
        p
      ); /* in the page, no reload (the red run, sample mode, read no "No need yet" after a reload: step 29 of logs/red-drive-needs-empty.log) */
      say(
        (await has(p, "#view [data-e29-needs]")) && !(await card(p)),
        `E6 ${Z}: no need at all: "No need yet" stays, no empty card`,
        { e29: await has(p, "#view [data-e29-needs]") }
      );
    });
    say(!W.errs.length, `${Z} no page error`, W.errs);
    say(!W.outside.length, `${Z} no call outside localhost`, W.outside);
    if (W.other.length)
      console.log(`INFO ${Z} other /api routes answered 404 by the test: ${[...new Set(W.other)].join(", ")}`);
    await p.close();
  }
clearTimeout(kill);
await b.close();
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
