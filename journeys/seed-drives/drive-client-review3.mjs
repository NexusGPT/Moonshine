// A client is reached as a recruiter does: the clients list, a click on a line, the panel's "Open the page". MODES=real (default; the page with
// nostore=1 draws no client: the app's copy of the CRM is read only by a signed-in page); SAMPLE_BASE: the front with nostore=1 (MODES=sample),
// REAL_BASE: the front over the invented database. SIZES=1440x900,1280x800. SHOTS=<folder> keeps pictures.
// PAST_REAL=<name>: a client whose needs are all past (the sample holds none: without it the past-only line is checked on the clients listed).
// C6  Candidates: a click on a person opens the person's panel BESIDE the client's list (the client page stays; the list narrows); Esc closes it, same tab, same scroll.
// C10 Overview's middle card never says "No need for this client yet" when the Needs tab counts a need; with only past needs it says "No open need. N past need(s) ..."
//     with the Needs tab's number and a button to the Needs tab.
// C11 After a tab switch no scroll is kept from the tab before (every scroller around the client page at 0).
// Invented data only; every address carries nopdl=1; every request leaving this machine is refused. Each line "OK" or "BAD"; the last line is RESULT.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const MODES = (process.env.MODES || "real").split(","),
  SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const BASES = {
  sample: process.env.SAMPLE_BASE || "http://localhost:5391/app/ui/index.html",
  real: process.env.REAL_BASE || "http://localhost:5392/app/ui/index.html"
};
const SHOTS = process.env.SHOTS || "";
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 560000);
const b = await chromium.launch({ headless: true });
let n = 0,
  bad = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600)));
};
async function client(mode, [w, h], idx) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  const errs = [],
    out = [];
  pg.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) out.push(u.hostname);
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.goto(BASES[mode] + `?view=o01-clients${mode === "sample" ? "&nostore=1" : ""}&nopdl=1`, {
    waitUntil: "load"
  });
  await pg.waitForTimeout(2500);
  if (typeof idx === "string") {
    await pg.fill("#view input[data-t-q]", idx);
    await pg.waitForTimeout(
      1800
    ); /* takeover-c: a client by its invented name, typed in the list's find box, the line whose name is exactly it */
    const k = await pg.evaluate(
      nm =>
        [...document.querySelectorAll("#view [data-t-row]")].findIndex(r =>
          [...r.querySelectorAll("b")].some(b => b.innerText.trim() === nm)
        ),
      idx
    );
    if (k < 0) return { ctx, pg, errs: errs.concat(["no line named " + idx]), out };
    await pg.locator("#view [data-t-row]").nth(k).click();
    await pg.waitForTimeout(700);
    await pg.click("#view [data-cls-page]");
    await pg.waitForTimeout(1800);
    return { ctx, pg, errs, out };
  }
  const rows = pg.locator("#view [data-t-row]");
  if (idx >= (await rows.count())) {
    await ctx.close();
    return null;
  } /* fewer clients listed than asked */
  await rows.nth(idx).click();
  await pg.waitForTimeout(700);
  await pg.click("#view [data-cls-page]");
  await pg.waitForTimeout(1800);
  return { ctx, pg, errs, out };
}
const tabCount = (pg, t) =>
  pg.evaluate(t => {
    const b = document.querySelector(`#view [data-cl2-tab="${t}"]`);
    const m = b && (b.textContent || "").match(/(\d[\d,]*)\s*$/);
    return m ? +m[1].replace(/,/g, "") : null;
  }, t);
