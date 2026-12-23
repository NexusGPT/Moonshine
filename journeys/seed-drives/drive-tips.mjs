// node drive-tips.mjs          T1 to T9 at 1440x900 and 1280x800: every hint is drawn whole, inside the window, on top of everything
// OLD=1 node drive-tips.mjs    serves base.css and index.html of commit 6090c79 (the ::after hint) to prove each step goes red there
// SHOTS=<dir> node drive-tips.mjs writes the pictures (the owner's case, the edges, the popup) into <dir>
// Sample data only. Every address carries nostore=1 and nopdl=1; nothing leaves localhost.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const APP_BASE = process.env.SAMPLE_BASE || process.env.APP_BASE || "http://localhost:5216/app/ui/index.html";
const REAL_BASE = process.env.SAMPLE_BASE && process.env.APP_BASE ? process.env.APP_BASE : "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const OLD = process.env.OLD === "1",
  SHOTS = process.env.SHOTS || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const OLD2 = process.env.OLD2 === "1",
  R2ONLY = process.env.R2ONLY === "1",
  OLD2RE = /\/app\/(_kit\/tip\.ts|app\/ui\/lane-need\.css|app\/ui\/screen-person\.ts|app\/ui\/lane-person\.css)$/;
const OLD2F = {};
if (OLD2)
  for (const f of ["_kit/tip.ts", "app/ui/lane-need.css", "app/ui/screen-person.ts", "app/ui/lane-person.css"])
    OLD2F[f] = execFileSync("git", ["-C", ROOT, "show", "b154022:public/app/" + f], { maxBuffer: 1 << 26 }).toString();
const OLDF = {};
if (OLD)
  for (const f of ["_kit/base.css", "app/ui/index.html"])
    OLDF[f] = execFileSync("git", ["-C", ROOT, "show", "6090c79:public/app/" + f], { maxBuffer: 1 << 26 }).toString();
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 400000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const errs = [];
const U = (q, base) => (base || APP_BASE) + "?" + q + "&chrome=0&nostore=1&nopdl=1";
async function open(q, vp, reduce, base) {
  const ctx = await b.newContext({ viewport: vp, reducedMotion: reduce ? "reduce" : "no-preference" }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  pg.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route(
    u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname),
    r => r.abort()
  );
  if (OLD)
    await pg.route(
      u => /\/app\/(_kit\/base\.css|_kit\/tip\.ts|app\/ui\/index\.html)$/.test(new URL(u).pathname),
      r => {
        const f = /\/app\/(.*)$/.exec(new URL(r.request().url()).pathname)[1];
        return f in OLDF
          ? r.fulfill({ status: 200, contentType: f.endsWith(".css") ? "text/css" : "text/html", body: OLDF[f] })
          : r.fulfill({ status: 404, body: "" });
      }
    );
  if (OLD2)
    await pg.route(
      u => OLD2RE.test(new URL(u).pathname),
      r => {
        const f = OLD2RE.exec(new URL(r.request().url()).pathname)[1];
        return r.fulfill({
          status: 200,
          contentType: f.endsWith(".css") ? "text/css" : "application/javascript",
          body: OLD2F[f]
        });
      }
    );
  await pg.goto(U(q, base), { waitUntil: "load" });
  await pg.waitForTimeout(1000);
  return { ctx, pg };
}
async function step(name, f) {
  n++;
  try {
    const r = await f();
    const ok = r === true;
    if (!ok) bad++;
    console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r).slice(0, 600)));
  } catch (e) {
    bad++;
    console.log("BAD " + name + " -> " + String(e).slice(0, 240));
  }
}
/* what the person sees: the hint box, its text, and what lies on top at its four corners (2 px inside) */
const seen = pg =>
  pg.evaluate(() => {
    const L = [...document.querySelectorAll("[role=tooltip]")],
      vis = L.filter(e => {
        const r = e.getBoundingClientRect(),
          cs = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.01;
      });
    const out = { layers: L.length, shown: vis.length };
    const t = vis[0];
    if (!t) return out;
    const r = t.getBoundingClientRect(),
      pe = t.style.pointerEvents;
    t.style.pointerEvents = "auto";
    const pts = [
        [r.left + 2, r.top + 2],
        [r.right - 2, r.top + 2],
        [r.left + 2, r.bottom - 2],
        [r.right - 2, r.bottom - 2]
      ],
      top = pts.map(([x, y]) => {
        const e = document.elementFromPoint(x, y);
        return e === t || t.contains(e);
      });
    t.style.pointerEvents = pe;
    return {
      ...out,
      text: t.textContent,
      box: [r.left, r.top, r.right, r.bottom].map(Math.round),
      W: innerWidth,
      H: innerHeight,
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      top: top.every(Boolean),
      corners: top,
      op: +getComputedStyle(t).opacity
    };
  });
