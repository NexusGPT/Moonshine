// (13:36) "problem in add window, we don't have the scale here from 0 to 10". The window is the need page's own add window, shared.
// Real mode (every route answered in the page, invented data, the AI answers played here: no live AI call) and sample mode, 1440x900 and 1280x800,
// mouse and keys. One line per step: OK or BAD; the last line: RESULT: <n> of <m> steps OK; <k> bad. APP_BASE (real) and APP_SAMPLE (sample).
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const REAL = process.env.APP_BASE || "http://localhost:5482/app/ui/index.html",
  SAMPLE = process.env.APP_SAMPLE || "http://localhost:5481/app/ui/index.html";
const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/newneed-keywords.json", import.meta.url), "utf8"));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 900000);
const OUT = process.env.AW_OUT || "",
  SIZES = (process.env.AW_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number)),
  MODES = (process.env.AW_MODES || "real,sample").split(",");
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600)));
};
const TEXT =
  "Invented Site Engineer for invented rail works. Four years on site. Dutch and French. Reports to the works manager.";
const DRAFT = [
  {
    name: "Invented rail works",
    type: "soft",
    weight: 60,
    assess: "Rail works on site",
    what: "Years on invented rail works"
  },
  { name: "Invented site safety", type: "soft", weight: 40, assess: "Safety on site", what: "Leads safety on site" }
];
const CL = (id, name) => ({
  id: "company:" + id,
  crmNumber: id,
  name,
  state: { code: 1, label: "Client" },
  town: null,
  sector: null,
  domain: null,
  owner: null,
  contacts: 0,
  needs: 1,
  openNeeds: 1,
  proposals: 0,
  lastContact: null,
  removedAt: null,
  lastContactType: null,
  sent: 0,
  accepted: 0,
  placedNow: 0,
  relationship: null,
  logo: null
});
async function open(mode, [w, h], st) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(6000);
  const errs = [];
  st.store = {};
  st.ai = [];
  p.on("pageerror", x => errs.push(String(x.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    r => {
      const q = r.request(),
        u = new URL(q.url()),
        pa = u.pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa.startsWith("/api/v3/ai/")) {
        st.ai.push(pa);
        return J(200, { title: null, criteria: st.crits || [], search: FX.search });
      }
      if (mode === "sample") return r.continue();
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/copy/clients")
        return J(200, {
          mode: "real",
          available: true,
          total: 1,
          offset: 0,
          limit: 50,
          clients: [CL("82001", "Invented Rail Works")]
        });
      if (pa.startsWith("/api/v3/copy/") || pa.startsWith("/api/v3/crm/"))
        return J(200, { mode: "real", available: false, reason: "not in this test" });
      if (pa === "/api/v3/state" && q.method() === "GET")
        return J(200, { docs: st.store, at: {}, me: { userId: "u-test", email: "invented.user@example.test" } });
      if (pa.startsWith("/api/v3/state/")) {
        const key = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          try {
            st.store[key] = JSON.parse(q.postData() || "{}").value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, at: "t1" });
        }
        return key in st.store
          ? J(200, { value: st.store[key], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document under this key" } });
      }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
    }
  );
  await p.goto(
    (mode === "sample" ? SAMPLE : REAL) +
      "?view=o01-newneed&nopdl=1&chrome=0" +
      (mode === "sample" ? "&nostore=1" : ""),
    { waitUntil: "load" }
  );
  await p.waitForTimeout(1500);
  p.errs = errs;
  return p;
}
const step = p => p.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step);
const clk = async (p, s) => {
  try {
    await p.click(s);
  } catch (e) {
    throw new Error("click " + s + ": " + String(e).split("\n")[0].slice(0, 100));
  }
};
const toCrit = async (p, mode) => {
  await clk(p, ".o01nn-cl[data-s-client] >> nth=0");
  await p.waitForTimeout(400);
  for (let k = 0; k < 3 && (await step(p)) !== "criteria"; k++) {
    if ((await step(p)) === "jd") {
      if (await p.locator('[data-s-tab="paste"]').count()) {
        await clk(p, '[data-s-tab="paste"]');
        await p.waitForTimeout(300);
      }
      await p.fill("[data-s-jd]", TEXT);
      await p.waitForTimeout(400);
    }
    await clk(p, "[data-s-next]");
    await p.waitForTimeout(1500);
  }
  for (let k = 0; k < 20 && (await p.locator(".o01nn-ar [data-s-crm]").count()); k++) {
    await p.locator(".o01nn-ar [data-s-crm]").first().click();
    await p.waitForTimeout(250);
  }
};
/* the card: rows, count, sum; the Weights card numbers; the add button in view with the card top */
const card = p =>
  p.evaluate(() => {
    const c = [...document.querySelectorAll("#view section.card")].find(s =>
      /Assessment criteria/.test((s.querySelector("h3") || {}).textContent || "")
    );
    if (!c) return { card: false };
    const bar = document.querySelector("#view .o01nn-foot, #view [data-s-next]"),
      barTop = bar ? (bar.closest(".o01nn-foot") || bar).getBoundingClientRect().top : innerHeight;
    const btn = c.querySelector("[data-s-addwin]"),
      bq = btn ? btn.getBoundingClientRect() : null,
      cq = c.getBoundingClientRect();
    const rows = [...c.querySelectorAll(".o01nn-ar")].map(r => ({
      id: r.dataset.sRow || "",
      name: ((r.querySelector("[data-s-cname]") || {}).textContent || "").trim(),
      must: r.classList.contains("must"),
      w: ((r.querySelector("[data-s-wv]") || {}).textContent || "").trim(),
      lib: !!r.querySelector("[data-s-libmust]")
    }));
    const wl = Object.fromEntries(
      [...document.querySelectorAll("#view .o01nn-wl > div")].map(d => [
        ((d.querySelector("em") || {}).textContent || "").trim(),
        ((d.querySelector("[data-s-wv]") || {}).textContent || "").trim()
      ])
    );
    return {
      card: true,
      rows,
      count: (c.querySelector(".cntb") || {}).textContent,
      sum: ((c.querySelector("[data-s-wsum]") || {}).textContent || "").trim(),
      wl,
      btn: !!btn,
      btnInView: !!bq && bq.top >= 0 && bq.bottom <= barTop && cq.top >= -2,
      chips: c.querySelectorAll(".o01nn-more [data-s-cown], .o01nn-more [data-s-cownm], .o01nn-more [data-s-cadd]")
        .length,
      draft: !!c.querySelector(".mh [data-s-read]"),
      line: ((c.querySelector("[data-s-wline]") || {}).textContent || "").trim(),
      text: c.innerText
    };
  });
