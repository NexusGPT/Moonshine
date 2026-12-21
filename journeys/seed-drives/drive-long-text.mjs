// happened", a pasted job text of about 1,700 characters). Headless; both sizes (1440x900, 1280x800); MODES=sample,real (APP_BASE the
// sample front, REAL_BASE the front over the invented database; port 4000 for real is refused). Every AI route is played inside the page
// (no AI call); people-search and any address leaving localhost are aborted. Invented texts only. SHOTS=<folder> writes the captures.
// L1 a 1,700-character text is sent once to write-search, never to read-search; the played answer fills Location, Languages, Keywords (real mode; sample mode asks no AI)
// L2 a played 400 for the length says "This text is too long: 12,480 characters, at most 12,000. ..." and keeps the text; no read-search
// L3 a played 503 for a long text shows today's line, no read-search; for a short sentence read-search is still asked (today's way)
// L4 the long text is in the body size, folded to 4 lines, "Show all" unfolds it, "Show less" folds it; "Change" stays in view
// L5 a 60-character sentence looks as on the base: 17px, no fold, no "Show all"
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BASE = process.env.APP_BASE || "http://localhost:5471/app/ui/index.html",
  REALB = process.env.REAL_BASE || "http://localhost:5472/app/ui/index.html";
if (/:4000\//.test(REALB)) {
  console.log("REAL_BASE points at port 4000: refused");
  process.exit(2);
}
const SHOTS = process.env.SHOTS || "",
  MODES = (process.env.MODES || "sample,real").split(","),
  SIZES = [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 }
  ];
const W = vp => `${vp.width}x${vp.height}`;
const PARA =
  "Invented Harbour Logistics looks for a bid manager around Ghent who speaks Dutch and French, leads public tenders, writes offers and works with the sales team on railway and port projects; five years in procurement are asked. ";
const LONG = PARA.repeat(8).trim().slice(0, 1700),
  HUGE = PARA.repeat(60).slice(0, 12480),
  SHORT = "Bid manager around Ghent who speaks Dutch, public tenders ok.";
const ANS = {
  available: true,
  ms: 900,
  notes: ["No years were said."],
  search: null,
  check: { outcome: "off", dropped: 0, added: 0, offered: 0, ignored: 0, ms: 0 },
  fields: {
    loc: { inc: ["Ghent"] },
    lang: { inc: ["Dutch", "French"] },
    key: { inc: ["tender", "aanbesteding"], groups: [["tender", "aanbesteding", "appel d'offres"]], labels: ["Tender"] }
  }
};
const TOO = { error: { code: "invalid", message: "sentence is at most 12000 characters", field: "sentence" } };
const b = await chromium.launch({ headless: true });
const res = [];
const line = (ok, name, info) => {
  res.push(ok);
  console.log(`${ok ? "OK    " : "FAILED"} ${name}${!ok && info ? " :: " + String(info).slice(0, 700) : ""}`);
};
async function page(vp) {
  const pg = await b.newPage({ viewport: vp }),
    errs = [],
    calls = { write: [], read: [], other: 0 };
  pg.setDefaultTimeout(8000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  await pg.route(
    u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname),
    r => r.abort()
  ); /* never the paid search */
  await pg.route(
    u => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u.toString()) && !/^(data|blob):/.test(u.toString()),
    r => r.abort()
  );
  await pg.route("**/api/v3/ai/**", async r => {
    const u = r.request().url();
    let body = {};
    try {
      body = JSON.parse(r.request().postData() || "{}");
    } catch (e) {
      body = {};
    }
    if (/\/ai\/write-search/.test(u)) {
      calls.write.push(body);
      await new Promise(z => setTimeout(z, 300));
      const m = pg.__w || "ok";
      if (m === "400")
        return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify(TOO) }).catch(() => {});
      if (m === "503")
        return r
          .fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "unavailable", message: "played 503" } })
          })
          .catch(() => {});
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ANS) }).catch(() => {});
    }
    if (/\/ai\/read-search/.test(u)) {
      calls.read.push(body);
      return r
        .fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ available: false, reason: "played: not set up in this check" })
        })
        .catch(() => {});
    }
    calls.other++;
    return r
      .fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ available: false }) })
      .catch(() => {});
  });
  await pg.route("**/api/v3/autocomplete", r => {
    let q = {};
    try {
      q = JSON.parse(r.request().postData() || "{}");
    } catch (e) {
      q = {};
    }
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "intent-1",
        live: true,
        fields: [],
        identified: [],
        session: q.session || "00000000-0000-4000-8000-000000000001"
      })
    }).catch(() => {});
  });
  return { pg, errs, calls };
}
const open = async (pg, base, real, k) => {
  await pg.goto(
    real
      ? `${base}?view=o01-search&chrome=0&nopdl=1`
      : `${base}?view=o01-search&chrome=0&nostore=1&store=lt-${k}-${Date.now() % 1000000}&nopdl=1`,
    { waitUntil: "load" }
  );
  await pg.waitForTimeout(900);
};
const setText = async (pg, s) => {
  await pg.click("[data-s-q]");
  await pg.fill("[data-s-q]", s);
  await pg.locator("[data-s-q]").dispatchEvent("input");
  await pg.waitForTimeout(900);
};
const run = async pg => {
  await pg.click(".o01bx [data-s-run]");
  await pg.waitForSelector("[data-s-read]", { timeout: 15000 });
  await pg.waitForTimeout(500);
};
const look = pg =>
  pg.evaluate(() => {
    const s = document.querySelector("[data-s-sent]"),
      w = s && s.closest(".o01s-sent"),
      cs = s && getComputedStyle(s),
      more = document.querySelector("[data-lt-more]"),
      chg = document.querySelector("[data-s-edit]"),
      cr = chg && chg.getBoundingClientRect(),
      via = document.querySelector("[data-s-readvia]");
    return {
      text: s ? s.textContent : null,
      fs: cs ? cs.fontSize : null,
      lh: cs ? parseFloat(cs.lineHeight) : null,
      h: s ? s.getBoundingClientRect().height : null,
      bodyFs: getComputedStyle(document.body).fontSize,
      wrapCls: w ? w.className : "",
      more: more ? more.textContent.trim() : null,
      chg: cr
        ? {
            top: cr.top,
            bottom: cr.bottom,
            left: cr.left,
            right: cr.right,
            vw: innerWidth,
            vh: innerHeight,
            visible: cr.width > 0 && cr.height > 0
          }
        : null,
      via: via ? via.textContent.trim() : null,
      read: (document.querySelector("[data-s-read]") || {}).innerText || ""
    };
  });