const whole = (s, tip, spare = 0) =>
  s.shown === 1 &&
  s.text === tip &&
  s.top &&
  s.box[0] >= spare &&
  s.box[1] >= spare &&
  s.box[2] <= s.W - spare &&
  s.box[3] <= s.H - spare;
/* the visible hinted elements inside a root: their centre is in the window and the element itself is under the pointer there */
const targets = (pg, root, max) =>
  pg.evaluate(
    ([root, max]) =>
      [...document.querySelectorAll(root + " [data-tip]" + (root ? "" : ""))]
        .map(e => {
          const r = e.getBoundingClientRect(),
            x = r.left + r.width / 2,
            y = r.top + r.height / 2;
          if (r.width < 2 || r.height < 2 || x < 1 || y < 1 || x > innerWidth - 1 || y > innerHeight - 1) return null;
          const h = document.elementFromPoint(x, y);
          return h && (h === e || e.contains(h)) && !e.matches("textarea,input") ? { x, y, tip: e.dataset.tip } : null;
        })
        .filter(Boolean)
        .slice(0, max),
    [root, max]
  );
async function hoverAll(pg, root, max, settle = 170) {
  const list = await targets(pg, root, max),
    res = [];
  for (const t of list) {
    await pg.mouse.move(t.x, t.y);
    await pg.waitForTimeout(res.length ? settle : 520);
    const now = await pg.evaluate(
      ([x, y]) => (document.elementFromPoint(x, y) || {}).closest?.("[data-tip]")?.dataset.tip,
      [t.x, t.y]
    );
    const s = await seen(pg);
    res.push({ tip: now || t.tip, ok: whole(s, now || t.tip), s });
  }
  return res;
}
const shot = async (pg, name) => {
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, name) });
};
const tag = OLD ? "old" : OLD2 ? "old2" : "new";