const win = p =>
  p.evaluate(() => {
    const v = document.querySelector("#view .o01cr-veil"),
      w = v && v.querySelector("[data-cr-win]");
    if (!w) return { open: false };
    const cs = getComputedStyle(v),
      sc = w.querySelector("[data-cr-scale]");
    return {
      open: true,
      blur: cs.backdropFilter || cs.webkitBackdropFilter || "",
      bg: cs.backgroundColor,
      pick: !!w.querySelector("[data-tpl]"),
      lib: w.querySelectorAll("[data-libadd]").length,
      tiles: [...w.querySelectorAll("[data-tpl]")].map(x => x.dataset.tpl),
      scale: sc
        ? {
            title: ((sc.querySelector("[data-cr-scale-t]") || {}).textContent || "").trim(),
            steps: [...sc.querySelectorAll("[data-in='stps']")].map(x => x.value),
            plain: ((sc.querySelector("[data-cr-plain]") || {}).textContent || "").trim(),
            levels: sc.querySelectorAll("[data-in='lv']").length
          }
        : null,
      least: !!w.querySelector("[data-cr-least]"),
      ex: ((w.querySelector("[data-cr-ex]") || {}).textContent || "").trim(),
      order: ((w.querySelector("[data-cr-order]") || {}).textContent || "").trim(),
      line: ((w.querySelector("[data-cr-wline]") || {}).textContent || "").trim(),
      another: !!w.querySelector("[data-a='saveadd']"),
      text: w.innerText
    };
  });
