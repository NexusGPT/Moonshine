// node drive-job-width.mjs   One line per step: OK or BAD; exit 1 on any BAD or page error.
//   JW_SAMPLE=<address>  the app page of a front in sample mode (default APP_SAMPLE)
//   JW_REAL=<address>    the app page of a front in real mode (default APP_REAL)
//   JW_SHOTS=<folder>    (optional) save the Brief at 1440x900 and 1280x800 (sample mode)
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const SAMPLE = process.env.JW_SAMPLE || process.env.APP_SAMPLE,
  REAL = process.env.JW_REAL || process.env.APP_REAL,
  SHOTS = process.env.JW_SHOTS || "";
if (!SAMPLE || !REAL) {
  console.log("BAD JW_SAMPLE and JW_REAL must be set");
  process.exit(2);
}
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 300000);
let bad = 0,
  n = 0;
const errs = [];
const say = (ok, name, info) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(2) +
      " " +
      name +
      (ok ? "" : " -> " + JSON.stringify(info).slice(0, 400))
  );
};
const b = await chromium.launch({ headless: true });
/* the measure: the right edge of the widest drawn text line of the Job (the drawn view when there is one, else the Job's own text), against the right
   edge of the card's title line ("Job"); whether the text has a line long enough to wrap; whether any text box hides part of its text */