for (const mode of MODES)
  for (const size of SIZES) {
    const Z = `${mode} ${size.join("x")}`;
    /* C10: the first clients of the list */
    let pastSeen = false;
    const PAST = {
      sample: process.env.PAST_SAMPLE || "",
      real: process.env.PAST_REAL || ""
    }; /* one invented client per mode whose only need is past, when the data holds one */
    for (const idx of [0, 1, 2, 3, 4, 5, 6, 7, PAST[mode]].filter(x => x !== "")) {
      if (typeof idx === "number" && idx > 1 && pastSeen) continue;
      const P = await client(mode, size, idx);
      if (!P) continue;
      const pg = P.pg; /* clients 3 to 8: read only until one with past needs only is found */
      const r = await pg.evaluate(() => {
        const v = document.querySelector("#view"),
          on = v && v.querySelector("[data-cl2-panel]");
        const txt = on ? on.innerText.replace(/\s+/g, " ") : "";
        const pl = v && v.querySelector("[data-cl2-pastline]");
        const ec = v && v.querySelector("[data-e29-empty] h3, [data-e29-empty] p");
        return {
          url: location.search,
          card: ec
            ? [...v.querySelectorAll("[data-e29-empty] h3, [data-e29-empty] p")]
                .map(x => x.innerText.trim())
                .join(" | ")
                .slice(0, 160)
            : null,
          says: /No need for this client yet/.test(txt),
          past: pl ? pl.innerText.trim() : null,
          btn: !!(v && v.querySelector('[data-cl2-state="pastonly"] [data-cl2-quick="needs"]'))
        };
      });
      const nN = await tabCount(pg, "needs");
      say(
        /view=o01-client/.test(r.url) &&
          !(r.says && nN > 0) &&
          (r.past == null || (new RegExp(`^No open need\\. ${nN} past need`).test(r.past) && r.btn)) &&
          (typeof idx !== "string" || mode !== "real" || r.past != null) &&
          P.errs.length === 0,
        `C10 ${Z} client ${typeof idx === "string" ? "with past needs only" : idx + 1}: the Overview never says "No need for this client yet" while the Needs tab counts ${nN}; a past-only client reads its count`,
        { says: r.says, card: r.card, needsTab: nN, past: r.past, btn: r.btn, errs: P.errs }
      );
      if (r.past) pastSeen = true;
      if (r.past) {
        if (SHOTS) {
          fs.mkdirSync(SHOTS, { recursive: true });
          await pg.screenshot({ path: path.join(SHOTS, `c10-overview-past-${mode}-${size.join("x")}.png`) });
        }
        await pg.click('#view [data-cl2-state="pastonly"] [data-cl2-quick="needs"]');
        await pg.waitForTimeout(600);
        const on = await pg.evaluate(() =>
          (document.querySelector('#view [data-cl2-tab][aria-selected="true"]') || {}).dataset
            ? document.querySelector('#view [data-cl2-tab][aria-selected="true"]').dataset.cl2Tab
            : null
        );
        say(
          on === "needs",
          `C10 ${Z} client ${typeof idx === "string" ? "with past needs only" : idx + 1}: the card's button opens the Needs tab`,
          { on }
        );
      }
      /* C11: scroll the page, switch to Conversations: every scroller around the page at 0 */
      /* the sample's Overview is short: a low window (360 px) makes it scroll, then the window is set back */
      if (idx === 0) {
        await pg.setViewportSize({ width: size[0], height: 360 });
        await pg.waitForTimeout(300);
        await pg.evaluate(() => {
          const v = document.querySelector("#view");
          for (let e = v.querySelector("[data-cl2-panel]") || v; e && e !== document.body; e = e.parentElement) {
            if (e.scrollHeight > e.clientHeight + 20) e.scrollTop = 120;
          }
          if (document.scrollingElement) document.scrollingElement.scrollTop = 120;
        });
        const before = await pg.evaluate(() => {
          let m = 0;
          const v = document.querySelector("#view");
          for (let e = v.querySelector("[data-cl2-panel]") || v; e && e !== document.body; e = e.parentElement)
            m = Math.max(m, e.scrollTop);
          return Math.max(m, document.scrollingElement ? document.scrollingElement.scrollTop : 0);
        });
        await pg.click('#view [data-cl2-tab="conversations"]');
        await pg.waitForTimeout(800);
        const after = await pg.evaluate(() => {
          const v = document.querySelector("#view"),
            p = v.querySelector("[data-cl2-panel]");
          const sc = [];
          for (let e = p || v; e && e !== document.body; e = e.parentElement)
            if (e.scrollTop) sc.push((e.className || e.tagName).toString().slice(0, 30) + ":" + e.scrollTop);
          if (document.scrollingElement && document.scrollingElement.scrollTop)
            sc.push("doc:" + document.scrollingElement.scrollTop);
          return sc;
        });
        if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `c11-conversations-${mode}-${size.join("x")}.png`) });
        say(
          before > 0 && after.length === 0 && P.errs.length === 0,
          `C11 ${Z}: after a scroll on Overview (${before} px) and a switch to Conversations, no scroll is kept`,
          { before, kept: after, errs: P.errs }
        );
        await pg.setViewportSize({ width: size[0], height: size[1] });
        await pg.waitForTimeout(300);
      }
      /* C6: Candidates, a click on a person */
      if (idx === 0) {
        await pg.click('#view [data-cl2-tab="candidates"]');
        await pg.waitForTimeout(900);
        const has = await pg.locator("#view [data-o01cl2t-person]").count();
        if (!has)
          say(
            true,
            `C6 ${Z}: no person line on the first client's Candidates tab (nothing to click): not shown in this mode`,
            { lines: has }
          );
        else {
          const w0 = await pg.evaluate(() => {
            const l = document.querySelector("#view [data-cl2-panel]");
            return l ? l.getBoundingClientRect().width : null;
          });
          await pg.locator("#view [data-o01cl2t-person]").first().click();
          await pg.waitForTimeout(1200);
          const r = await pg.evaluate(() => {
            const l = document.querySelector("#view [data-cl2-panel]"),
              pn = document.querySelector("#view aside.o01pn, #view [data-cl2-person]");
            return {
              url: location.search,
              panel: !!pn && pn.getBoundingClientRect().width > 100,
              w: l ? l.getBoundingClientRect().width : null
            };
          });
          if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `c6-person-panel-${mode}-${size.join("x")}.png`) });
          say(
            /view=o01-client/.test(r.url) && r.panel && r.w != null && w0 != null && r.w < w0 && P.errs.length === 0,
            `C6 ${Z}: a click on a person on Candidates opens the person's panel beside the client's list (the page stays, the list narrows)`,
            { url: r.url.replace(/^.*?(view=[^&]*).*$/, "$1"), panel: r.panel, w0, w: r.w, errs: P.errs }
          );
          /* takeover-c: the panel's next person comes from the client's own list; Esc closes it, same tab, same scroll; the expand opens the person's full page */
          if (r.panel && /view=o01-client/.test(r.url)) {
            const ids = await pg.evaluate(() => [
              ...new Set(
                [...document.querySelectorAll("#view [data-o01cl2t-person]")].map(x => x.dataset.o01cl2tPerson)
              )
            ]);
            const pl0 = await pg.evaluate(() => {
              const e = document.querySelector("#view [data-cl2-dock] .pf-position");
              return e ? e.innerText.trim() : null;
            });
            const nx = pg.locator('#view [data-cl2-dock] [data-pp-nav="1"]');
            if (ids.length > 1) {
              await nx.click();
              await pg.waitForTimeout(900);
            }
            const pl1 = await pg.evaluate(() => {
              const e = document.querySelector("#view [data-cl2-dock] .pf-position"),
                n = document.querySelector("#view [data-cl2-dock] header b");
              return { pg: e ? e.innerText.trim() : null, name: n ? n.innerText.trim() : null };
            });
            say(
              pl0 === `1 of ${ids.length}` &&
                (ids.length < 2 || pl1.pg === `2 of ${ids.length}`) &&
                /view=o01-client/.test(await pg.evaluate(() => location.search)),
              `C6 ${Z}: the panel's place and its next person come from the client's own list (${ids.length} people)`,
              { first: pl0, next: pl1.pg }
            );
            const sc0 = await pg.evaluate(() => {
              let m = [];
              for (
                let e = document.querySelector("#view [data-cl2-panel]");
                e && e !== document.body;
                e = e.parentElement
              )
                if (e.scrollTop) m.push(e.scrollTop);
              return m.join(",");
            });
            await pg.keyboard.press("Escape");
            await pg.waitForTimeout(500);
            const af = await pg.evaluate(() => {
              let m = [];
              for (
                let e = document.querySelector("#view [data-cl2-panel]");
                e && e !== document.body;
                e = e.parentElement
              )
                if (e.scrollTop) m.push(e.scrollTop);
              const l = document.querySelector("#view [data-cl2-panel]");
              return {
                dock: !!document.querySelector("#view [data-cl2-dock]"),
                tab: (document.querySelector('#view [data-cl2-tab][aria-selected="true"]') || { dataset: {} }).dataset
                  .cl2Tab,
                sc: m.join(","),
                w: l ? l.getBoundingClientRect().width : null,
                url: location.search
              };
            });
            say(
              !af.dock && af.tab === "candidates" && af.sc === sc0 && af.w === w0 && /view=o01-client/.test(af.url),
              `C6 ${Z}: Esc closes the panel: Candidates as it was, same scroll, the list at its width again`,
              { scroll: [sc0, af.sc], tab: af.tab, w: [w0, af.w] }
            );
            await pg.locator("#view [data-o01cl2t-person]").first().click();
            await pg.waitForTimeout(1500);
            await pg.locator("#view [data-cl2-dock] footer [data-pp-full]").click();
            await pg.waitForTimeout(1500);
            const fu = await pg.evaluate(() => ({
              url: location.search,
              h: (document.querySelector("#view h1, #view .o01pf-name, #view b") || {}).innerText || ""
            }));
            say(
              /view=o01-person/.test(fu.url) && P.errs.length === 0,
              `C6 ${Z}: the panel's expand opens the person's full page`,
              { url: fu.url.replace(/^.*?(view=[^&]*).*$/, "$1"), errs: P.errs }
            );
          }
        }
      }
      say(
        P.out.length === 0,
        `R ${Z} client ${typeof idx === "string" ? "with past needs only" : idx + 1}: no request left this machine`,
        P.out.slice(0, 3)
      );
      await P.ctx.close();
    }
    console.log(
      `NOTE ${Z}: a client with past needs only ${pastSeen ? "was found and checked" : "is not among the first 8 clients of the list: the past-only line is not shown in this mode"}`
    );
  }
clearTimeout(kill);
await b.close();
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