for (const vp of R2ONLY
  ? []
  : [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 }
    ]) {
  const V = vp.width + "x" + vp.height;
  /* T1 the owner's case: a chip inside the criteria of a search's page.*/
  {
    const { ctx, pg } = await open("view=o01-searches&state=one&s=0", vp);
    await step(
      `T1 ${V} on a search's page every hint of a chip in the criteria line is whole: inside the window, on top at its four corners`,
      async () => {
        const r = await hoverAll(pg, "section[data-crit-line]", 12);
        const more = r.find(x => /,/.test(x.tip)) || r[0];
        if (more) {
          const t = await targets(pg, "section[data-crit-line]", 12),
            m = t.find(x => x.tip === more.tip) || t[0];
          if (m) {
            await pg.mouse.move(m.x, m.y);
            await pg.waitForTimeout(200);
            await shot(pg, `T1-owner-case-${V}-${tag}.png`);
          }
        }
        return (r.length >= 1 && r.every(x => x.ok)) || { n: r.length, bad: r.filter(x => !x.ok).slice(0, 3) };
      }
    );
    await step(`T1b ${V} the same criteria opened in place: every hint of a value is whole`, async () => {
      await pg.mouse.move(5, 5);
      const op = pg.locator("section[data-crit-line] .o01sr-crl-t");
      if (await op.count()) {
        await op.first().click();
        await pg.waitForTimeout(400);
      }
      const r = await hoverAll(pg, "section[data-crit-open]", 20);
      await shot(pg, `T1b-card-open-${V}-${tag}.png`);
      return (r.length >= 1 && r.every(x => x.ok)) || { n: r.length, bad: r.filter(x => !x.ok).slice(0, 3) };
    });
    /* T3 a hint inside an open popup shows above the popup and its dark veil */
    await step(`T3 ${V} a hint of an element inside an open popup is whole and above the popup`, async () => {
      await pg.mouse.move(5, 5);
      await pg.click("[data-sr-sched] >> nth=0");
      await pg.waitForTimeout(600);
      const r = await hoverAll(pg, ".o01ov", 3);
      await pg.mouse.move(5, 5);
      if (r[0]) {
        const t = (await targets(pg, ".o01ov", 3))[0];
        if (t) {
          await pg.mouse.move(t.x, t.y);
          await pg.waitForTimeout(600);
          await shot(pg, `T3-popup-${V}-${tag}.png`);
        }
      }
      await pg.keyboard.press("Escape");
      return (r.length >= 1 && r.every(x => x.ok)) || { n: r.length, bad: r.filter(x => !x.ok).slice(0, 2) };
    });
    await ctx.close();
  }
  /* T2 the window edges: a hinted element at the right edge, one at the bottom edge */
  {
    const { ctx, pg } = await open("view=o01-needs", vp);
    await pg.evaluate(() => {
      const mk = (css, tip) => {
        const e = document.createElement("button");
        e.className = "btn icon";
        e.style.cssText = "position:fixed;z-index:5;" + css;
        e.dataset.tip = tip;
        e.dataset.edge = "1";
        e.textContent = "?";
        document.body.appendChild(e);
      };
      mk(
        "right:2px;top:300px",
        "Invented hint at the right edge of the window, long enough to wrap onto a second line"
      );
      mk("left:50%;bottom:2px", "Invented hint at the bottom edge");
    });
    for (const [k, sel, name] of [
      ["right", "[data-edge]:nth-last-of-type(2)", "right"],
      ["bottom", "[data-edge]:last-of-type", "bottom"]
    ]) {
      await step(
        `T2 ${V} the hint of an element at the ${k} edge stays 8 px inside the window${k === "bottom" ? ", above its element" : ""}`,
        async () => {
          const el = pg.locator(`button[data-edge]`).nth(k === "right" ? 0 : 1),
            bb = await el.boundingBox(),
            tip = await el.getAttribute("data-tip");
          await pg.mouse.move(5, 5);
          await pg.waitForTimeout(400);
          await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
          await pg.waitForTimeout(560);
          const s = await seen(pg);
          await shot(pg, `T2-${name}-edge-${V}-${tag}.png`);
          return (whole(s, tip, 8) && (k !== "bottom" || s.box[3] <= bb.y)) || s;
        }
      );
    }
    await ctx.close();
  }
  /* T4 keyboard focus shows the hint, Escape hides it; T5 a navigation leaves no hint; T6 one layer, one hint */
  {
    const { ctx, pg } = await open("view=o01-searches&state=one&s=0", vp);
    await step(`T4 ${V} keyboard focus on a hinted button shows its hint at once; Escape hides it`, async () => {
      await pg.keyboard.press("Tab");
      const tip = await pg.evaluate(() => {
        const e = [...document.querySelectorAll("button[data-tip]")].find(
          x => x.getBoundingClientRect().width > 0 && !x.disabled
        );
        e.focus();
        return e.dataset.tip;
      });
      await pg.waitForTimeout(200);
      const a = await seen(pg);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(150);
      const z = await seen(pg);
      return (whole(a, tip) && z.shown === 0) || { a, z };
    });
    await step(`T6 ${V} ten hinted elements in a row: never more than one hint layer and one hint shown`, async () => {
      await pg.keyboard.press("Tab");
      await pg.mouse.move(5, 5);
      const t = await targets(pg, "", 10),
        c = [];
      for (const x of t) {
        await pg.mouse.move(x.x, x.y);
        await pg.waitForTimeout(140);
        const s = await seen(pg);
        c.push([s.layers, s.shown]);
      }
      return (c.length >= 5 && c.every(([l, s]) => l === 1 && s <= 1) && c.some(([, s]) => s === 1)) || c;
    });
    await step(
      `T5 ${V} a hint of the screen is shown, the screen changes to People: no hint of the old screen is left on the page`,
      async () => {
        const t = (await targets(pg, "#view", 1))[0];
        await pg.mouse.move(t.x, t.y);
        await pg.waitForTimeout(560);
        const a = await seen(pg);
        await pg.evaluate(() => window.moonshine.APP.go("o01-people"));
        await pg.waitForTimeout(300);
        const z = await seen(pg),
          under = await pg.evaluate(
            ([x, y]) => ((document.elementFromPoint(x, y) || {}).closest?.("[data-tip]") || {}).dataset?.tip || null,
            [t.x, t.y]
          );
        return (
          (a.shown === 1 && a.text === t.tip && z.layers <= 1 && (z.shown === 0 || (!!under && z.text === under))) || {
            a,
            z,
            under
          }
        );
      }
    );
    await ctx.close();
  }
  /* T7 reduced motion: the layer has no transition; without it, 120 ms */
  {
    const o = await open("view=o01-needs", vp, true),
      p = await open("view=o01-needs", vp, false);
    const tr = pg =>
      pg.evaluate(() => {
        const L = document.querySelector("[role=tooltip]");
        if (!L) return null;
        const cs = getComputedStyle(L);
        return { d: cs.transitionDuration, a: cs.animationName };
      });
    for (const x of [o.pg, p.pg]) {
      const t = (await targets(x, "", 1))[0];
      if (t) {
        await x.mouse.move(t.x, t.y);
        await x.waitForTimeout(560);
      }
    }
    await step(
      `T7 ${V} under reduced motion the computed transition of the hint layer is none; without it 0.12 s`,
      async () => {
        const a = await tr(o.pg),
          z = await tr(p.pg);
        return (a && /^0s(, 0s)*$/.test(a.d) && a.a === "none" && z && /0\.12s/.test(z.d)) || { reduce: a, normal: z };
      }
    );
    await o.ctx.close();
    await p.ctx.close();
  }
  /* T8 five screens: every visible hinted element (at most 40 each) gives a whole hint whose text is its data-tip */
  {
    let all = 0,
      cut = 0;
    const per = [];
    for (const [label, q] of [
      ["Needs", "view=o01-needs"],
      ["People", "view=o01-people"],
      ["a need", "view=o01-need"],
      ["a search", "view=o01-searches&state=one&s=0"],
      ["Connections", "view=o01-connections"]
    ]) {
      const { ctx, pg } = await open(q, vp);
      const r = await hoverAll(pg, "", 40);
      all += r.length;
      const c = r.filter(x => !x.ok);
      cut += c.length;
      per.push([label, r.length, c.length, c.slice(0, 2).map(x => [x.tip, x.s.box, x.s.corners, x.s.shown])]);
      await ctx.close();
    }
    console.log(
      `T8 ${V} hints hovered per screen: ` +
        per.map(p => `${p[0]} ${p[1]} (${p[2]} cut)`).join(", ") +
        `; in all ${all}, ${cut} cut`
    );
    await step(
      `T8 ${V} five screens: every visible hint is whole and reads its data-tip (${all} hovered, ${cut} cut)`,
      async () => (all >= 40 && cut === 0) || per.filter(p => p[2]).map(p => [p[0], p[2], p[3]])
    );
  }
  /* T10 (beyond the bar) the side bar folded: the hint of an icon is whole, to its right */
  {
    const { ctx, pg } = await open("view=o01-needs", vp);
    await step(`T10 ${V} the side bar folded: the hint of an icon is whole, to the right of the icon`, async () => {
      await pg.click('.side [data-act="collapse"]');
      await pg.waitForTimeout(400);
      const t = await pg.evaluate(() => {
        const e = [...document.querySelectorAll(".side .nav a.ni[data-tip-r]")].find(
          x => x.getBoundingClientRect().width > 0
        );
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, right: r.right, tip: e.dataset.tipR };
      });
      await pg.mouse.move(t.x, t.y);
      await pg.waitForTimeout(560);
      const s = await seen(pg);
      await shot(pg, `T10-side-folded-${V}-${tag}.png`);
      return (whole(s, t.tip) && s.box[0] >= t.right) || s;
    });
    await ctx.close();
  }
}
for (const vp of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 }
]) {
  const V = vp.width + "x" + vp.height;
  {
    const { ctx, pg } = await open("view=o01-needs", vp);
    const add = () =>
      pg.evaluate(() => {
        document.querySelectorAll("[data-r2]").forEach(e => e.remove());
        const e = document.createElement("button");
        e.className = "btn icon";
        e.dataset.r2 = "1";
        e.dataset.tip = "Invented pin";
        e.style.cssText = "position:fixed;z-index:5;left:420px;top:420px";
        e.innerHTML = '<svg width="14" height="14"></svg>';
        document.body.appendChild(e);
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
    const nm = () =>
      pg.evaluate(() => {
        const e = document.querySelector("[data-r2]");
        return e ? e.getAttribute("aria-label") : "gone";
      });
    await step(
      `T2-1 ${V} an icon button with a tip and no name: keyboard focus names it by its tip; the tip changed in place, the name follows; the tip removed, the name goes`,
      async () => {
        await add();
        await pg.mouse.move(5, 5);
        await pg.keyboard.press("Tab");
        await pg.evaluate(() => document.querySelector("[data-r2]").focus());
        await pg.waitForTimeout(200);
        const a = await nm(),
          sa = await seen(pg);
        await pg.evaluate(() => {
          document.querySelector("[data-r2]").dataset.tip = "Invented unpin";
        });
        await pg.waitForTimeout(150);
        const b2 = await nm(),
          sb = await seen(pg);
        await pg.evaluate(() => {
          document.querySelector("[data-r2]").removeAttribute("data-tip");
        });
        await pg.waitForTimeout(150);
        const c = await nm(),
          sc = await seen(pg);
        return (
          (a === "Invented pin" &&
            sa.text === "Invented pin" &&
            b2 === "Invented unpin" &&
            sb.text === "Invented unpin" &&
            c === null &&
            sc.shown === 0) || { a, b2, c, shown: [sa.text, sb.text, sc.shown] }
        );
      }
    );
    await step(
      `T2-2 ${V} keyboard focus, Escape, then a pointer hover of the same button: its hint shows`,
      async () => {
        const p = await add();
        await pg.mouse.move(5, 5);
        await pg.keyboard.press("Tab");
        await pg.evaluate(() => document.querySelector("[data-r2]").focus());
        await pg.waitForTimeout(200);
        const a = await seen(pg);
        await pg.keyboard.press("Escape");
        await pg.waitForTimeout(150);
        const z = await seen(pg);
        await pg.mouse.move(p.x, p.y); /* one jump, as a fast pointer: no other element on the way clears a hold */
        await pg.waitForTimeout(600);
        const h = await seen(pg);
        return (a.text === "Invented pin" && z.shown === 0 && whole(h, "Invented pin")) || { a: a.text, z: z.shown, h };
      }
    );
    await ctx.close();
  }
  {
    const { ctx, pg } = await open("view=o01-need&tab=searches", vp);
    await step(
      `T2-3 ${V} the need page: every hint of the "Who do you look for" card shows whole; lane-need.css holds neither the ::after comment nor the anchor rule`,
      async () => {
        const r = await hoverAll(pg, ".o01nt-sx", 10);
        if (r[0]) await shot(pg, `T2-3-need-card-${V}-${tag}.png`);
        const css = await pg.evaluate(async () => await (await fetch("lane-need.css", { cache: "no-store" })).text());
        const dead = {
          comment: /base\.css draws it as ::after/.test(css),
          rule: /\.o01nt-sx \[data-tip\]\{position:relative\}/.test(css)
        };
        return (
          (r.length >= 1 && r.every(x => x.ok) && !dead.comment && !dead.rule) || {
            n: r.length,
            bad: r.filter(x => !x.ok).slice(0, 2),
            dead
          }
        );
      }
    );
    await ctx.close();
  }
  for (const [front, base] of [["sample", APP_BASE], ...(REAL_BASE ? [["real", REAL_BASE]] : [])]) {
    {
      const { ctx, pg } = await open("view=o01-person&p=0&state=open", vp, false, base);
      await step(
        `T2-4 ${V} ${front}: the person's page has no data-pn-tip and no #o01pn-tip, and every hint on it shows whole`,
        async () => {
          const own = await pg.evaluate(() => ({
            pn: document.querySelectorAll("[data-pn-tip]").length,
            tip: !!document.getElementById("o01pn-tip")
          }));
          const r = await hoverAll(pg, "#view", 40);
          const w = r.find(x => /Each result/.test(x.tip));
          if (w) {
            const t = (await targets(pg, "#view", 40)).find(x => x.tip === w.tip);
            if (t) {
              await pg.mouse.move(5, 5);
              await pg.waitForTimeout(400);
              await pg.mouse.move(t.x, t.y);
              await pg.waitForTimeout(600);
              await shot(pg, `T2-4-person-${front}-${V}-${tag}.png`);
            }
          }
          const after = await pg.evaluate(() => ({
            pn: document.querySelectorAll("[data-pn-tip]").length,
            tip: !!document.getElementById("o01pn-tip")
          }));
          return (
            (own.pn === 0 && !own.tip && !after.tip && after.pn === 0 && r.length >= 5 && r.every(x => x.ok)) || {
              own,
              after,
              n: r.length,
              bad: r.filter(x => !x.ok).slice(0, 2)
            }
          );
        }
      );
      await ctx.close();
    }
    {
      const { ctx, pg } = await open("view=o01-people", vp, false, base);
      await step(
        `T2-4b ${V} ${front}: the People side panel: no data-pn-tip, no #o01pn-tip, every hint in the panel shows whole`,
        async () => {
          await pg.locator('.o01pp-page [data-t-row*=":"]:not(.o01pp-sk) .who .t').nth(1).click();
          await pg.waitForSelector("aside.o01pp-pn", { timeout: 5000 });
          await pg.waitForTimeout(700);
          const r = await hoverAll(pg, "aside.o01pp-pn", 20);
          if (r[0]) {
            const t = (await targets(pg, "aside.o01pp-pn", 20)).pop();
            if (t) {
              await pg.mouse.move(5, 5);
              await pg.waitForTimeout(400);
              await pg.mouse.move(t.x, t.y);
              await pg.waitForTimeout(600);
              await shot(pg, `T2-4b-people-panel-${front}-${V}-${tag}.png`);
            }
          }
          const own = await pg.evaluate(() => ({
            pn: document.querySelectorAll("[data-pn-tip]").length,
            tip: !!document.getElementById("o01pn-tip")
          }));
          return (
            (own.pn === 0 && !own.tip && r.length >= 3 && r.every(x => x.ok)) || {
              own,
              n: r.length,
              bad: r.filter(x => !x.ok).slice(0, 2)
            }
          );
        }
      );
      await ctx.close();
    }
  }
}
/* T9 no page error, and no [data-tip]:hover::after rule left on the page */
{
  const { ctx, pg } = await open("view=o01-needs", { width: 1440, height: 900 });
  await step("T9 0 page errors on every page opened, and the page holds no [data-tip]:hover::after rule", async () => {
    const rules = await pg.evaluate(() =>
      [...document.styleSheets].flatMap(s => {
        try {
          return [...s.cssRules].map(r => r.selectorText || "").filter(t => /\[data-tip(-r)?\]:hover::after/.test(t));
        } catch (e) {
          return [];
        }
      })
    );
    return (errs.length === 0 && rules.length === 0) || { errs: errs.slice(0, 3), rules };
  });
  await ctx.close();
}
console.log(
  `\n${n - bad} of ${n} steps OK` +
    (bad ? `, ${bad} BAD` : "") +
    (OLD ? " (OLD: commit 6090c79)" : "") +
    (OLD2 ? " (OLD2: commit b154022)" : "")
);
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