const lev = (p, sel) =>
  p.evaluate(sel => {
    const b = document.querySelector(sel);
    if (!b) return null;
    const ls = [...b.querySelectorAll(".o01cr-lv")];
    return {
      title: ((b.querySelector("[data-cr-scale-t],[data-s-rscale-t]") || {}).textContent || "").trim(),
      fields: b.querySelectorAll("input, select, textarea").length,
      nums: ls.map(l => +((l.querySelector("b.num") || {}).textContent || -1)),
      rm: ls.filter(l => l.querySelector("[data-s-rmlv]")).map(l => +l.querySelector("b.num").textContent),
      texts: ls.map(l => ((l.querySelector("[data-s-ed='lv']") || {}).textContent || "").trim()),
      counts: ((b.querySelector("[data-cr-plain],[data-s-rplain]") || {}).textContent || "").trim()
    };
  }, sel);
const levOk = L =>
  !!L &&
  L.fields === 0 &&
  L.nums.join(",") === "0,3,5,7,10" &&
  !L.rm.includes(0) &&
  !L.rm.includes(10) &&
  L.title === "Scale from 0 to 10";
const same = c => {
  const sc = c.rows.filter(r => !r.must);
  return sc.every(r => c.wl[r.name] === r.w) && (!sc.length || c.sum === "100%");
};
const W = async p => p.waitForTimeout(450);
const STEPV = "7";
for (const mode of MODES)
  for (const sz of SIZES) {
    const tag = `${mode} ${sz[0]}`,
      keys = sz[0] === 1280;
    try {
      const st = {},
        p = await open(mode, sz, st);
      await toCrit(p, mode);
      await p.evaluate(() => {
        const r = document.querySelector("#view .scr");
        if (r) r.scrollTop = 0;
      });
      const card0 = await card(p);
      await p.evaluate(() => {
        const c = [...document.querySelectorAll("#view section.card")].find(s =>
          /Assessment criteria/.test((s.querySelector("h3") || {}).textContent || "")
        );
        c.scrollIntoView({ block: "start" });
      });
      await W(p);
      const c0 = await card(p);
      say(
        c0.card && c0.btn && c0.btnInView && c0.draft,
        `S1 ${tag}: "Add criteria" and "Draft from the job text" sit in the card head, in view with the card top`,
        { btn: c0.btn, inView: c0.btnInView, draft: c0.draft }
      );
      say(c0.chips === 0, `S2 ${tag}: the old line of quiet chips at the card foot is gone`, c0.chips);
      if (OUT && sz[0] === 1440 && mode === "sample")
        await p.screenshot({ path: path.join(OUT, "built-01-card-empty.png") });
      /* open by mouse (1440) or key N (1280) */
      if (keys) {
        await p.evaluate(() => document.activeElement && document.activeElement.blur());
        await p.keyboard.press("n");
      } else await clk(p, "#view [data-s-addwin]");
      await W(p);
      let w0 = await win(p);
      say(
        w0.open && /blur/.test(w0.blur) && w0.pick && w0.lib > 0,
        `S3 ${tag}: ${keys ? "key N" : "the button"} opens the window, darkened and blurred, with kinds and saved criteria`,
        { open: w0.open, blur: w0.blur, lib: w0.lib, tiles: w0.tiles }
      );
      say(
        /A person leaves the results only on a sure no\./.test(w0.text || "") && !/\b(he|his)\b/i.test(w0.text || ""),
        `S4 ${tag}: the window says "A person leaves the results only on a sure no." and no text says he or his`,
        {
          sure: /A person leaves the results only on a sure no\./.test(w0.text || ""),
          heHis: (w0.text || "").match(/.{0,40}\b(he|his)\b.{0,20}/gi)
        }
      );
      if (OUT && sz[0] === 1440 && mode === "sample")
        await p.screenshot({ path: path.join(OUT, "built-02-window.png") });
      /* a saved criterion in one click */
      const libName = await p.evaluate(() => {
        const t = document.querySelector("#view [data-libadd] b");
        return t ? t.firstChild.textContent.trim() : null;
      });
      await clk(p, "#view [data-libadd] >> nth=0");
      await W(p);
      let w1 = await win(p),
        c1 = await card(p);
      say(
        c1.rows.some(r => r.name === libName && !r.must && r.lib) && w1.open && /Added: /.test(w1.line),
        `S5 ${tag}: a saved criterion is added in one click, as scored, with "Make it a must-have" on its row; the window stays open`,
        { libName, rows: c1.rows, line: w1.line }
      );
      say(same(c1), `S6 ${tag}: the sum is 100 and the Weights card shows the same numbers`, {
        sum: c1.sum,
        wl: c1.wl
      });
      /* each kind adds a full criterion through its steps */
      const KINDS = [
        ["years", "Invented years in tenders", false],
        ["total", "Invented total years", false],
        ["found", "Invented words found", false],
        ["read", "Invented judgement", false],
        ["flag", "Invented languages", true],
        ["level", "Invented seniority", true]
      ];
      let stepsSet = null;
      for (const [tp, nm, must] of KINDS) {
        await clk(p, `#view [data-tpl="${tp}"]`);
        await W(p);
        await p.fill('#view [data-cr-win] [data-in="name"]', nm);
        await p.fill('#view [data-cr-win] [data-in="desc"]', `What ${nm} means for this invented need.`);
        await W(p);
        if (!must && (await p.locator('#view [data-cr-win] [data-a="type"][data-v="nice"]').count())) {
          await clk(p, '#view [data-cr-win] [data-a="type"][data-v="nice"]');
          await W(p);
        }
        if (must && (await p.locator('#view [data-cr-win] [data-a="type"][data-v="must"]').count())) {
          await clk(p, '#view [data-cr-win] [data-a="type"][data-v="must"]');
          await W(p);
        }
        const a = await win(p);
        if (!must) {
          const L = await lev(p, "#view [data-cr-win] [data-cr-scale]");
          say(
            levOk(L),
            `S7 ${tag} ${tp}: the window shows "Scale from 0 to 10" as the five levels 0, 3, 5, 7, 10, no field for points, 0 and 10 without a cross`,
            L
          );
          if (tp !== "read")
            say(
              !!L && /^Moonshine counts it so: /.test(L.counts) && !/gives/.test(L.counts),
              `S7b ${tag} ${tp}: a counted criterion shows its formula read-only: "Moonshine counts it so: …"`,
              L && L.counts
            );
          if (tp === "years") {
            await clk(p, '#view [data-cr-win] [data-cr-scale] [data-s-lvn="8"]');
            await W(p);
            const L8 = await lev(p, "#view [data-cr-win] [data-cr-scale]");
            say(
              !!L8 && L8.nums.join(",") === "0,3,5,7,8,10" && L8.rm.includes(8),
              `S8 ${tag}: a click on the empty place 8 adds the level 8, with its cross`,
              L8
            );
            await clk(p, `#view [data-cr-win] [data-cr-scale] [data-s-rmlv="${L8.nums.indexOf(8)}"]`);
            await W(p);
            const L9 = await lev(p, "#view [data-cr-win] [data-cr-scale]");
            say(!!L9 && L9.nums.join(",") === "0,3,5,7,10", `S9 ${tag}: its cross removes the level 8`, L9);
            const ed = p.locator("#view [data-cr-win] [data-cr-scale] [data-s-ed='lv'] >> nth=2");
            await ed.click();
            await p.keyboard.press("ControlOrMeta+A");
            await p.keyboard.type("Invented five from the window");
            await W(p);
            stepsSet = (await lev(p, "#view [data-cr-win] [data-cr-scale]")).texts;
            say(
              stepsSet[2] === "Invented five from the window",
              `S9b ${tag}: a level text is typed in the window`,
              stepsSet
            );
            if (OUT && sz[0] === 1440 && mode === "sample")
              await p.screenshot({ path: path.join(OUT, "built-06-window-levels.png") });
          }
        } else
          say(!a.scale && a.least, `S10 ${tag} ${tp}: a must-have shows "The least to pass" and no scale`, {
            scale: a.scale,
            least: a.least
          });
        const before = (await card(p)).rows.length;
        await clk(p, '#view [data-cr-win] [data-a="save"]');
        await W(p);
        const c = await card(p);
        say(
          c.rows.length === before + 1 && c.rows.some(r => r.name === nm && r.must === must),
          `S11 ${tag} ${tp}: "Add to the need" adds "${nm}" as ${must ? "a must-have" : "scored"}`,
          { rows: c.rows.map(r => r.name) }
        );
        say(same(c), `S12 ${tag} ${tp}: the sum is 100 and the Weights card follows`, { sum: c.sum, wl: c.wl });
        if (keys) {
          await p.evaluate(() => document.activeElement && document.activeElement.blur());
          await p.keyboard.press("n");
        } else await clk(p, "#view [data-s-addwin]");
        await W(p);
      }
      /* "Add and choose another" three times */
      const bA = (await card(p)).rows.length;
      for (let k = 1; k <= 3; k++) {
        await clk(p, '#view [data-tpl="found"]');
        await W(p);
        await p.fill('#view [data-cr-win] [data-in="name"]', `Invented another ${k}`);
        await W(p);
        await clk(p, '#view [data-cr-win] [data-a="saveadd"]');
        await W(p);
      }
      const wA = await win(p),
        cA = await card(p);
      say(
        wA.open && wA.pick && cA.rows.length === bA + 3 && /3 added to the need/.test(wA.line),
        `S13 ${tag}: "Add and choose another" three times adds three and the window says so`,
        { rows: cA.rows.length - bA, line: wA.line }
      );
      say(same(cA), `S14 ${tag}: after three, the sum is 100 and the Weights card follows`, { sum: cA.sum });
      if (keys) await p.keyboard.press("Escape");
      else await clk(p, '#view [data-cr-win] [data-a="close"]');
      await W(p);
      say(!(await win(p)).open, `S15 ${tag}: ${keys ? "Escape" : "Close"} closes the window`);
      /* a row opens in place, one at a time; each of its things is edited; removed and undone */
      const R = "Invented words found",
        rid = (await card(p)).rows.find(r => r.name === R).id,
        other = (await card(p)).rows.find(r => r.name === "Invented total years").id;
      const rowS = () =>
        p.evaluate(id => {
          const b = document.querySelector(`#view [data-s-rbody="${id}"]`);
          return {
            open: document.querySelectorAll("#view [data-s-rbody]").length,
            has: !!b,
            scale: b ? ((b.querySelector("[data-s-rscale-t]") || {}).textContent || "").trim() : null,
            least: !!(b && b.querySelector("[data-s-least]")),
            plain: b ? ((b.querySelector("[data-s-rplain]") || {}).textContent || "").trim() : null,
            order: b ? ((b.querySelector("[data-s-rorder]") || {}).textContent || "").trim() : null,
            ex: b ? ((b.querySelector("[data-cr-ex]") || {}).textContent || "").trim() : null,
            steps: b ? [...b.querySelectorAll("[data-s-rstep]")].map(x => x.value) : []
          };
        }, rid);
      await clk(p, `#view [data-s-ropen="${other}"]`);
      await W(p);
      await clk(p, `#view [data-s-ropen="${rid}"]`);
      await W(p);
      let r1 = await rowS();
      say(r1.has && r1.open === 1, `S20 ${tag}: a row opens in place, one at a time`, r1);
      const RS = `#view [data-s-rbody="${rid}"] [data-s-rscale]`;
      const R1 = await lev(p, RS);
      say(
        levOk(R1) && /^Moonshine counts it so: /.test(R1.counts),
        `S21 ${tag}: the opened scored row shows "Scale from 0 to 10" as the five levels, no field for points, the formula read-only`,
        R1
      );
      await p.fill(`#view [data-s-rbody="${rid}"] [data-s-rname]`, "Invented words renamed");
      await p.fill(`#view [data-s-rbody="${rid}"] [data-s-rdef]`, "Invented definition edited in place.");
      await W(p);
      await clk(p, `${RS} [data-s-lvn="8"]`);
      await W(p);
      const R2 = await lev(p, RS);
      say(
        !!R2 && R2.nums.join(",") === "0,3,5,7,8,10",
        `S22 ${tag}: in the row a click on the empty place 8 adds the level 8`,
        R2
      );
      await clk(p, `${RS} [data-s-rmlv="${R2.nums.indexOf(8)}"]`);
      await W(p);
      const R3 = await lev(p, RS);
      say(!!R3 && R3.nums.join(",") === "0,3,5,7,10", `S23 ${tag}: its cross removes it`, R3);
      {
        const ed = p.locator(`${RS} [data-s-ed='lv'] >> nth=2`);
        await ed.click();
        await p.keyboard.press("ControlOrMeta+A");
        await p.keyboard.type("Invented five in the row");
        await p.keyboard.press("Tab");
        await W(p);
      }
      await clk(p, `#view [data-s-ropen="${rid}"]`);
      await W(p);
      await clk(p, `#view [data-s-ropen="${rid}"]`);
      await W(p);
      const R4 = await lev(p, RS);
      say(
        !!R4 && R4.texts[2] === "Invented five in the row",
        `S23b ${tag}: the level text typed in the row is still there after a fold`,
        R4 && R4.texts
      );
      if (OUT && sz[0] === 1440 && mode === "sample") {
        await p.evaluate(sel => {
          const b = document.querySelector(sel);
          if (b) b.scrollIntoView({ block: "center" });
        }, RS);
        await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(OUT, "built-05-row-levels.png") });
      }
      const cR = await card(p);
      say(
        cR.rows.some(r => r.name === "Invented words renamed"),
        `S24 ${tag}: the name edited in place shows on the row`,
        cR.rows.map(r => r.name)
      );
      await clk(p, `#view [data-s-rbody="${rid}"] [data-s-rkind="must"]`);
      await W(p);
      const r4 = await rowS(),
        cM = await card(p);
      say(
        r4.least && !r4.scale && cM.rows.find(r => r.id === rid).must && same(cM),
        `S25 ${tag}: the kind switch makes it a must-have: "The least to pass", no scale, the sum stays 100`,
        { r4, sum: cM.sum }
      );
      await clk(p, `#view [data-s-rbody="${rid}"] [data-s-rkind="nice"]`);
      await W(p);
      const cN = await card(p);
      say(
        !cN.rows.find(r => r.id === rid).must && same(cN),
        `S26 ${tag}: back to scored, the sum is 100 and the Weights card follows`,
        { sum: cN.sum, wl: cN.wl }
      );
      const nB = cN.rows.length;
      await clk(p, `#view [data-s-row="${rid}"] [data-s-crm]`);
      await W(p);
      const cX = await card(p);
      say(
        cX.rows.length === nB - 1 && /Removed Invented words renamed\./.test(cX.text) && same(cX),
        `S27 ${tag}: Remove takes the row away, says "Removed", the sum stays 100`,
        { rows: cX.rows.length, sum: cX.sum }
      );
      if (keys) {
        await p.evaluate(() => document.activeElement && document.activeElement.blur());
        await p.keyboard.press("z");
      } else await clk(p, "#view [data-s-undo]");
      await W(p);
      const cU = await card(p);
      say(
        cU.rows.length === nB && cU.rows.some(r => r.name === "Invented words renamed") && same(cU),
        `S28 ${tag}: ${keys ? "key Z" : "Undo"} brings it back, the sum is 100 and the Weights card follows`,
        { rows: cU.rows.length, sum: cU.sum }
      );
      if (OUT && sz[0] === 1440 && mode === "sample") {
        await clk(p, `#view [data-s-ropen="${rid}"]`);
        await W(p);
        const e = p.locator(`#view [data-s-row="${rid}"]`);
        await e.scrollIntoViewIfNeeded();
        await p.screenshot({ path: path.join(OUT, "built-04-row-open-scale.png") });
        await p.evaluate(() => {
          const r = document.querySelector("#view .scr");
          if (r) r.scrollTop = 0;
        });
        await p.screenshot({ path: path.join(OUT, "built-03-card-rows.png") });
      }
      /* a draft landing on hand rows says the scaling */
      if (mode === "real") {
        st.crits = DRAFT;
        await clk(p, "#view .mh [data-s-read]");
        await p.waitForTimeout(2500);
        const cd = await card(p);
        say(
          /Your weights were scaled so the sum stays 100: .+ \d+ to \d+/.test(cd.text) && same(cd),
          `S16 ${tag}: a draft landing on hand rows says the scaling with the numbers`,
          { text: cd.text.slice(0, 400) }
        );
        if (!(await p.locator(`#view [data-s-rbody="${rid}"]`).count())) {
          await clk(p, `#view [data-s-ropen="${rid}"]`);
          await W(p);
        } /* Remove folded the row (S27): open it again */
        const kept = await p.evaluate(() => {
          const b = document.querySelector("#view [data-s-rscale]");
          return b ? [...b.querySelectorAll("[data-s-ed='lv']")].map(x => x.textContent.trim()) : null;
        });
        say(
          !!kept && kept.includes("Invented five in the row"),
          `S16b ${tag}: the level text typed in the row is still there after Moonshine's draft from the job text`,
          kept
        );
      }
      /* create the need; its own Criteria page shows each criterion with its fields and the same scale */
      const yrs = "Invented years in tenders";
      for (let k = 0; k < 6 && (await step(p)) !== "done"; k++) {
        const nx = p.locator("#view [data-s-next]");
        if (!(await nx.count()) || (await nx.first().isDisabled())) {
          const sk = p.locator("#view [data-cal-skipall], #view [data-cal-later]");
          if (await sk.count()) await sk.first().click();
          else break;
        } else await nx.first().click();
        await p.waitForTimeout(1200);
      }
      const madeStep = await step(p);
      await p.evaluate(() => window.moonshine.APP.go("o01-criteria"));
      await p.waitForTimeout(1200);
      const need = await p.evaluate(nm => {
        const X = window.moonshine.O01(window.moonshine.APP),
          m = X.model,
          c = m.crit.find(x => x.name === nm);
        const rows = [...document.querySelectorAll("#view [data-cr-row]")].map(
          r => (r.querySelector("b") || {}).textContent || ""
        );
        const r = c && m.rules[c.id];
        return {
          has: !!c,
          def: c && c.def,
          must: c && !!c.must,
          w: c && m.S.w[c.id],
          steps: c && (c.lv || []).map(l => l.t),
          rw: (m.crit.find(x => x.name === "Invented words renamed") || {}).lv,
          rows,
          names: m.crit.map(x => x.name)
        };
      }, yrs);
      say(
        madeStep === "done" &&
          need.has &&
          need.rows.some(t => t.includes(yrs)) &&
          /invented need/.test(need.def || "") &&
          need.w > 0,
        `S17 ${tag}: the created need's own Criteria page lists "${yrs}" with its definition and weight`,
        { madeStep, ...need }
      );
      const want = stepsSet ? stepsSet.join("|") : null,
        got = need.steps ? need.steps.join("|") : null;
      say(!!want && want === got, `S18 ${tag}: the created need holds the SAME level texts as set in the window`, {
        want,
        got
      });
      say(
        !!need.rw && need.rw.some(l => l.t === "Invented five in the row"),
        `S18b ${tag}: the level text typed in the row is on the created need's criterion`,
        need.rw
      );
      say(!p.errs.length, `S19 ${tag}: no page error`, p.errs);
      await p.close();
    } catch (e) {
      say(false, `${tag}: the journey stopped`, String(e).slice(0, 400));
    }
  }
await b.close();
clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
