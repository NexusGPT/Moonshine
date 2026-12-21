// Every route under /api/v3/state is answered from memory by this test (the store), as drive-need-close.mjs does; a request to a host that is not
// localhost is aborted; any other /api route is answered 404 and listed, except in real mode the read-only GET routes of the copy of CRM, which go to the
// local front (the invented database), and its people query (POST /api/v3/copy/people, a read). Invented data only: three invented needs ("Invented Need Alpha", "Invented Need Beta", "Invented Need Gamma")
// and three invented people ("Invented One", "Invented Two", "Invented Three"). Every address carries nopdl=1.
// Steps: read the figures (the "Furthest step" tile, the "In a need" view count, the "Needs" columns of the three people); close Alpha (in the sample
// 1440 world through the real Close need popup of the Needs page, elsewhere in the page's data as the Needs page stores it); reload; read again; then reopen.
// OUT=<folder> writes the pictures. SIZES, MODES narrow a run. FILES=<folder> serves screen-people.js, screen-person.js, screen-profile.js, reason.js
// from that folder (the red run on fba136b6 without touching the working copy).
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const SAMPLE = process.env.APP_BASE || "http://localhost:5263/app/ui/index.html",
  REALB = process.env.APP_REAL || "http://localhost:5264/app/ui/index.html";
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const FILES = process.env.FILES || "";
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number)),
  MODES = (process.env.MODES || "sample,real").split(",");
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 560000);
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
  contacted: 0,
  domain: "",
  found: 0,
  g: 0,
  interview: 0,
  kept: 0,
  last_run: "today 07:00",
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
const PEOPLE = [1, 2, 3].map(k => ({
  id: "inv-op-" + k,
  name: "Invented Person " + ["One", "Two", "Three"][k - 1],
  short: "Invented " + ["One", "Two", "Three"][k - 1],
  score: 60 + k,
  positions: [{ title: "Invented Role " + k, company: "Invented Company" }],
  skills: [],
  languages: [],
  education: [],
  evaluation: [],
  years_total: 5,
  location: "Invented Town",
  src: "search",
  pdl: true
})); /* pdl: a found person, the kind real mode keeps (data.js line 50) */
/* Alpha holds One (Contacted) and Two (Contacted); Beta holds One (Replied) and Three (Sourced); Gamma holds nobody */
const NEEDS = [
  {
    need: "Invented Need Alpha",
    client: "Invented Client One",
    added: [
      { id: "inv-op-1", s: 2, sc: null, at: "1 December" },
      { id: "inv-op-2", s: 2, sc: null, at: "1 December" }
    ]
  },
  {
    need: "Invented Need Beta",
    client: "Invented Client One",
    added: [
      { id: "inv-op-1", s: 3, sc: null, at: "1 December" },
      { id: "inv-op-3", s: 0, sc: null, at: "1 December" }
    ]
  },
  { need: "Invented Need Gamma", client: "Invented Client Two", added: [] }
];
const A = "Invented Need Alpha";
async function world(mode, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(6000);
  const W = { p, mode, base: mode === "real" ? REALB : SAMPLE, errs: [], outside: [], other: [], db: {} };
  p.on("pageerror", e => W.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      W.outside.push(new URL(r.request().url()).hostname);
      r.abort();
    }
  );
  if (FILES)
    await p.route(/\/app\/app\/ui\/(screen-people|screen-person|screen-profile|reason)\.js(\?|$)/, r => {
      const f = new URL(r.request().url()).pathname.split("/").pop();
      r.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(FILES, f), "utf8") });
    });
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        U = new URL(q.url()),
        pa = U.pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm")
        return mode === "real"
          ? J(200, { mode: "real", available: false, reason: "no CRM in this test" })
          : J(404, { error: { code: "not-found", message: "sample mode in this test" } });
      if (/crm/i.test(pa)) return J(503, { error: { code: "unavailable", message: "no CRM in this test" } });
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
          : J(404, { error: { code: "not-found", message: "no document" } });
      }
      if (
        mode === "real" &&
        ((q.method() === "GET" && (pa === "/api/v3/copy" || pa.startsWith("/api/v3/copy/"))) ||
          (q.method() === "POST" && pa === "/api/v3/copy/people"))
      )
        return r.continue(); /* reads of the copy (the people list is a POST query) */
      if (pa.startsWith("/api/v3/copy/") && q.method() !== "GET")
        return J(200, { available: false, reason: "not in this test" });
      W.other.push(q.method() + " " + pa);
      return J(404, { error: { code: "not-found", message: "not answered in this test" } });
    }
  );
  await go(W, "o01-home");
  await p.evaluate(
    async ({ ns, ps, bn }) => {
      const X = window.moonshine.O01X,
        ST = window.moonshine.AppStore;
      ns.forEach(x => X.needs.push({ ...bn, ...x, i: X.needs.length }));
      X.save("needs");
      const my = ST.get("ui.people", { person: null, w: null, removed: {}, crm: [], seq: [], dups: {} }, 1);
      my.added = (my.added || []).concat(ps);
      ST.save("ui.people");
      if (ST.flush) await ST.flush();
    },
    { ns: NEEDS, ps: PEOPLE, bn: BASEN }
  );
  return W;
}
async function go(W, view) {
  await W.p.goto(W.base + `?view=${view}&nopdl=1&chrome=0`, { waitUntil: "load" });
  await W.p.waitForTimeout(1500);
}
const shot = async (W, f) => {
  if (OUT)
    await W.p.screenshot({
      path: path.join(OUT, `${W.mode}-${W.p.viewportSize().width}x${W.p.viewportSize().height}-${f}.png`)
    });
};
const rowSel = nm => `.o01pp-page [data-t-row]:has(b:text-is("${nm}"))`;
/* the People figures: the tile "Furthest step" (its "N needs"), the count of the view "In a need", and per person the "Needs" columns */
async function figures(W) {
  const p = W.p;
  await go(W, "o01-people");
  await p.evaluate(() => {
    const T = window.moonshine.O01PEOPLE && window.moonshine.O01PEOPLE.T;
    if (T && T.state && T.state.hide && T.state.hide.delete) {
      ["count", "best", "status"].forEach(c => T.state.hide.delete(c));
      window.moonshine.APP.redraw();
    }
  });
  await p.waitForTimeout(700);
  return p.evaluate(
    ns => {
      const q = s => document.querySelector(s),
        tile = [...document.querySelectorAll(".o01pp-strip .o01pp-kh")].find(x => /Furthest step/.test(x.innerText)),
        chip = q('[data-t-view="inneed"] em.num');
      const per = {};
      ns.forEach(nm => {
        const r = [...document.querySelectorAll(".o01pp-page [data-t-row]")].find(x =>
          [...x.querySelectorAll("b")].some(bb => bb.innerText.trim() === nm)
        );
        if (!r) {
          per[nm] = null;
          return;
        }
        const nds = [...r.querySelectorAll(".o01pp-nd")].map(x => (x.querySelector(".e") || x).innerText.trim()),
          more = [...r.querySelectorAll(".o01pp-more")].map(x => x.getAttribute("data-tip") || ""),
          cnt = r.querySelector(".o01pp-cnt");
        per[nm] = {
          needs: nds.concat(more.map(t => t.replace(/^Also in /, ""))).join(", "),
          count: cnt ? +cnt.innerText : null,
          step: [...r.querySelectorAll(".pill")]
            .filter(x => !x.classList.contains("o01pp-dnc"))
            .map(x => x.innerText.trim())
            .join("|")
        };
      });
      return {
        kp: window.moonshine.APP.P.filter(x => x && /^inv-op-/.test(x.id)).length,
        rows: document.querySelectorAll(".o01pp-page [data-t-row]").length,
        page: !!document.querySelector(".o01pp-page"),
        tile: tile ? (tile.querySelector("small") || {}).innerText : null,
        chip: chip ? +chip.innerText.replace(/\D/g, "") : null,
        per
      };
    },
    PEOPLE.map(x => x.short)
  );
}
/* the panel of a person on People: its needs (in order, with the pill of a closed one) and the picker of "Add to a need" */
async function panelOf(W, nm) {
  const p = W.p;
  await p.click(`${rowSel(nm)} b:text-is("${nm}")`);
  await p.waitForTimeout(600);
  const pn = await p.evaluate(() =>
    [...document.querySelectorAll(".o01pp-pn .o01pp-pnn")].map(a => ({
      t: (a.querySelector(".t b") || {}).innerText,
      closed: ((a.querySelector("[data-pp-closed]") || {}).innerText || "").trim()
    }))
  );
  await p.click(".o01pp-pn footer [data-pp-addone]");
  await p.waitForTimeout(500);
  const pick = await p.evaluate(() =>
    [...document.querySelectorAll(".o01pp-ndc:not(.new) .t b")].map(x => x.innerText.trim())
  );
  await p.click("[data-pp-shut]").catch(() => {});
  await p.waitForTimeout(300);
  return { pn, pick };
}
/* the person page (Full profile): the cards of "Scores by need" in order, the pill of a closed need, the count, the picker */
async function personOf(W, nm) {
  const p = W.p;
  await go(W, "o01-people");
  await p.click(`${rowSel(nm)} b:text-is("${nm}")`);
  await p.waitForTimeout(600);
  await p.click('.o01pp-pn footer [data-go="o01-person"]');
  await p.waitForTimeout(1200);
  const r = await p.evaluate(() => ({
    cards: [...document.querySelectorAll(".o01pn-card .o01pn-nt")].map(c => ({
      t: (c.querySelector("b") || {}).innerText,
      closed: ((c.querySelector("[data-pn-closed]") || {}).innerText || "").trim()
    })),
    cnt: +((document.querySelector(".o01pn-sh .cntb") || {}).innerText || -1)
  }));
  await p.click("[data-pn-add]");
  await p.waitForTimeout(500);
  r.pick = await p.evaluate(() => [...document.querySelectorAll(".o01pn-pick b")].map(x => x.innerText.trim()));
  await p.click("[data-pn-shut]").catch(() => {});
  await p.waitForTimeout(300);
  return r;
}
const today = p =>
  p.evaluate(() => {
    const d = new Date(),
      M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${d.getDate()} ${M[d.getMonth()]}`;
  });
async function closeData(W) {
  await W.p.evaluate(async nm => {
    const X = window.moonshine.O01X,
      x = X.needs.find(v => v.need === nm),
      d = new Date(),
      iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    x.closed = {
      outcome: "us",
      label: "Filled by us",
      note: "",
      day: iso,
      at: d.toISOString(),
      by: "Invented tester",
      was: x.state || "running"
    };
    x.state = "closed";
    X.save("needs");
    if (window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
  }, A);
}
async function closePopup(W) {
  const p = W.p,
    card = `#view article.o01nc:has(.tt b:text-is("${A}"))`;
  await go(W, "o01-needs");
  await p.click('[data-s-view="cards"]').catch(() => {});
  await p.waitForTimeout(300);
  await p.hover(card);
  await p.click(`${card} [data-nx-dots]`);
  await p.click('[data-nx-menu] button:has-text("Close the need")');
  await p.waitForTimeout(400);
  await p.click('.o01nx-ov label:has-text("Filled by us")');
  await p.waitForTimeout(150);
  await p.click(".o01nx-ov footer .btn.pri");
  await p.waitForTimeout(600);
  await p.evaluate(async () => {
    if (window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
  });
}
async function reopen(W) {
  await W.p.evaluate(async nm => {
    const X = window.moonshine.O01X,
      x = X.needs.find(v => v.need === nm);
    x.state = (x.closed && x.closed.was) || "running";
    delete x.closed;
    X.save("needs");
    if (window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
  }, A);
}
async function blk(name, f) {
  try {
    await f();
  } catch (e) {
    say(false, name + ": the block stopped", String(e).split("\n")[0].slice(0, 220));
  }
}
const nNeeds = t => +((/(\d+) needs?/.exec(t || "") || [])[1] || -1);

for (const mode of MODES)
  for (const [w, h] of SIZES) {
    const Z = `${mode} ${w}x${h}`,
      W = await world(mode, w, h),
      p = W.p,
      D = await today(p);
    let F0 = null,
      F1 = null;
    await blk(`${Z} before`, async () => {
      F0 = await figures(W);
      await shot(W, "1-people-open");
      say(
        F0.per["Invented One"] &&
          /Invented Need Alpha/.test(F0.per["Invented One"].needs) &&
          F0.per["Invented Two"] &&
          /Invented Need Alpha/.test(F0.per["Invented Two"].needs) &&
          F0.tile &&
          (F0.chip != null || mode === "sample"),
        `P1 ${Z} before: the three invented people show with Alpha in their needs; tile${mode === "real" ? " and chip" : ""} read`,
        F0
      );
    });
    await blk(`${Z} close`, async () => {
      if (mode === "sample" && w === 1440) await closePopup(W);
      else await closeData(W);
      const st = await p.evaluate(nm => {
        const x = window.moonshine.O01X.needs.find(v => v.need === nm);
        return x && x.state;
      }, A);
      say(
        st === "closed",
        `P1 ${Z} Alpha is closed ${mode === "sample" && w === 1440 ? "through the Close need popup of the Needs page" : "in the page's data as the Needs page stores it"}`,
        st
      );
    });
    await blk(`${Z} after close`, async () => {
      F1 = await figures(W);
      await shot(W, "2-people-closed");
      const o0 = F0.per["Invented One"],
        o1 = F1.per["Invented One"],
        t0 = F0.per["Invented Two"],
        t1 = F1.per["Invented Two"],
        h0 = F0.per["Invented Three"],
        h1 = F1.per["Invented Three"];
      say(
        nNeeds(F1.tile) === nNeeds(F0.tile) - 1,
        `P1 ${Z} the tile Furthest step counts one need less (Alpha held people)`,
        { before: F0.tile, after: F1.tile }
      );
      /* the view "In a need" is drawn over the copy of the CRM (real mode); the sample page has no such view, and holds only the people of this test */
      if (mode === "sample" && F0.chip == null && F1.chip == null)
        console.log(
          `FACT P1 ${Z}: the sample page draws no view "In a need"; the column "In needs" below carries the check`
        );
      else
        say(F1.chip === F0.chip - 1, `P1 ${Z} the view "In a need": Invented Two (only in Alpha) leaves it`, {
          before: F0.chip,
          after: F1.chip
        });
      say(
        o1 &&
          !/Invented Need Alpha/.test(o1.needs) &&
          /Invented Need Beta/.test(o1.needs) &&
          t1 &&
          !/Invented Need Alpha/.test(t1.needs),
        `P1 ${Z} the column "In needs" no longer names Alpha for Invented One and Invented Two; Beta stays`,
        { one: o1 && o1.needs, two: t1 && t1.needs }
      );
      say(
        o1 && t1 && h1 && o1.count === o0.count - 1 && t1.count === t0.count - 1 && h1.count === h0.count,
        `P1 ${Z} the column "Number of needs": One and Two one less, Three the same`,
        { before: [o0.count, t0.count, h0.count], after: [o1.count, t1.count, h1.count] }
      );
      say(
        o1 && t1 && o1.step === o0.step && (mode === "real" ? t1.step === "" && t0.step === "Contacted" : true),
        `P1 ${Z} the column "Furthest step": One keeps its step (Beta)${mode === "real" ? "; Two, in no open need, shows the empty value (no step pill) in place of Contacted" : " (sample: Two keeps the step of the sample need, not checked)"}`,
        { before: [o0.step, t0.step], after: [o1.step, t1.step] }
      );
    });
    await blk(`${Z} the panel and the picker on People`, async () => {
      await go(W, "o01-people");
      const one = await panelOf(W, "Invented One");
      await shot(W, "3-people-panel-closed");
      const three = await panelOf(W, "Invented Three");
      const ia = one.pn.findIndex(x => x.t === A),
        lastOpen = Math.max(...one.pn.map((x, i) => (x.closed ? -1 : i)));
      say(
        ia > -1 && one.pn[ia].closed === "Filled by us · " + D && ia > lastOpen,
        `P2 ${Z} the panel of Invented One keeps Alpha after the open needs with "Filled by us · ${D}"`,
        one.pn
      );
      say(
        !three.pick.includes(A) && three.pick.includes("Invented Need Gamma"),
        `P3 ${Z} the picker "Add to a need" on People offers no closed need (Alpha absent, Gamma there)`,
        three.pick
      );
    });
    await blk(`${Z} the person page`, async () => {
      const one = await personOf(W, "Invented One");
      await shot(W, "4-person-closed");
      const three = await personOf(W, "Invented Three");
      const ia = one.cards.findIndex(x => x.t === A),
        lastOpen = Math.max(...one.cards.map((x, i) => (x.closed ? -1 : i)));
      say(
        ia > -1 && one.cards[ia].closed === "Filled by us · " + D && ia > lastOpen,
        `P2 ${Z} the person page of Invented One shows Alpha after the open needs with "Filled by us · ${D}"`,
        one.cards
      );
      say(
        one.cnt === one.cards.filter(x => !x.closed).length && one.cnt === one.cards.length - 1,
        `P2 ${Z} the count beside "Scores by need" counts the open needs only`,
        { cnt: one.cnt, cards: one.cards.length }
      );
      say(
        !three.pick.includes(A) && three.pick.includes("Invented Need Gamma"),
        `P3 ${Z} the picker of the person page offers no closed need (Alpha absent, Gamma there)`,
        three.pick
      );
    });
    await blk(`${Z} reopen`, async () => {
      await reopen(W);
      const F2 = await figures(W);
      const fig = F =>
        JSON.stringify({
          tile: F.tile,
          chip: F.chip,
          per: F.per
        }); /* the figures (the number of drawn rows depends on the scroll, not on a need) */
      say(fig(F2) === fig(F0), `P1 ${Z} reopened: every figure is back`, { before: fig(F0), back: fig(F2) });
    });
    say(!W.errs.length && !W.outside.length, `P7 ${Z} no page error, no call outside localhost`, {
      errs: W.errs,
      outside: W.outside,
      other: [...new Set(W.other)].slice(0, 8)
    });
    await p.close();
  }
await b.close();
clearTimeout(kill);
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
