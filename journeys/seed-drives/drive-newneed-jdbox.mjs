// node drive-newneed-jdbox.mjs   The job description box of New need fills its card.
// column about 20 characters wide. Cause: a style rule of 6 Dec (4dd4a347) reused the class of the box, which became an inline block as wide as
// a field's default. This test MEASURES the box in every tab that holds the description, in sample and real mode, at both sizes.
// Environment: APP_BASE (sample mode copy), APP_REAL (real mode over the invented database). No live call: AI routes and every address off
// this computer are aborted; nothing is stored (nostore=1), no people search (nopdl=1).
import "./lib/env.mjs";
import path from "node:path";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BASES = {
  sample: process.env.APP_BASE || "http://localhost:5309/app/ui/index.html",
  real: process.env.APP_REAL || "http://localhost:5310/app/ui/index.html"
};
const JD =
  "Invented job description: a business analyst for a digital project in a production environment. The goal of the project is to improve the short term planning of the operations, mainly in the first steps of manufacturing.";
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 240000);
const b = await chromium.launch({ headless: true });
let n = 0,
  bad = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(2) +
      " " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 300))
  );
};
for (const mode of ["sample", "real"])
  for (const [w, h] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const at = `${mode} ${w}x${h}`;
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.setDefaultTimeout(8000);
    const errs = [];
    p.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
    try {
      await p.route(
        u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
        r => r.abort()
      );
      await p.route("**/api/v3/ai/**", r => r.abort());
      await p.goto(BASES[mode] + "?view=o01-newneed&nopdl=1&nostore=1", { waitUntil: "load" });
      await p.waitForTimeout(1200);
      const c = await p.locator(".o01nn-cl[data-s-client]").count();
      if (c) await p.click(".o01nn-cl[data-s-client] >> nth=0");
      else await p.click("[data-s-pool]");
      await p.waitForTimeout(300);
      await p.click("[data-s-next]");
      await p.waitForTimeout(500);
      const tabs = await p.evaluate(() => [...document.querySelectorAll("[data-s-tab]")].map(e => e.dataset.sTab));
      let seen = 0;
      for (const t of tabs) {
        await p.click(`[data-s-tab="${t}"]`).catch(() => {});
        await p.waitForTimeout(300);
        if (!(await p.locator("[data-s-jd]").count())) continue;
        seen++;
        await p.fill("[data-s-jd]", JD);
        await p.waitForTimeout(300);
        const r = await p.evaluate(() => {
          const d = document.querySelector("#view .o01nn-doc"),
            q = d && d.querySelector(".o01nn-q"),
            t = q && q.querySelector("textarea"),
            hl = q && q.querySelector(".o01nn-hl");
          if (!q || !t || !hl) return null;
          const R = e => e.getBoundingClientRect();
          const rg = document.createRange();
          rg.selectNodeContents(hl);
          const lines = new Set([...rg.getClientRects()].map(x => Math.round(x.top)))
            .size; /* the lines the TEXT takes, not the height of its box */
          return {
            card: Math.round(R(d).width),
            box: Math.round(R(q).width),
            field: Math.round(R(t).width),
            layer: Math.round(R(hl).width),
            left: Math.round(R(q).left - R(d).left),
            right: Math.round(R(d).right - R(q).right),
            lines,
            display: getComputedStyle(q).display
          };
        });
        say(
          !!r &&
            r.box >= r.card - 40 &&
            r.field === r.box &&
            r.layer === r.box &&
            Math.abs(r.left - r.right) <= 2 &&
            r.left >= 12 &&
            r.left <= 20,
          `${at}, tab ${t}: the description's box, its field and its highlight layer fill the card (equal insets of 12 to 20 px on both sides)`,
          r
        );
        say(!!r && r.lines <= 4, `${at}, tab ${t}: a text of 35 words takes at most 4 lines`, r);
      }
      say(seen >= 1, `${at}: at least one tab holds the job description`, { tabs, seen });
      say(errs.length === 0, `${at}: no page error`, errs.slice(0, 2));
    } catch (e) {
      say(false, `${at}: the steps ran`, String(e).split("\n")[0].slice(0, 200));
    }
    await p.close();
  }
await b.close();
clearTimeout(kill);
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
