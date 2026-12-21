// Needs to be improved". Prints one line per step: OK or BAD, and a last line.
// Environment: APP_BASE (the app address; default the sample-mode copy on 5261), KW_OUT (a folder for the pictures; none: no picture),
// KW_SIZES ("1440x900,1280x800" by default). The AI route read-need is answered in the page with the invented fixture fixtures/newneed-keywords.json
// (8 groups, 100 distinct words, the writer's shape: search.keywords [{ concept, fr, nl, en, from }] and searchFields.key as the server's
// searchToFields with required 1). No live call; every address carries nopdl=1.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_BASE = process.env.APP_BASE || "http://localhost:5261/app/ui/index.html";
const OUT = process.env.KW_OUT || "";
const SIZES = (process.env.KW_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/newneed-keywords.json"), "utf8"));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400)));
};
const tryS = async (l, fn) => {
  try {
    await fn();
  } catch (e) {
    say(false, l, String(e).split("\n")[0].slice(0, 220));
  }
};
const shot = async (p, name) => {
  if (OUT) await p.screenshot({ path: path.join(OUT, name + ".png") });
};
/* the writer's answer, as read-need sends it: search, and searchFields.key (key.groups the first group, key.more the others) */
const answer = (kw, years) => {
  const once = xs => {
    const o = [],
      s = new Set();
    xs.forEach(x => {
      const l = x.toLowerCase();
      if (!s.has(l)) {
        s.add(l);
        o.push(x);
      }
    });
    return o;
  };
  const words = kw.map(g => once([...g.fr, ...g.nl, ...g.en]));
  const key = words.length
    ? {
        inc: words[0],
        groups: [words[0]],
        labels: [kw[0].concept],
        ...(words.length > 1 ? { more: kw.slice(1).map((g, i) => ({ label: g.concept, words: words[i + 1] })) } : {})
      }
    : null;
  return {
    title: null,
    criteria: [],
    search: { ...FX.search, keywords: kw, ...(years !== undefined ? { years } : {}) },
    searchFields: { loc: { inc: ["Belgium"] }, lang: { inc: ["French", "Dutch"] }, ...(key ? { key } : {}) }
  };
};
async function open([w, h], kw = FX.search.keywords, o = {}) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(4000);
  const errs = [];
  p.on("pageerror", x => errs.push("PAGEERROR " + String(x.message).slice(0, 200)));
  await p.route("**/api/v3/ai/read-need", r => {
    const tw = JSON.parse(r.request().postData() || "{}").tweak;
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(answer(kw, tw && o.tweakYears !== undefined ? o.tweakYears : o.years))
    });
  });
  const u = new URL(APP_BASE);
  u.searchParams.set("view", "o01-newneed");
  u.searchParams.set("nostore", "1");
  u.searchParams.set("nopdl", "1");
  u.searchParams.set("chrome", "0");
  await p.goto(u.toString(), { waitUntil: "load" });
  await p.waitForTimeout(900);
  const c = await p.locator(".o01nn-cl[data-s-client]").count();
  if (c) await p.click(".o01nn-cl[data-s-client] >> nth=0");
  else await p.click("[data-s-pool]");
  await p.waitForTimeout(300);
  await p.click("[data-s-next]");
  await p.waitForTimeout(450);
  if (await p.locator('[data-s-tab="paste"]').count()) {
    await p.click('[data-s-tab="paste"]');
    await p.waitForTimeout(250);
  }
  await p.fill("[data-s-title]", "Invented HR systems lead");
  await p.fill("[data-s-jd]", FX.jd);
  await p.waitForTimeout(300);
  await p.click("[data-s-read]").catch(() => {});
  await p.waitForTimeout(800);
  await p.click("[data-s-next]");
  await p.waitForTimeout(700);
  p.errs = errs;
  return p;
}
const block = p =>
  p.evaluate(() => {
    const r = document.querySelector('[data-s-row="keywords"]');
    if (!r) return null;
    const req = [...r.querySelectorAll("[data-s-kg]")];
    return {
      txt: r.innerText,
      req: req.length,
      rows: req.map(x => ({
        name: (x.querySelector("[data-krn]") || {}).innerText || "",
        chips: [...x.querySelectorAll("[data-kw]")].map(c => c.innerText.trim()),
        any: !!x.querySelector(".o01nn-kany"),
        add: !!x.querySelector("[data-kadd],[data-kin]"),
        more: (x.querySelector("[data-kmore]") || {}).innerText || ""
      })),
      offered: [...r.querySelectorAll("[data-kof]")].map(x => x.innerText.replace(/\s+/g, " ").trim()),
      narrow: !!r.querySelector("[data-knarrow]"),
      ands: [...r.querySelectorAll(".o01nn-kand")].length,
      q: r.querySelectorAll(".o01nn-q").length,
      lt: r.querySelectorAll(".o01nn-lt,[data-lang]").length,
      newg: !!r.querySelector("[data-knew]")
    };
  });