const measure = () => {
  const head = [...document.querySelectorAll(".ned-ph")].find(h => /^\s*Job\s*$/.test(h.textContent));
  if (!head) return { err: "no Job title line" };
  const row = head.closest(".ned-b"),
    v = row.querySelector("[data-o01bt]"),
    j = row.querySelector(".ned-job"),
    src = v && v.offsetParent ? v : j;
  if (!src) return { err: "no Job text" };
  let right = 0,
    lines = 0,
    wraps = false;
  const w = document.createTreeWalker(src, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) {
    if (!t.textContent.trim()) continue;
    const r = document.createRange();
    r.selectNodeContents(t);
    const rs = [...r.getClientRects()].filter(x => x.width > 0);
    rs.forEach(x => {
      right = Math.max(right, x.right);
      lines++;
    });
    if (new Set(rs.map(x => Math.round(x.top))).size > 1) wraps = true;
  }
  /* each wrapped line: the room left at its end against the width of the word that starts the next line (a line can end short only by that word) */
  const hr0 = head.getBoundingClientRect().right,
    breaks = [];
  {
    const w2 = document.createTreeWalker(src, NodeFilter.SHOW_TEXT);
    for (let t = w2.nextNode(); t; t = w2.nextNode()) {
      const re = /\S+/g,
        ws = [];
      let m;
      while ((m = re.exec(t.textContent))) {
        const r = document.createRange();
        r.setStart(t, m.index);
        r.setEnd(t, m.index + m[0].length);
        const x = r.getBoundingClientRect();
        if (x.width) ws.push({ top: Math.round(x.top), left: x.left, right: x.right, w: x.width, s: m[0] });
      }
      for (let i = 1; i < ws.length; i++)
        if (ws[i].top > ws[i - 1].top)
          breaks.push({ room: Math.round(hr0 - ws[i - 1].right), next: ws[i].s, nextW: Math.round(ws[i].w) });
    }
  }
  const hr = head.getBoundingClientRect().right,
    cut = [...src.querySelectorAll("*")].concat([src]).filter(e => {
      const cs = getComputedStyle(e);
      return (cs.overflow === "hidden" || cs.overflowX === "hidden") && e.scrollWidth > e.clientWidth + 1;
    }).length;
  return {
    breaks,
    boxGap: Math.round(hr - src.getBoundingClientRect().right),
    gap: Math.round(hr - right),
    headRight: Math.round(hr),
    textRight: Math.round(right),
    lines,
    wraps,
    via: src === v ? "view" : "job",
    cut,
    side: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
};
for (const [mode, base] of [
  ["sample", SAMPLE],
  ["real", REAL]
])
  for (const [wd, ht] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const ctx = await b.newContext({ viewport: { width: wd, height: ht } }),
      pg = await ctx.newPage();
    pg.setDefaultTimeout(8000);
    pg.on("pageerror", e => errs.push(`PAGEERROR ${mode} ${wd} ${String(e).slice(0, 200)}`));
    const u = new URL(base);
    u.search = "view=o01-need&tab=brief&chrome=0&nopdl=1" + (mode === "sample" ? "&nostore=1" : "");
    await pg.goto(u.toString(), { waitUntil: "load" });
    try {
      await pg.waitForSelector(".ned-job", { state: "attached" });
    } catch (e) {
      /* measured below: no Job text */
    }
    await pg.waitForTimeout(1500);
    const r = await pg.evaluate(measure);
    say(
      !r.err && Math.abs(r.boxGap) <= 1,
      `${mode} ${wd}x${ht}: the Job text box ends on the card's right inset (within 1 px)`,
      r
    );
    say(!r.err && r.side <= 0, `${mode} ${wd}x${ht}: nothing of the page goes sideways`, r.side);
    say(!r.err && r.cut === 0, `${mode} ${wd}x${ht}: no Job text is cut`, r.cut);
    if (SHOTS && mode === "sample") {
      fs.mkdirSync(SHOTS, { recursive: true });
      await pg.evaluate(() => {
        const h = [...document.querySelectorAll(".ned-ph")].find(x => /^\s*Job\s*$/.test(x.textContent));
        if (h) h.scrollIntoView({ block: "start" });
      });
      const f = path.join(SHOTS, `brief-${wd}x${ht}.png`);
      await pg.screenshot({ path: f });
      console.log("SHOT " + f);
    }
    await ctx.close();
  }
/* the panel's Place and Expertise as the copy's answer kept on the need gives them (n.bq; sample mode): a glued place key shows its country, an expertise
   of "-1" (CRM's "none", kept as text by the copy) shows "Not in CRM" as an empty value does. The answer is set on the open need, then a field is
   opened and closed with Escape so the card draws again. A field the CRM holds no value for has no line of its own: it is named in the card's one
   folded line "Not in the CRM: ..." ([data-s-fold]), so its value is read there when it has no line. */
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  pg.on("pageerror", e => errs.push("PAGEERROR panel " + String(e).slice(0, 200)));
  const u = new URL(SAMPLE);
  u.search = "view=o01-need&tab=brief&chrome=0&nopdl=1&nostore=1";
  await pg.goto(u.toString(), { waitUntil: "load" });
  await pg.waitForTimeout(1500);
  try {
    await pg.evaluate(() => {
      window.moonshine.O01X.open.bq = { place: "worldeuropebelgium", expertise: "-1" };
    });
    await pg.click('[data-s-ced="team"]');
    await pg.waitForTimeout(300);
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(600);
    const r = await pg.evaluate(() =>
      ["place", "expertise"].map(k => {
        const e = document.querySelector(`[data-s-cl="${k}"] .v`);
        if (e) return e.textContent.trim();
        const f = document.querySelector(`[data-s-fold] [data-s-fk="${k}"]`);
        return f ? f.closest("[data-s-fold]").getAttribute("data-s-fold") : null;
      })
    );
    say(
      r[0] === "Belgium" && r[1] === "Not in the CRM",
      'the panel shows Place "Belgium" for worldeuropebelgium and Expertise "Not in the CRM" for -1',
      r
    );
  } catch (e) {
    say(false, "the panel steps ran", String(e).slice(0, 200));
  }
  await ctx.close();
}
await b.close();
clearTimeout(kill);
errs.forEach(e => console.log("ERR " + e));
if (errs.length) bad++;
console.log(`${bad ? "BAD" : "OK"} drive-job-width: ${n} steps, ${bad} bad, ${errs.length} page errors`);
process.exit(bad ? 1 : 0);
