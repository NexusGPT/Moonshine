// SAMPLE_BASE: the page address over the sample data (nostore=1 is added). REAL_BASE: the page address over the invented database (real mode, READ ONLY).
// Both are required: the test has no port of its own, so it can never run against another copy. Every address carries nopdl=1.
// DRAWN: the drawing's address (default http://localhost:8793/26-client-page/clients.html), only for the pictures. SHOTS=<folder> keeps pictures.
// Read only on the real address: the test never clicks Sync, a sort, a view or any button that saves; every call that is not a read
// (a method other than GET, except the two reads by POST: /copy/clients and /copy/people) is stopped before it leaves the page and listed.
// Point 1 (judge line 1): the CRM tile shows "CRM" and the time of the last copy, one line each; the logos counts are in the tile's tip,
//   equal to the copy's status; the strip of tiles is 84 px high at 1440 and 83 px at 1280.
// Point 2 (judge line 6): the first rows of "Latest activity" in the panel, compared with the test's own reading of the client record:
//   an action with an author shows a round face with the author's initials, else an icon; its title is the kind of action; its second line is the
//   start of its text (none when the action has no text); a proposal of people to a need shows the send icon and "N people proposed to <need>".
// The copy of this repository holds no client with actions and proposals: the script answers one whole invented client record itself
// (fixtures/drive-clients-read7-tindrabel.mjs), listed first: through the page's sample copy in sample mode, on the copy routes in real mode.
import "./lib/env.mjs";
import { record, line, inSample, route } from "./fixtures/drive-clients-read7-tindrabel.mjs";
import path from "node:path";
import os from "node:os";
import { crmWord } from "../lib/crm-word.mjs";
/* the word of the CRM product (read from connectors/crm/): the core says "CRM", never the product */
const PRODUCT = new RegExp(
  "\\b" + crmWord(path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..")) + "\\b",
  "i"
);
const SAMPLE_BASE = process.env.SAMPLE_BASE,
  REAL_BASE = process.env.REAL_BASE,
  SHOTS = process.env.SHOTS || "",
  DRAWN = process.env.DRAWN || "http://localhost:8793/26-client-page/clients.html";
if (!SAMPLE_BASE || !REAL_BASE) {
  console.log("RESULT: not run, SAMPLE_BASE and REAL_BASE are both required");
  process.exit(2);
}
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 560000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0,
  tag = "";
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK   " : "BAD  ") +
      String(n).padStart(3) +
      " [" +
      tag +
      "] " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 700))
  );
  return ok;
};
const note = l => console.log("INFO      [" + tag + "] " + l);
const load = () =>
  os
    .loadavg()
    .map(x => x.toFixed(1))
    .join(" ");
const READ_POST = /\/api\/v3\/copy\/(clients|people)$/;
const REC = record();

async function newPage(w, h, stopped, errs) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(30000);
  p.on("pageerror", e => errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      stopped.push("outside " + r.request().url().slice(0, 80));
      return r.abort();
    }
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    r => {
      const q = r.request(),
        u = new URL(q.url());
      if (q.method() === "GET" || (q.method() === "POST" && READ_POST.test(u.pathname))) return r.continue();
      stopped.push(q.method() + " " + u.pathname);
      return r.abort();
    }
  );
  return p;
}
const settle = p =>
  p.waitForFunction(
    () =>
      document.querySelector(".o01cls-page [data-t-row]") &&
      !document.querySelector("[data-cls-loading]") &&
      !document.querySelector("[data-cls-reading]"),
    null,
    { timeout: 60000 }
  );