/* a step that cannot find its element is recorded and the run goes on, so every later step shows its own line (red on 53b0263) */
const A = (p, m, sel, ...r) =>
  p[m](sel, ...(r.length ? r : [{ timeout: 1500 }])).catch(e => {
    (p.miss = p.miss || []).push(m + " " + sel);
  });
for (const sz of SIZES) {
  const W = sz[0];
  await tryS(`set-up at ${W}`, async () => {
    const p = await open(sz);
    const B = await block(p);
    await shot(p, `block-rest-${W}`);
    /* K1: one row per required group, name, "any of", chips, Add */
    say(
      B && B.req === 1 && B.rows[0].name === FX.search.keywords[0].concept && B.rows[0].any && B.rows[0].add,
      `K1 at ${W}: one row per required group (1 of 8), reading its name, "any of", its chips and Add`,
      B && { req: B.req, rows: B.rows }
    );
    const nm = await p.evaluate(() => {
      const e = document.querySelector("[data-krn]");
      if (!e) return null;
      const c = getComputedStyle(e);
      return { fs: c.fontSize, fw: c.fontWeight };
    });
    say(nm && nm.fs === "13px" && +nm.fw >= 600, `K1 at ${W}: the group's name is bold, 13 px`, nm);
    /* K2: one chip per distinct word, no language tag, the tip says where it is searched */
    const sap = B && B.rows[0] ? B.rows[0].chips.filter(x => x.toLowerCase() === "sap hr").length : -1;
    say(
      sap === 1 && B.lt === 0 && !/\b(FR|NL|EN)\b/.test(B.txt),
      `K2 at ${W}: "SAP HR" (in French, Dutch and English) is one chip; no FR, NL or EN tag in the block`,
      B && { sap, lt: B.lt }
    );
    const tip = await p.evaluate(() => {
      const c = [...document.querySelectorAll("[data-kw]")].find(x => /^sap hr$/i.test(x.innerText.trim()));
      return c ? c.dataset.tip : null;
    });
    say(
      tip === "Searched in French, Dutch and English profiles",
      `K2 at ${W}: the tip of "SAP HR" says "Searched in French, Dutch and English profiles"`,
      tip
    );
    const tip2 = await p.evaluate(() => {
      const c = [...document.querySelectorAll("[data-kw]")].find(x => /^gestion de la paie$/i.test(x.innerText.trim()));
      return c ? c.dataset.tip : null;
    });
    say(
      tip2 === "Searched in French profiles",
      `K2 at ${W}: a French-only word says "Searched in French profiles"`,
      tip2
    );
    /* K3: at most 8 chips, "+N more", "Show less" */
    const total0 = FX.words[0];
    say(
      B && B.rows[0].chips.length === 8 && B.rows[0].more === `+${total0 - 8} more`,
      `K3 at ${W}: the row shows 8 chips and "+${total0 - 8} more"`,
      B && B.rows[0]
    );
    await A(p, "click", "[data-kmore]");
    await p.waitForTimeout(250);
    const B3 = await block(p);
    say(
      B3 && B3.rows[0].chips.length === total0 && B3.rows[0].more === "Show less",
      `K3 at ${W}: "+N more" opens the row (${total0} chips) and "Show less" closes it`,
      B3 && B3.rows[0]
    );
    await A(p, "click", "[data-kmore]");
    await p.waitForTimeout(250);
    /* K4: Narrow with, one dashed chip per optional group with its count */
    const exp = FX.search.keywords.slice(1).map((g, i) => `${g.concept} · ${FX.words[i + 1]}`);
    say(
      B && B.narrow && JSON.stringify(B.offered) === JSON.stringify(exp) && !/\bAND\b/.test(B.txt),
      `K4 at ${W}: "Narrow with" shows the 7 optional groups with their counts ("${exp[0]}"), no "AND"`,
      B && B.offered
    );
    /* K6: the phrase is the tip of the name; under the rows, one quoted line per distinct phrase of the job description, as the other rows show theirs */
    const ntip = await p.evaluate(() => (document.querySelector("[data-krn]") || {}).dataset?.tip || null);
    say(
      ntip === "From the job description: " + FX.search.keywords[0].from &&
        B.q === new Set(FX.search.keywords.map(g => g.from)).size,
      `K6 at ${W}: the name's tip is "From the job description: ..." and one quoted line per phrase of the job description is under the block`,
      { ntip, q: B && B.q }
    );
    /* K10: at rest and with 3 required rows open, no horizontal scroll, Back and Next stay */
    const pos = () =>
      p.evaluate(() => {
        const r = s => {
          const e = document.querySelector(s);
          if (!e) return null;
          const b = e.getBoundingClientRect();
          return [Math.round(b.left), Math.round(b.top)];
        };
        const sc = document.querySelector("#view .scr");
        return {
          next: r("[data-s-next]"),
          back: r("[data-s-back]"),
          hs: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          hs2: sc ? sc.scrollWidth - sc.clientWidth : null
        };
      });
    const p0 = await pos();
    /* K4: a click on the chip's name makes the group required, with a 160 to 220 ms transition */
    await A(p, "click", '[data-kof="1"] [data-kreq]');
    const an = await p.evaluate(() => {
      const r = document.querySelector('[data-s-kg="1"]');
      return r
        ? r
            .getAnimations()
            .filter(a => !(window.CSSTransition && a instanceof CSSTransition))
            .map(a => a.effect.getTiming().duration)
        : null;
    });
    await p.waitForTimeout(350);
    const B4 = await block(p);
    say(
      B4 &&
        B4.req === 2 &&
        B4.ands === 1 &&
        B4.offered.length === 6 &&
        an &&
        an.length &&
        an.every(d => d >= 160 && d <= 220),
      `K4 at ${W}: a click on an optional chip's name makes it a row (2 rows, one "and" between them, 6 left) with a 160 to 220 ms transition`,
      { req: B4 && B4.req, ands: B4 && B4.ands, an }
    );
    const andAt = await p.evaluate(() => {
      const a = document.querySelector(".o01nn-kand"),
        r = a && a.closest("[data-s-kg]"),
        n = r && r.querySelector("[data-krn]");
      return a && n
        ? {
            a: Math.round(a.getBoundingClientRect().right),
            n: Math.round(n.getBoundingClientRect().left),
            first: r.firstElementChild === a
          }
        : null;
    });
    say(
      andAt && andAt.a <= andAt.n && andAt.first,
      `K4 at ${W}: the "and" stands in the left margin, before the second row's name`,
      andAt
    );
    await A(p, "click", '[data-kof="2"] [data-kreq]');
    await p.waitForTimeout(350);
    const p3 = await pos();
    await shot(p, `block-3rows-${W}`);
    say(
      p0.hs <= 0 &&
        p3.hs <= 0 &&
        (p3.hs2 == null || p3.hs2 <= 0) &&
        JSON.stringify(p0.next) === JSON.stringify(p3.next) &&
        JSON.stringify(p0.back) === JSON.stringify(p3.back),
      `K10 at ${W}: 8 groups and 100 words at rest and with 3 required rows: no horizontal scroll, Back and Next stay where they are`,
      { p0, p3 }
    );
    /* K4: the caret opens an optional group in place as a dashed row, not required */
    await A(p, "click", '[data-kof="3"] [data-kopen]');
    await p.waitForTimeout(250);
    const o = await p.evaluate(() => {
      const r = document.querySelector('[data-kopen-row="3"]');
      return r
        ? {
            dashed: getComputedStyle(r).borderTopStyle,
            chips: r.querySelectorAll("[data-kw]").length,
            req: document.querySelectorAll("[data-s-kg]").length
          }
        : null;
    });
    say(
      o && o.dashed === "dashed" && o.chips > 0 && o.req === 3,
      `K4 at ${W}: the caret opens the group in place as a dashed row to edit, still optional`,
      o
    );
    await shot(p, `block-optional-open-${W}`);
    await A(p, "click", '[data-kopen-row="3"] [data-kadd]');
    await p.keyboard.type("Invented tool");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(250);
    const o2 = await p.evaluate(() => {
      const r = document.querySelector('[data-kopen-row="3"]');
      return r
        ? [...r.querySelectorAll("[data-kw]")].some(x => x.innerText.trim() === "Invented tool") &&
            document.querySelectorAll("[data-s-kg]").length === 3
        : null;
    });
    say(o2 === true, `K4 at ${W}: a word added in the opened optional row joins it; the group stays optional`, o2);
    await A(p, "click", '[data-kclose="3"]');
    await p.waitForTimeout(200);
    /* K1: Add, Enter adds, a comma adds several, the field stays open, Escape gives up */
    await A(p, "click", '[data-s-kg="0"] [data-kadd]');
    await p.waitForTimeout(200);
    await p.keyboard.type("Workday, Invented Suite");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(250);
    await shot(p, `block-adding-${W}`);
    const a1 = await p.evaluate(() => {
      const r = document.querySelector('[data-s-kg="0"]'),
        f = document.activeElement;
      return {
        all: [...r.querySelectorAll("[data-kw]")].map(x => x.innerText.trim()),
        open: !!(f && f.matches('[data-kin="0"]'))
      };
    });
    say(a1.open, `K1 at ${W}: after Enter the Add field stays open for the next word`, a1.open);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(150);
    await A(p, "click", '[data-s-kg="0"] [data-kmore]').catch(() => {});
    await p.waitForTimeout(200);
    const a2 = await p.evaluate(() =>
      [...document.querySelectorAll('[data-s-kg="0"] [data-kw]')].map(x => x.innerText.trim())
    );
    say(
      a2.includes("Workday") && a2.includes("Invented Suite"),
      `K1 at ${W}: "Workday, Invented Suite" typed then Enter adds two words`,
      a2.slice(-4)
    );
    await A(p, "click", '[data-s-kg="0"] [data-kadd]');
    await p.waitForTimeout(150);
    await p.evaluate(() => {
      const f = document.querySelector('[data-kin="0"]'),
        dt = new DataTransfer();
      if (!f) return;
      dt.setData("text/plain", "Paste one\nPaste two, Paste three");
      f.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await p.waitForTimeout(250);
    const a3 = await p.evaluate(() =>
      [...document.querySelectorAll('[data-s-kg="0"] [data-kw]')].map(x => x.innerText.trim())
    );
    say(
      ["Paste one", "Paste two", "Paste three"].every(x => a3.includes(x)),
      `K1 at ${W}: a pasted text with a new line and a comma adds three words`,
      a3.slice(-4)
    );
    await p.keyboard.type("not kept");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    const a4 = await p.evaluate(() => ({
      field: !!document.querySelector("[data-kin]"),
      has: [...document.querySelectorAll("[data-kw]")].some(x => x.innerText.trim() === "not kept"),
      view: !!document.querySelector('[data-s-row="keywords"]')
    }));
    say(
      !a4.field && !a4.has && a4.view,
      `K1 at ${W}: Escape closes the Add field and keeps nothing; the step stays`,
      a4
    );
    /* K2: a word added by hand goes into the three languages; its cross removes it from every language */
    const wt = await p.evaluate(
      () =>
        ([...document.querySelectorAll("[data-kw]")].find(x => x.innerText.trim() === "Workday") || {}).dataset?.tip ||
        null
    );
    say(
      wt === "Searched in French, Dutch and English profiles",
      `K2 at ${W}: a word added by hand is searched in the three languages`,
      wt
    );
    await A(p, "hover", '[data-s-kg="0"] [data-kw][data-v="SAP HR"]');
    await A(p, "click", '[data-s-kg="0"] [data-kw][data-v="SAP HR"] [data-kwx]');
    await p.waitForTimeout(200);
    await A(p, "click", '[data-s-sv="bool"]');
    await p.waitForTimeout(250);
    const bool = await p.inputValue("[data-s-bool2]", { timeout: 1500 }).catch(() => "(no Boolean field)");
    await A(p, "click", '[data-s-sv="manual"]');
    await p.waitForTimeout(250);
    say(
      !/SAP HR/i.test(bool) && /Workday/.test(bool),
      `K2 at ${W}: the cross of "SAP HR" removes it from every language (the Boolean holds it no more)`,
      bool.slice(0, 200)
    );
    /* K8: the Boolean shows the required groups only */
    const reqW = FX.search.keywords.slice(0, 3).length,
      groupsInBool = (bool.match(/\(/g) || []).length;
    say(
      groupsInBool === reqW && !bool.includes(`"${FX.search.keywords[4].en[0]}"`),
      `K8 at ${W}: the Boolean tab shows the 3 required groups only (no word of an optional group)`,
      { groupsInBool, head: bool.slice(0, 120) }
    );
    /* K2: a double click edits a chip in place */
    await A(p, "dblclick", '[data-s-kg="0"] [data-kw][data-v="Workday"] .t');
    await p.waitForTimeout(200);
    await p.keyboard.press("ControlOrMeta+a");
    await p.keyboard.type("Workday HCM");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(250);
    const e1 = await p.evaluate(() =>
      [...document.querySelectorAll('[data-s-kg="0"] [data-kw]')].map(x => x.innerText.trim())
    );
    say(
      e1.includes("Workday HCM") && !e1.includes("Workday"),
      `K2 at ${W}: a double click on "Workday" edits it in place to "Workday HCM"`,
      e1.slice(-6)
    );
    /* K1: the name: a click turns it into a field; Enter keeps; Escape gives up */
    await A(p, "click", '[data-s-kg="1"] [data-krn]');
    await p.waitForTimeout(200);
    await p.keyboard.press("ControlOrMeta+a");
    await p.keyboard.type("Invented renamed group");
    await shot(p, `block-renaming-${W}`);
    await p.keyboard.press("Enter");
    await p.waitForTimeout(250);
    const r1 = await p.evaluate(() => (document.querySelector('[data-s-kg="1"] [data-krn]') || {}).innerText || null);
    await A(p, "click", '[data-s-kg="1"] [data-krn]');
    await p.waitForTimeout(200);
    await p.keyboard.type(" never kept");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    const r2 = await p.evaluate(() => (document.querySelector('[data-s-kg="1"] [data-krn]') || {}).innerText || null);
    say(
      r1 === "Invented renamed group" && r2 === "Invented renamed group",
      `K1 at ${W}: a click on the name gives a field; Enter keeps the new name, Escape gives up`,
      { r1, r2 }
    );
    /* K1: Optional and the cross show on hover; Optional makes the group optional */
    const op0 = await p.evaluate(() => {
      const e = document.querySelector('[data-s-kg="2"] .o01nn-kac');
      return e ? getComputedStyle(e).opacity : null;
    });
    await A(p, "hover", '[data-s-kg="2"] [data-krn]');
    await p.waitForTimeout(250);
    const op1 = await p.evaluate(() => {
      const e = document.querySelector('[data-s-kg="2"] .o01nn-kac');
      return e ? getComputedStyle(e).opacity : null;
    });
    await A(p, "click", '[data-s-kg="2"] [data-kopt]');
    await p.waitForTimeout(250);
    const B5 = await block(p);
    say(
      op0 === "0" &&
        op1 === "1" &&
        B5 &&
        B5.req === 2 &&
        B5.offered.some(x => x.startsWith(FX.search.keywords[2].concept)),
      `K1 at ${W}: "Optional" shows on hover and makes the group optional (back under Narrow with)`,
      { op0, op1, req: B5.req }
    );
    /* K1: the cross removes the group; one toast "Group removed" with Undo for 6 seconds */
    await A(p, "hover", '[data-s-kg="1"] [data-krn]');
    await A(p, "click", '[data-s-kg="1"] [data-kdel]');
    await p.waitForTimeout(250);
    const t1 = await p.evaluate(() => {
      const t = document.getElementById("toast");
      if (!t) return {};
      return {
        on: t.classList.contains("on"),
        txt: t.innerText.replace(/\s+/g, " ").trim(),
        req: document.querySelectorAll("[data-s-kg]").length
      };
    });
    await p.waitForTimeout(4500);
    const t2 = await p.evaluate(
      () => !!document.getElementById("toast") && document.getElementById("toast").classList.contains("on")
    );
    await A(p, "click", "#toast [data-kundo]");
    await p.waitForTimeout(300);
    const t3 = await p.evaluate(() => ({
      req: document.querySelectorAll("[data-s-kg]").length,
      name: (document.querySelector('[data-s-kg="1"] [data-krn]') || {}).innerText || ""
    }));
    say(
      t1.on &&
        /^Group removed Undo/.test(t1.txt) &&
        t1.req === 1 &&
        t2 &&
        t3.req === 2 &&
        t3.name === "Invented renamed group",
      `K1 at ${W}: the cross removes the group; the toast "Group removed" with Undo is still there after 4.7 s; Undo puts the group back`,
      { t1, t2, t3 }
    );
    /* K5: New group: a name field, then its Add field */
    await A(p, "click", "[data-knew]");
    await p.waitForTimeout(200);
    const ng = await p.evaluate(() => {
      const f = document.activeElement;
      return f && f.matches("[data-kname]") ? f.placeholder : null;
    });
    await p.keyboard.type("Invented new group");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(200);
    const ng2 = await p.evaluate(() => {
      const f = document.activeElement;
      return !!(f && f.matches("[data-kin]"));
    });
    await p.keyboard.type("Invented word");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(200);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(150);
    const B6 = await block(p);
    say(
      ng === "Name of the group" &&
        ng2 &&
        B6.req === 3 &&
        B6.rows[2] &&
        B6.rows[2].name === "Invented new group" &&
        B6.rows[2].chips.includes("Invented word"),
      `K5 at ${W}: New group adds a required row with its name field ("Name of the group"), then its Add field`,
      { ng, ng2, rows: B6 && B6.rows.map(r => r.name) }
    );
    /* K9: Tab walks name, chips, Add, the row's actions; a visible focus ring; Enter acts */
    await A(p, "focus", '[data-s-kg="0"] [data-krn]');
    const seq = [];
    for (let k = 0; k < 13; k++) {
      await p.keyboard.press("Tab");
      seq.push(
        await p.evaluate(() => {
          const f = document.activeElement;
          if (!f) return "?";
          const o = getComputedStyle(f).outlineStyle;
          return (
            (f.matches("[data-kw]")
              ? "chip"
              : f.matches("[data-kwx]")
                ? "x"
                : f.matches("[data-kmore]")
                  ? "more"
                  : f.matches("[data-kadd]")
                    ? "add"
                    : f.matches("[data-kopt]")
                      ? "optional"
                      : f.matches("[data-kdel]")
                        ? "remove"
                        : f.matches("[data-krn]")
                          ? "name"
                          : f.tagName) + (o !== "none" ? "*" : "")
          );
        })
      );
    }
    const flat = seq.map(x => x.replace("*", ""));
    say(
      ["chip", "more", "add", "optional", "remove", "name"].every(x => flat.includes(x)) &&
        seq
          .filter(x => x.startsWith("chip") || x.startsWith("add") || x.startsWith("name"))
          .every(x => x.endsWith("*")),
      `K9 at ${W}: Tab walks the chips, "+N more", Add, Optional, the cross and the next name, each with a visible focus ring`,
      seq
    );
    await A(p, "focus", '[data-s-kg="0"] [data-kadd]');
    await p.keyboard.press("Enter");
    await p.waitForTimeout(200);
    const k1 = await p.evaluate(() => !!(document.activeElement && document.activeElement.matches('[data-kin="0"]')));
    await p.keyboard.press("Escape");
    await p.waitForTimeout(150);
    say(k1, `K9 at ${W}: Enter on Add opens its field; Escape closes it`, k1);
    /* K8: the need's first search requires the required groups only; the optional groups carry offered: true */
    await A(p, "click", "[data-s-next]");
    await p.waitForTimeout(500);
    await A(p, "click", "[data-s-next]");
    await p.waitForTimeout(500);
    await A(p, "click", "[data-s-next]");
    await p.waitForTimeout(700);
    const sv = await p.evaluate(() => {
      const s = (window.moonshine.O01X.searches || []).slice(-1)[0];
      return s && s.search ? s.search.keywords.map(g => ({ c: g.concept, off: g.offered === true })) : null;
    });
    say(
      sv &&
        sv.filter(g => !g.off).length === 3 &&
        sv.filter(g => g.off).length === 6 &&
        sv
          .filter(g => !g.off)
          .map(g => g.c)
          .includes("Invented new group"),
      `K8 at ${W}: the need's first search keeps 3 required groups and marks the 6 others offered: true`,
      sv
    );
    say(p.errs.length === 0, `no page error at ${W}`, p.errs);
    await p.close();
  });
  /* K7: with no keyword, the page's empty line and New group */
  await tryS(`K7 at ${W}`, async () => {
    const p = await open(sz, []);
    const B = await block(p);
    say(
      B && /Not in the job description/.test(B.txt) && B.newg && B.req === 0 && !B.narrow,
      `K7 at ${W}: with no keyword the block shows "Not in the job description" and New group, and no "Narrow with"`,
      B && { txt: B.txt.slice(0, 120), newg: B.newg }
    );
    await p.close();
  });
  await tryS(`Q3 at ${W}`, async () => {
    const I26 = "i".repeat(26),
      wide = [
        {
          concept: "Wide words",
          fr: ["W".repeat(24), "M".repeat(20)],
          nl: [],
          en: ["W".repeat(25), "short", I26],
          from: "invented"
        }
      ];
    const p = await open(sz, wide);
    await p.waitForTimeout(300);
    const r = await p.evaluate(() =>
      [...document.querySelectorAll('[data-s-row="keywords"] [data-kw]')].map(ch => {
        const t = ch.querySelector(".t") || ch;
        return {
          word: ch.dataset.v,
          cut: t.scrollWidth > t.clientWidth + 1,
          sw: t.scrollWidth,
          cw: t.clientWidth,
          tip: ch.dataset.tip || ""
        };
      })
    );
    const bad1 = r.filter(x => x.cut && !x.tip.startsWith(x.word + ". ")),
      bad2 = r.filter(x => !x.cut && x.tip.includes(x.word)),
      cuts = r.filter(x => x.cut).map(x => x.word.length);
    say(
      r.length === 5 && cuts.length === 3 && !bad1.length && !bad2.length,
      `Q3 at ${W}: the 3 chips cut at 200 px (24 W, 20 M, 25 W) carry a tip that starts with the whole word; "short" and 26 narrow letters, not cut, keep "Searched in ... profiles" alone`,
      {
        r: r.map(x => ({ w: x.word.slice(0, 6) + x.word.length, cut: x.cut, sw: x.sw, tip: x.tip.slice(0, 40) })),
        cutWithoutWord: bad1.length,
        plainWithWord: bad2.length
      }
    );
    say(p.errs.length === 0, `Q3 at ${W}: no page error`, p.errs);
    await p.close();
  });
  /* K12: a range of years with no maximum reads "5 or more", with no minimum "up to 10", with both "5 to 15"; the change list says the same */
  await tryS(`K12 at ${W}`, async () => {
    const chip = q =>
      q.evaluate(() => {
        const c = [...document.querySelectorAll(".o01nn-xp .chip")].find(x => /Years of experience/.test(x.innerText));
        return c ? (c.querySelector("b") || {}).innerText || "" : null;
      });
    const p1 = await open(sz);
    const both = await chip(p1);
    await p1.close();
    const p2 = await open(sz, FX.search.keywords, {
      years: { min: 5, max: null, from: "At least 5 years" },
      tweakYears: { min: null, max: 10, from: "At least 5 years" }
    });
    const nomax = await chip(p2);
    await A(p2, "fill", "[data-s-twq]", "up to 10 years");
    await A(p2, "press", "[data-s-twq]", "Enter");
    await p2.waitForSelector("[data-s-twd]", { timeout: 3000 }).catch(() => {});
    const diff = await p2.evaluate(
      () =>
        [...document.querySelectorAll("[data-s-twd] li")]
          .map(x => x.innerText.replace(/\s+/g, " ").trim())
          .find(x => /Years of experience/.test(x)) || null
    );
    await A(p2, "click", "[data-s-twok]");
    await p2.waitForTimeout(300);
    const nomin = await chip(p2);
    await p2.close();
    say(
      both === "5 to 15" &&
        nomax === "5 or more" &&
        nomin === "up to 10" &&
        diff === "~ Years of experience 5 or more years → up to 10 years",
      `K12 at ${W}: years read "5 to 15", "5 or more" with no maximum, "up to 10" with no minimum, and the change list says "5 or more years → up to 10 years"`,
      { both, nomax, nomin, diff }
    );
  });
  /* K11: the other rows stay: Location, Languages, Keywords, the tabs, the note line */
  await tryS(`K11 at ${W}`, async () => {
    const p = await open(sz);
    const r = await p.evaluate(() => ({
      rows: [...document.querySelectorAll("[data-s-scard] .o01nn-sr")].map(
        x => (x.querySelector(".l") || {}).innerText || ""
      ),
      loc: [...document.querySelectorAll('[data-s-row="location"] .chip')].map(x => x.innerText.trim()),
      tabs: [...document.querySelectorAll("[data-s-sv]")].map(x => x.innerText.trim()),
      notes: !!document.querySelector("[data-s-notes]")
    }));
    say(
      r.rows.join("|") === "Location|Languages|Keywords" &&
        r.loc.join() === "Belgium" &&
        r.tabs.join() === "Manual,Boolean" &&
        r.notes,
      `K11 at ${W}: Location, Languages, Keywords, the Manual and Boolean tabs and the note line are there as before`,
      r
    );
    await p.close();
  });
}
await b.close();
clearTimeout(kill);
console.log(bad ? `drive-newneed-keywords: ${bad} BAD of ${n}` : `drive-newneed-keywords: all ${n} OK`);
process.exit(bad ? 1 : 0);