const shot = async (pg, n) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await pg.screenshot({ path: path.join(SHOTS, n + ".png") });
};
const LINE_OLD = "The AI reading was not available; the marks of the box were used.";
const LINE_LONG =
  "This text is too long: 12,480 characters, at most 12,000. Shorten it or start a need from the job description.";
for (const mode of MODES)
  for (const vp of SIZES) {
    const base = mode === "real" ? REALB : BASE,
      real = mode === "real",
      Z = `${mode} ${W(vp)}`;
    /* L1 + L4 */
    {
      const { pg, errs, calls } = await page(vp);
      try {
        await open(pg, base, real, "l1");
        await setText(pg, LONG);
        await run(pg);
        const L = await look(pg);
        const f1 = [];
        if (!real) {
          if (calls.write.length || calls.read.length)
            f1.push(`AI calls in sample mode: write ${calls.write.length}, read ${calls.read.length}`);
        } else {
          if (calls.write.length !== 1) f1.push("write calls " + calls.write.length);
          if (calls.write[0] && calls.write[0].sentence !== LONG)
            f1.push("sent text differs, length " + String(calls.write[0].sentence || "").length);
          if (calls.read.length) f1.push("read-search calls " + calls.read.length);
          for (const v of ["Ghent", "Dutch", "French", "tender"]) if (!L.read.includes(v)) f1.push("not filled: " + v);
        }
        if (L.via) f1.push("a line under the box: " + L.via);
        if (errs.length) f1.push(errs.join(" | "));
        line(
          !f1.length,
          real
            ? `L1 ${Z} a 1,700-character text: one write-search call, no read-search, Location, Languages and Keywords filled`
            : `L1 ${Z} a 1,700-character text: sample mode asks no AI (the box's own reader reads it)`,
          f1.join("; ")
        );
        const f4 = [];
        if (L.fs !== L.bodyFs) f4.push(`font ${L.fs}, body ${L.bodyFs}`);
        if (!(L.h <= L.lh * 4 + 1 && L.h >= L.lh * 4 - 1)) f4.push(`folded height ${L.h}, 4 lines ${L.lh * 4}`);
        if (L.more !== "Show all") f4.push("button " + L.more);
        if (!L.chg || !L.chg.visible || L.chg.bottom > L.chg.vh || L.chg.right > L.chg.vw || L.chg.top < 0)
          f4.push("Change not in view " + JSON.stringify(L.chg));
        await shot(pg, `long-folded-${mode}-${W(vp)}`);
        if (L.more === "Show all") {
          await pg.click("[data-lt-more]");
          await pg.waitForTimeout(300);
          const O = await look(pg);
          if (!(O.h > L.lh * 8)) f4.push("unfolded height " + O.h);
          if (O.more !== "Show less") f4.push("button after Show all " + O.more);
          await shot(pg, `long-open-${mode}-${W(vp)}`);
          await pg.click("[data-lt-more]");
          await pg.waitForTimeout(300);
          const C = await look(pg);
          if (!(C.h <= L.lh * 4 + 1)) f4.push("height after Show less " + C.h);
          if (C.more !== "Show all") f4.push("button after Show less " + C.more);
        }
        line(
          !f4.length,
          `L4 ${Z} the long text in the body size, folded to 4 lines, Show all and Show less, Change in view`,
          f4.join("; ")
        );
      } catch (e) {
        line(false, `L1 L4 ${Z}`, e.message);
      }
      await pg.close();
    }
    /* L2 and L3 play the AI's answers: sample mode asks no AI (public/app/ui/screen.js readRun, AppStore.off), so they run in real mode */
    if (real) {
      /* L2 */
      {
        const { pg, calls } = await page(vp);
        try {
          pg.__w = "400";
          await open(pg, base, real, "l2");
          await setText(pg, HUGE);
          await run(pg);
          const L = await look(pg);
          const f = [];
          if (L.via !== LINE_LONG) f.push("line " + JSON.stringify(L.via));
          if (L.read.includes(LINE_OLD)) f.push("the old line shows");
          if (L.text !== HUGE) f.push("text not kept, length " + String(L.text || "").length);
          if (calls.read.length) f.push("read-search calls " + calls.read.length);
          await shot(pg, `too-long-${mode}-${W(vp)}`);
          line(
            !f.length,
            `L2 ${Z} a played 400 for the length: the too-long sentence with 12,480 and 12,000, text kept, no read-search`,
            f.join("; ")
          );
        } catch (e) {
          line(false, `L2 ${Z}`, e.message);
        }
        await pg.close();
      }
      /* L3 */
      {
        const { pg, calls } = await page(vp);
        try {
          pg.__w = "503";
          await open(pg, base, real, "l3");
          await setText(pg, LONG);
          await run(pg);
          const L = await look(pg);
          const f = [];
          if (L.via !== LINE_OLD) f.push("line " + JSON.stringify(L.via));
          if (calls.read.length)
            f.push(
              "read-search calls " +
                calls.read.length +
                " (lengths " +
                calls.read.map(x => String(x.sentence || "").length).join(",") +
                ")"
            );
          line(!f.length, `L3 ${Z} a played 503 for a long text: today's line, no read-search`, f.join("; "));
        } catch (e) {
          line(false, `L3 ${Z}`, e.message);
        }
        await pg.close();
      }
      {
        const { pg, calls } = await page(vp);
        try {
          pg.__w = "503";
          await open(pg, base, real, "l3s");
          await setText(pg, SHORT);
          await run(pg);
          const L = await look(pg);
          const f = [];
          if (L.via !== LINE_OLD) f.push("line " + JSON.stringify(L.via));
          if (calls.read.length !== 1) f.push("read-search calls " + calls.read.length);
          line(
            !f.length,
            `L3 ${Z} a played 503 for a short sentence: read-search asked once, today's line`,
            f.join("; ")
          );
        } catch (e) {
          line(false, `L3s ${Z}`, e.message);
        }
        await pg.close();
      }
    }
    /* L5 */
    {
      const { pg } = await page(vp);
      try {
        await open(pg, base, real, "l5");
        const s60 = SHORT.slice(0, 60);
        await setText(pg, s60);
        await run(pg);
        const L = await look(pg);
        const f = [];
        if (s60.length !== 60) f.push("sentence length " + s60.length);
        if (L.fs !== "17px") f.push("font " + L.fs);
        if (L.more !== null) f.push("a fold button");
        if (/o01lt/.test(L.wrapCls)) f.push("class " + L.wrapCls);
        line(!f.length, `L5 ${Z} a 60-character sentence: 17px as on the base, no fold`, f.join("; "));
      } catch (e) {
        line(false, `L5 ${Z}`, e.message);
      }
      await pg.close();
    }
  }
await b.close();
const bad = res.filter(x => !x).length;
console.log(`${res.length - bad} of ${res.length} checks passed`);
process.exit(bad ? 1 : 0);