/* the test's own reading of what the first rows of "Latest activity" must be, from the client record (never from the screen's code) */
const EXPECT = `(rec => { const u = xs => { const s = new Set(); return (xs || []).filter(x => x && !s.has(x.id) && s.add(x.id)); };
  const items = u(rec.activity && rec.activity.rows).map(a => ({ kind: "act", at: a.at, by: a.by && a.by.name ? a.by.name : null, label: (a.type && a.type.label) || null, text: String(a.text || "").replace(/\\s+/g, " ").trim() }));
  const g = new Map(); u(rec.proposals && rec.proposals.rows).forEach(r => { const k = r.need.id + "|" + String(r.at).slice(0, 10); if (!g.has(k)) g.set(k, []); g.get(k).push(r); });
  g.forEach(rs => items.push({ kind: "prop", at: rs[0].at, n: rs.length, need: rs[0].need.title, names: rs.map(r => r.person && r.person.name).filter(Boolean) }));
  const t = x => { const v = Date.parse(x.at || ""); return isNaN(v) ? -Infinity : v; };
  return items.map((x, i) => ({ x, i })).sort((a, b) => (t(b.x) - t(a.x)) || (a.i - b.i)).map(o => o.x).slice(0, 3); })`;

for (const mode of ["sample", "real"])
  for (const [W, H] of [
    [1440, 900],
    [1280, 800]
  ]) {
    tag = mode + " " + W + "x" + H;
    const stopped = [],
      errs = [];
    const pg = await newPage(W, H, stopped, errs);
    if (mode === "sample") await pg.addInitScript(inSample, { rec: REC, ln: line(REC) });
    else await route(pg, REC);
    const url =
      mode === "sample" ? SAMPLE_BASE + "?view=o01-clients&nostore=1&nopdl=1" : REAL_BASE + "?view=o01-clients&nopdl=1";
    try {
      await pg.goto(url, { waitUntil: "load" });
      await settle(pg);
      await pg.waitForTimeout(1500);
      const mm = await pg.evaluate(() => window.moonshine.O01COPY.mode);
      say(mm === mode, "the address is in " + mode + " mode", mm);

      /* ---------- the keys of one action as the page receives it ---------- */
      const keys = await pg.evaluate(async () => {
        const a = await window.moonshine.O01COPY.clients({ limit: 60, sort: "lastContact", dir: "desc" });
        for (const c of a.clients || []) {
          const r = await window.moonshine.O01COPY.client({ id: c.id });
          const x = r && r.activity && r.activity.rows && r.activity.rows[0];
          if (x)
            return {
              keys: Object.keys(x),
              type: x.type && Object.keys(x.type),
              by: x.by && Object.keys(x.by),
              about: x.about && Object.keys(x.about),
              hasBy: !!(x.by && x.by.name),
              hasText: !!x.text,
              hasLabel: !!(x.type && x.type.label)
            };
        }
        return null;
      });
      note("keys of one action as the page receives it: " + JSON.stringify(keys));

      /* ---------- point 1: the CRM tile and the strip ---------- */
      const st = await pg.evaluate(async () => {
        const s = await window.moonshine.O01COPY.status();
        return s && s.logos ? s.logos : null;
      });
      await pg
        .waitForFunction(
          () => {
            const s = document.querySelector('[data-cls-tile="crm"] .o01cls-sync small');
            return s && !/Reading/.test(s.innerText);
          },
          null,
          { timeout: 15000 }
        )
        .catch(() => {});
      const t1 = await pg.evaluate(() => {
        const strip = document.querySelector(".o01cls-strip"),
          t = document.querySelector('[data-cls-tile="crm"]'),
          sy = t.querySelector(".o01cls-sync"),
          bb = sy.querySelector("b"),
          sm = sy.querySelector("small");
        /* the lines of the text: the boxes of the text nodes only (an element's own box would count as a line), tops closer than 4 px are one line */
        const lines = e => {
          const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT),
            tops = [];
          let t;
          while ((t = w.nextNode())) {
            if (!t.nodeValue.trim()) continue;
            const r = document.createRange();
            r.selectNodeContents(t);
            [...r.getClientRects()].filter(q => q.width > 0).forEach(q => tops.push(q.top));
          }
          tops.sort((a, b) => a - b);
          return tops.filter((v, i) => i === 0 || v - tops[i - 1] >= 4).length;
        };
        const tips = [...t.querySelectorAll("[data-tip]")]
          .map(e => e.getAttribute("data-tip"))
          .concat(t.getAttribute("data-tip") || []);
        return {
          strip: Math.round(strip.getBoundingClientRect().height),
          text: t.innerText
            .split("\n")
            .map(s => s.trim())
            .filter(Boolean),
          b: bb.innerText.trim(),
          bLines: lines(bb),
          small: sm.innerText.trim(),
          smallLines: lines(sm),
          cut: sm.scrollWidth > sm.clientWidth + 1,
          tip: sy.getAttribute("data-tip") || "",
          tips
        };
      });
      note("CRM tile: " + JSON.stringify(t1) + " ; status logos " + JSON.stringify(st));
      const want = W >= 1440 ? 84 : 83;
      say(t1.strip === want, `point 1: the strip of tiles is ${want} px high (drawn and sample)`, { strip: t1.strip });
      say(
        t1.text.length === 2 &&
          t1.b === "CRM" &&
          t1.bLines === 1 &&
          t1.text[1] === t1.small &&
          t1.smallLines === 1 &&
          !t1.cut,
        'point 1: the CRM tile shows two lines only, "CRM" and the time of the last copy, each on one line, not cut',
        t1
      );
      if (st) {
        const m = /(\d[\d,]*) found, (\d[\d,]*) none, (\d[\d,]*) to read/.exec(t1.tip),
          v = m ? m.slice(1).map(x => +x.replace(/,/g, "")) : null;
        say(
          !!v && v[0] === st.found && v[1] === st.none && v[2] === st.unknown && !t1.text.some(x => /Logos/.test(x)),
          "point 1: the logos counts are not lost: the tile's tip holds found, none and to read as the copy's status gives them, the tile itself does not",
          { tip: t1.tip, st }
        );
      } else
        say(
          !/found, .* none/.test(t1.tips.join(" ")),
          "point 1: the copy gives no logos counts here (sample): the tip invents none",
          t1.tips
        );
      say(
        !PRODUCT.test(t1.text.join(" ") + " " + t1.tips.join(" ")),
        "point 1: no CRM product name in the tile or its tips",
        t1.tips
      );
      if (SHOTS) {
        const r = await pg.evaluate(() => {
          const e = document.querySelector(".o01cls-strip").getBoundingClientRect();
          return { x: e.left, y: e.top, width: e.width, height: e.height };
        });
        await pg.screenshot({
          path: path.join(SHOTS, `strip-${mode}-${W}.png`),
          clip: { x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 16 }
        });
        await pg.hover('[data-cls-tile="crm"] .o01cls-sync');
        await pg.waitForTimeout(700);
        await pg.screenshot({
          path: path.join(SHOTS, `tile-tip-${mode}-${W}.png`),
          clip: {
            x: Math.max(0, r.x - 8),
            y: Math.max(0, r.y - 8),
            width: Math.min(W - Math.max(0, r.x - 8), r.width + 16),
            height: Math.min(H - r.y, r.height + 120)
          }
        });
        await pg.mouse.move(5, H - 5);
      }

      /* ---------- point 2: the panel's "Latest activity" ---------- */
      /* the client: in the sample the first whose first three rows hold an action with an author and a proposal; in real mode the first (newest contact first) whose rows hold an action with an author, and one with a proposal when the copy has one */
      const pick = await pg.evaluate(
        async ({ E, real }) => {
          const exp = eval(E),
            out = { act: null, prop: null, both: null, scanned: 0 };
          const all = [];
          let off = 0,
            t = 0;
          do {
            const r = await window.moonshine.O01COPY.clients({
              limit: 200,
              offset: off,
              sort: "lastContact",
              dir: "desc"
            });
            if (!r || r.available === false) break;
            t = r.total;
            all.push(...r.clients);
            off += 200;
          } while (off < t && !real);
          for (const c of all.slice(0, real ? 120 : 600)) {
            const rec = await window.moonshine.O01COPY.client({ id: c.id });
            out.scanned++;
            if (!rec || !rec.client) continue;
            const e = exp(rec),
              a = e.some(x => x.kind === "act" && x.by),
              p = e.some(x => x.kind === "prop");
            if (a && !out.act) out.act = { id: c.id, name: c.name };
            if (p && !out.prop) out.prop = { id: c.id, name: c.name };
            if (a && p) {
              out.both = { id: c.id, name: c.name };
              break;
            }
          }
          return out;
        },
        { E: EXPECT, real: mode === "real" }
      );
      note(
        "clients scanned for the panel: " +
          pick.scanned +
          "; with an author in the first rows: " +
          !!pick.act +
          "; with a proposal in the first rows: " +
          !!pick.prop
      );
      const targets = [];
      if (pick.both) targets.push(["an action with an author and a proposal", pick.both]);
      else {
        if (pick.act) targets.push(["an action with an author", pick.act]);
        if (pick.prop) targets.push(["a proposal", pick.prop]);
      }
      if (!pick.prop)
        note(
          "no client of the first " +
            pick.scanned +
            " holds a proposal among its first three activity rows: the proposal row is checked in sample mode only here"
        );
      say(
        targets.length > 0 && (mode === "real" || !!pick.both),
        "point 2: the data holds a client to check (sample: an author and a proposal in its first rows)",
        pick
      );
      for (const [why, c] of targets) {
        await pg.fill("[data-t-q]", c.name);
        await pg.waitForSelector(`.o01cls-page [data-t-row="${c.id}"] .who .t`, { timeout: 30000 });
        await pg.click(`.o01cls-page [data-t-row="${c.id}"] .who .t`);
        await pg.waitForFunction(
          () =>
            document.querySelector('aside.o01cls-pn [data-cls-list="activity"] .o01cls-row') &&
            !document.querySelector("aside.o01cls-pn [data-cls-loading]"),
          null,
          { timeout: 30000 }
        );
        await pg.waitForTimeout(400);
        const exp = await pg.evaluate(async ({ E, id }) => eval(E)(await window.moonshine.O01COPY.client({ id })), {
          E: EXPECT,
          id: c.id
        });
        const got = await pg.evaluate(() =>
          [...document.querySelectorAll('aside.o01cls-pn [data-cls-list="activity"] .o01cls-row')].map(r => {
            const av = r.querySelector(".av"),
              ic = r.querySelector("svg, i[data-lucide]"),
              sm = r.querySelector(".t small"),
              bb = r.querySelector(".t b");
            const icon = ic
              ? ic.getAttribute("data-lucide") ||
                (/lucide-([a-z0-9-]+)/.exec(ic.getAttribute("class") || "") || [])[1] ||
                ""
              : "";
            return {
              av: av ? av.textContent.trim() : null,
              icon: av ? null : icon,
              title: bb ? bb.textContent.trim() : null,
              small: sm ? sm.textContent.trim() : null,
              titleCut: bb
                ? bb.scrollWidth > bb.clientWidth + 1 && getComputedStyle(bb).textOverflow !== "ellipsis"
                : false,
              out: r.scrollWidth > r.clientWidth + 1
            };
          })
        );
        const ini = s =>
          String(s || "")
            .split(/\s+/)
            .filter(Boolean)
            .map(w => w[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();
        const probs = [];
        exp.forEach((x, i) => {
          const g = got[i];
          if (!g) {
            probs.push({ i, missing: x.kind });
            return;
          }
          if (x.kind === "act") {
            if (x.by ? g.av !== ini(x.by) : g.av !== null || !g.icon || g.icon === "")
              probs.push({ i, face: g.av, icon: g.icon, author: !!x.by });
            if (g.title !== (x.label || "Action")) probs.push({ i, title: g.title, want: x.label });
            if (x.text) {
              const s = (g.small || "").replace(/…$/, "").trim();
              if (!s || !x.text.startsWith(s) || (s.length < x.text.length && !/…$/.test(g.small || "")))
                probs.push({ i, small: g.small, text: x.text.slice(0, 60) });
            } else if (g.small !== null) probs.push({ i, small: g.small, text: "(none)" });
          } else {
            const t = `${x.n} ${x.n === 1 ? "person" : "people"} proposed${x.need ? " to " + x.need : ""}`;
            if (g.icon !== "send" || g.av !== null) probs.push({ i, icon: g.icon, av: g.av });
            if (g.title !== t) probs.push({ i, title: g.title, want: t });
            if (g.small !== (x.names.length ? x.names.join(", ") : null))
              probs.push({ i, small: g.small, want: x.names.length + " names" });
          }
          if (g.titleCut || g.out) probs.push({ i, cut: true });
        });
        if (got.length !== exp.length) probs.push({ rows: got.length, want: exp.length });
        note(
          "activity rows (" +
            why +
            "): drawn " +
            JSON.stringify(
              got.map(g => ({
                face: g.av ? "initials" : null,
                icon: g.icon,
                title: g.title && g.title.replace(/proposed to .*/, "proposed to <need>"),
                line: g.small === null ? "none" : "yes"
              }))
            ) +
            " ; expected kinds " +
            JSON.stringify(exp.map(x => x.kind + (x.by ? "+author" : "") + (x.text ? "+text" : "")))
        );
        say(
          probs.length === 0,
          `point 2: "Latest activity" rows as the record says (${why}): face with initials or kind icon, kind as title, start of the text, proposals with the send icon and "N people proposed to <need>"`,
          probs
        );
        const pt = await pg.evaluate(() => document.querySelector("aside.o01cls-pn").innerText);
        say(!PRODUCT.test(pt), "point 2: no CRM product name in the panel", pt.match(PRODUCT));
        if (SHOTS)
          await pg.screenshot({
            path: path.join(SHOTS, `panel-${mode}-${W}-${why.includes("proposal") ? "prop" : "act"}.png`)
          });
        await pg.keyboard.press("Escape");
        await pg.waitForTimeout(300);
        await pg.fill("[data-t-q]", "");
        await pg.waitForTimeout(300);
      }
      say(errs.length === 0, "0 page errors", errs.slice(0, 3));
      say(
        !stopped.some(s => /^outside/.test(s)),
        "no request left localhost",
        stopped.filter(s => /^outside/.test(s)).slice(0, 3)
      );
      note(
        "calls that are not reads, stopped before they left the page: " +
          stopped.filter(s => !/^outside/.test(s)).length +
          " " +
          JSON.stringify(stopped.filter(s => !/^outside/.test(s)).slice(0, 6))
      );
    } catch (e) {
      say(false, "the run stopped", String(e).slice(0, 300));
    }
    await pg.close();
  }
if (SHOTS)
  for (const [W, H] of [
    [1440, 900],
    [1280, 800]
  ]) {
    const p = await b.newPage({ viewport: { width: W, height: H } });
    await p.route(
      u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
      r => r.abort()
    );
    try {
      await p.goto(DRAWN + "?s=2&nopdl=1", { waitUntil: "load" });
      await p.waitForTimeout(1200);
      await p.screenshot({ path: path.join(SHOTS, `drawing-s2-${W}.png`) });
      await p.goto(DRAWN + "?s=1&nopdl=1", { waitUntil: "load" });
      await p.waitForTimeout(1200);
      const h = await p.evaluate(() => {
        const e = [...document.querySelectorAll("section, div")].find(x => /strip/.test(x.className));
        return e ? Math.round(e.getBoundingClientRect().height) : null;
      });
      tag = "drawing " + W;
      note("drawn strip height (first element whose class names a strip): " + h);
    } catch (e) {
      note("drawing picture failed: " + String(e).slice(0, 120));
    }
    await p.close();
  }
await b.close();
clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK, ${bad} BAD, load ${load()}`);
process.exit(bad ? 1 : 0);
