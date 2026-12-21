// P1 (judge people 7, line 3): the People table's Owner column cut owners' names at 1440 (136 px, narrower than at 1280). Wanted: at 1440 and 1280,
//    sample and real mode, an owner's name of up to 24 characters shows whole; a longer one ends in dots with its full text in the tip. The
//    test also counts the cut cells of EVERY column, so a column that pays the width and newly cuts its text shows in the log (CUT lines).
// C1 (judge clients 6, line 6): the panel beside the clients list shows a contact marked as deciding with the client page's "decides" badge
//    (drawing 26-client-page/clients.html:146-147), read from the client page's own document: mark it on the client page, the panel shows it at
//    once and (real mode) after a reload.
// APP_BASE: sample front. APP_REAL: real front (never port 4000). Every address carries nopdl=1; every request off this computer is aborted.
// Real mode reads the real test store but never writes it: PUTs of /api/v3/state/<key> are kept in this test's memory and merged into
// the store's GET answer, so a reload sees them. SIZES=1440x900,1280x800. OUT=<folder>: pictures and measures.json.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 600000);
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.APP_BASE || "http://localhost:5373/app/ui/index.html",
  REAL = process.env.APP_REAL || "http://localhost:5374/app/ui/index.html";
if (/:4000\b/.test(REAL)) {
  console.log("BAD APP_REAL points at port 4000");
  process.exit(2);
}
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 900)));
};
const MEAS = [];
async function open(real, size, q) {
  const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: "reduce" }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  const P = { pg, ctx, errs: [], outside: [], mem: {} };
  pg.on("pageerror", e => P.errs.push(String(e.message).slice(0, 160)));
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) P.outside.push(r.url());
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (real)
    await pg.route(
      u => /^\/api\/v3\/(state|boot)/.test(new URL(u).pathname),
      async r => {
        const q0 = r.request(),
          p = new URL(q0.url()).pathname,
          m = q0.method();
        if (m === "PUT" && p.startsWith("/api/v3/state/")) {
          try {
            P.mem[decodeURIComponent(p.split("/").pop())] = JSON.parse(q0.postData());
          } catch (e) {
            /* not JSON */
          }
          return r.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ ok: true, at: "t1" })
          });
        }
        if (m === "GET" && (p === "/api/v3/state" || p.startsWith("/api/v3/boot"))) {
          /* the start load reads boot first, then state */ const res = await r.fetch(),
            j = await res.json().catch(() => null);
          if (j && j.docs)
            for (const [k, v] of Object.entries(P.mem)) j.docs[k] = v && v.value !== undefined ? v.value : v;
          return r.fulfill({ status: res.status(), contentType: "application/json", body: JSON.stringify(j) });
        }
        if (m === "GET" && p.startsWith("/api/v3/state/")) {
          const k = decodeURIComponent(p.split("/").pop());
          if (k in P.mem) {
            const v = P.mem[k];
            return r.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ key: k, value: v && v.value !== undefined ? v.value : v, at: "t1" })
            });
          }
        }
        return r.continue();
      }
    );
  P.go = async q2 => {
    await pg.goto((real ? REAL : BASE) + `?${q2}&nopdl=1${real ? "" : "&nostore=1"}`, { waitUntil: "load" });
    await pg.waitForTimeout(3500);
  };
  await P.go(q);
  return P;
}
const shot = async (P, name) => {
  if (OUT) await P.pg.screenshot({ path: path.join(OUT, name + ".png") });
};
const ev = (P, f, a) => P.pg.evaluate(f, a).catch(e => ({ err: String(e.message).slice(0, 200) }));

/* ---- P1: every column's cut cells, and the owner cells' rule ---- */
const cols = P =>
  ev(P, async () => {
    const card = document.querySelector("#view .o01pp-page") || document.querySelector("#view"),
      head = [...card.querySelectorAll(".o01tr.th:not(.grp)")][0];
    if (!head) return { err: "no table head" };
    const hc = [...head.children].filter(x => x.matches("span.bc")),
      ids = hc.map((h, i) => {
        const rz = h.querySelector("[data-t-rz]");
        return i === 0 ? "tick" : i === 1 ? "name" : rz ? rz.dataset.tRz : (h.textContent || "").trim() || "col" + i;
      });
    const widths = hc.map(h => Math.round(h.getBoundingClientRect().width));
    const rows = [...card.querySelectorAll(".o01tr[data-t-row]")].filter(r => r.offsetHeight);
    const cutEl = el =>
      [el, ...el.querySelectorAll("*")].some(x => {
        const s = getComputedStyle(x);
        return (
          x.clientWidth > 0 &&
          x.scrollWidth > x.clientWidth + 1 &&
          (s.overflow !== "visible" || s.overflowX !== "visible")
        );
      });
    const cut = {},
      all = {};
    const owners = [];
    for (const r of rows) {
      const cs = [...r.children].filter(x => x.matches("span.bc"));
      cs.forEach((c, i) => {
        const id = ids[i] || "col" + i;
        all[id] = (all[id] || 0) + 1;
        if (cutEl(c)) cut[id] = (cut[id] || 0) + 1;
        if (id === "owner") {
          const e = c.querySelector(".o01pp-own .e");
          if (e)
            owners.push({
              name: e.textContent,
              len: e.textContent.length,
              cut:
                e.scrollWidth > e.clientWidth + 1 ||
                e.scrollHeight > e.clientHeight + 1 ||
                e.getBoundingClientRect().right > c.getBoundingClientRect().right + 0.5 ||
                e.getBoundingClientRect().bottom > c.getBoundingClientRect().bottom + 0.5,
              tip: e.getAttribute("data-tip") || ""
            });
        }
      });
    }
    /* a probe (takeover-b): an invented name of 24 characters put for a moment in a real owner cell, in its own box and font; whole = no text
     beyond the box on either axis and inside the cell, at most two lines; the cell's text is put back at once. A list whose owners all read
     "Not stated" (the sample's CRM copy names no owner) gets the owner's box of the page (face and name) in its first Owner cell for that moment.
     The Owner column is as wide as the longest name on screen needs: the name is put as the page's own (data-pp-own), the page is told to fit
     (a resize), and the cell is read after that fit; the old name is put back and the page fits again */
    const refit = () =>
      new Promise(res => {
        window.dispatchEvent(new Event("resize"));
        setTimeout(res, 500);
      });
    let probe = null,
      e0 = card.querySelector(".o01tr[data-t-row] .o01pp-own .e"),
      put = null;
    const oi = ids.indexOf("owner");
    if (!e0 && oi > -1 && rows[0]) {
      const c = [...rows[0].children].filter(x => x.matches("span.bc"))[oi];
      if (c) {
        put = { c, html: c.innerHTML };
        c.innerHTML =
          '<span class="o01pp-own"><span class="av o01pp-avb" style="--s:22px">VO</span><span class="e" data-pp-own=""></span></span>';
        e0 = c.querySelector(".e");
      }
    }
    if (e0) {
      const was = e0.textContent,
        wasOwn = e0.getAttribute("data-pp-own"),
        c0 = e0.closest("span.bc");
      e0.textContent = "Valentina Oosterhuisberg";
      e0.setAttribute("data-pp-own", "Valentina Oosterhuisberg");
      await refit();
      const rg = document.createRange();
      rg.selectNodeContents(e0);
      const tops = new Set([...rg.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top)));
      const eb = e0.getBoundingClientRect(),
        cb = c0.getBoundingClientRect();
      probe = {
        text: e0.textContent,
        len: e0.textContent.length,
        sw: e0.scrollWidth,
        cw: e0.clientWidth,
        sh: e0.scrollHeight,
        ch: e0.clientHeight,
        lines: tops.size,
        inCell: eb.right <= cb.right + 0.5 && eb.bottom <= cb.bottom + 0.5
      };
      probe.cell = Math.round(cb.width);
      e0.textContent = was;
      if (wasOwn !== null) e0.setAttribute("data-pp-own", wasOwn);
      if (put) {
        put.c.innerHTML = put.html;
        probe.made = true;
      }
      await refit();
      probe.fits = probe.sw <= probe.cw + 1 && probe.sh <= probe.ch + 1 && probe.lines <= 2 && probe.inCell;
    }
    return {
      ids,
      widths: Object.fromEntries(ids.map((id, i) => [id, widths[i]])),
      rows: rows.length,
      cut,
      all,
      owners,
      probe
    };
  });
for (const [mode, real] of [
  ["sample", false],
  ["real", true]
])
  for (const size of SIZES) {
    const SZ = size.join("x");
    const P = await open(real, size, "view=o01-people");
    await P.pg.waitForSelector("#view .o01tr[data-t-row]", { timeout: 15000 }).catch(() => {});
    await P.pg.waitForTimeout(1500);
    const r = await cols(P);
    MEAS.push({ k: `P1 ${mode} ${SZ}`, ...r });
    if (r.err) {
      say(false, `RF-P1 ${mode} ${SZ}: the People table is read`, r);
      await P.ctx.close();
      continue;
    }
    console.log(
      `CUT ${mode} ${SZ} rows ${r.rows} ` +
        r.ids
          .filter(id => id !== "tick")
          .map(id => `${id}:${r.cut[id] || 0}/${r.all[id] || 0}@${r.widths[id]}px`)
          .join(" ")
    );
    const ow = r.owners,
      short = ow.filter(o => o.len <= 24),
      long = ow.filter(o => o.len > 24);
    if (real && !ow.length)
      console.log(
        `CANNOT-SHOW RF-P1 ${mode} ${SZ}: no Owner cell of this list names an owner (the CRM copy names none); the probe below measures the column (not a pass)`
      );
    else
      say(
        ow.length > 0 && short.every(o => !o.cut),
        `RF-P1 ${mode} ${SZ}: an owner's name of up to 24 characters shows whole (${short.filter(o => !o.cut).length} of ${short.length} whole; Owner ${r.widths.owner} px)`,
        {
          cut: short
            .filter(o => o.cut)
            .slice(0, 6)
            .map(o => o.name),
          owners: ow.length
        }
      );
    say(
      !!r.probe && r.probe.fits,
      `RF-P1 ${mode} ${SZ}: an invented owner's name of 24 characters fits the Owner cell whole`,
      r.probe
    );
    say(
      long.every(o => o.tip === o.name),
      `RF-P1 ${mode} ${SZ}: a longer owner's name (${long.length} lines) carries its full text in the tip`,
      long.slice(0, 4)
    );
    await shot(P, `people-${mode}-${SZ}`);
    await P.ctx.close();
  }

/* ---- C1: the deciding contact's badge in the clients list's panel ---- */
const panel = P =>
  ev(P, () => {
    const pn = document.querySelector("aside.o01cls-pn");
    if (!pn) return { open: false };
    return {
      open: true,
      rows: [...pn.querySelectorAll('[data-cls-list="contacts"] .o01cls-row, .o01cls-row')]
        .filter(r => r.querySelector(".av"))
        .map(r => ({
          name: (r.querySelector(".t b") || {}).firstChild ? r.querySelector(".t b").firstChild.textContent : "",
          dec: !!r.querySelector(".o01cl2-dec"),
          decText: (r.querySelector(".o01cl2-dec") || {}).textContent || "",
          style: r.querySelector(".o01cl2-dec")
            ? getComputedStyle(r.querySelector(".o01cl2-dec")).borderRadius +
              "|" +
              getComputedStyle(r.querySelector(".o01cl2-dec")).fontSize
            : ""
        })),
      sw: pn.querySelectorAll("[data-cl2-decide],[data-cl2r-decide],button[aria-pressed]").length
    };
  });
for (const [mode, real] of [
  ["sample", false],
  ["real", true]
])
  for (const size of SIZES) {
    const SZ = size.join("x");
    const P = await open(real, size, "view=o01-clients");
    /* the list's rows are waited for before the click, and the panel's contacts after it (the client's record is read after the panel opens) */
    const hasContact = () =>
      P.pg
        .waitForFunction(
          () => [...document.querySelectorAll("aside.o01cls-pn .o01cls-row")].some(r => r.querySelector(".av")),
          null,
          { timeout: 15000 }
        )
        .catch(() => {});
    await P.pg.waitForSelector(".o01cls-page [data-t-row] .who b", { timeout: 15000 }).catch(() => {});
    await P.pg
      .locator(".o01cls-page [data-t-row] .who b")
      .first()
      .click()
      .catch(() => {});
    await P.pg.waitForSelector("aside.o01cls-pn", { timeout: 8000 }).catch(() => {});
    await hasContact();
    await P.pg.waitForTimeout(1000);
    const before = await panel(P),
      who = before.rows && before.rows[0] ? before.rows[0].name : "";
    if (!who) {
      say(false, `RF-C1 ${mode} ${SZ}: the panel lists a contact`, before);
      await P.ctx.close();
      continue;
    }
    /* mark that contact on the client page (Contacts tab), as a person does */
    await P.pg.click("aside.o01cls-pn [data-cls-page]").catch(() => {});
    await P.pg.waitForTimeout(3000);
    const tab = P.pg.locator('#view [data-cl2-tab="contacts"]');
    if (await tab.count()) {
      await tab
        .first()
        .click()
        .catch(() => {});
      await P.pg.waitForTimeout(1500);
    } else {
      await P.pg
        .locator("#view >> text=Contacts")
        .first()
        .click()
        .catch(() => {});
      await P.pg.waitForTimeout(1500);
    }
    const marked = await ev(
      P,
      nm => {
        const row = [...document.querySelectorAll("#view [data-cl2r-crow]")].find(r =>
          (r.textContent || "").includes(nm)
        );
        const bt = row && row.querySelector("[data-cl2r-decide]");
        if (!bt) return { ok: false, rows: document.querySelectorAll("#view [data-cl2r-crow]").length };
        if (bt.getAttribute("aria-pressed") !== "true") bt.click();
        return { ok: true };
      },
      who
    );
    await P.pg.waitForTimeout(900);
    const onPage = await ev(
      P,
      nm => {
        const row = [...document.querySelectorAll("#view [data-cl2r-crow]")].find(r =>
          (r.textContent || "").includes(nm)
        );
        return row
          ? {
              pressed: (row.querySelector("[data-cl2r-decide]") || {}).getAttribute
                ? row.querySelector("[data-cl2r-decide]").getAttribute("aria-pressed")
                : null,
              badge: !!row.querySelector(".o01cl2-dec")
            }
          : null;
      },
      who
    );
    /* back to the list, the same client's panel */
    await P.pg
      .locator(".crumbs a, .crumbs [data-go]")
      .first()
      .click()
      .catch(() => {});
    await P.pg.waitForTimeout(3000);
    if (!(await ev(P, () => !!document.querySelector("aside.o01cls-pn")))) {
      await P.pg
        .locator(".o01cls-page [data-t-row] .who b")
        .first()
        .click()
        .catch(() => {});
      await P.pg.waitForTimeout(2500);
    }
    const after = await panel(P),
      hit = (after.rows || []).find(x => x.name === who);
    say(
      marked.ok && onPage && onPage.pressed === "true",
      `RF-C1 ${mode} ${SZ}: "${who}" is marked as deciding on the client page`,
      { marked, onPage }
    );
    say(
      !!hit && hit.dec && hit.decText === "decides" && (after.rows || []).filter(x => x.dec).length === 1,
      `RF-C1 ${mode} ${SZ}: the list's panel shows the "decides" badge on that contact at once, on no other`,
      { hit, decs: (after.rows || []).filter(x => x.dec).map(x => x.name) }
    );
    say(after.sw === 0, `RF-C1 ${mode} ${SZ}: the panel shows the mark only (no switch in it)`, { switches: after.sw });
    await shot(P, `clients-panel-${mode}-${SZ}`);
    if (real) {
      await P.pg.waitForTimeout(2000);
      const kept = Object.keys(P.mem);
      await P.go("view=o01-clients");
      await P.pg
        .locator(".o01cls-page [data-t-row] .who b")
        .first()
        .click()
        .catch(() => {});
      await P.pg.waitForTimeout(3000);
      const re = await panel(P),
        h2 = (re.rows || []).find(x => x.name === who);
      say(!!h2 && h2.dec, `RF-C1 ${mode} ${SZ}: after a reload the panel still shows the badge (one stored mark)`, {
        h2,
        kept
      });
    }
    say(P.outside.length === 0, `RF-C1 ${mode} ${SZ}: no request left this computer`, P.outside.slice(0, 3));
    await P.ctx.close();
  }
/* ---- C2 (judge client 3, "Other faults seen" 1): the panel's Latest activity number equals the client page's for the same client ----
   ---- C3 (judge client 3, "Other faults seen" 2): the panel's Relationship figure "No request in 12 months" holds on at most 2 lines, uncut ---- */
const relFig = P =>
  ev(P, () => {
    const pn = document.querySelector("aside.o01cls-pn");
    if (!pn) return { open: false };
    const f = pn.querySelector(".o01cls-four .o01cls-fig"),
      b = f && f.querySelector("b"),
      r = b && b.querySelector(".o01cls-rel");
    if (!r)
      return {
        open: true,
        fig: false
      }; /* the lines of the words only (text nodes), the meter's bars aside; tops within 3 px are one line */
    const tw = document.createTreeWalker(r, NodeFilter.SHOW_TEXT),
      ts = [];
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!t.textContent.trim()) continue;
      const rg = document.createRange();
      rg.selectNodeContents(t);
      ts.push(...[...rg.getClientRects()].filter(x => x.width > 0).map(x => x.top));
    }
    const tops = new Set();
    ts.sort((a, b) => a - b).forEach(y => {
      if (![...tops].some(z => Math.abs(z - y) <= 3)) tops.add(y);
    });
    const fb = f.getBoundingClientRect(),
      rb = r.getBoundingClientRect();
    return {
      open: true,
      text: r.textContent.trim(),
      lines: tops.size,
      size: getComputedStyle(r).fontSize,
      cutX: [b, r].some(x => x.scrollWidth > x.clientWidth + 1),
      out: rb.right > fb.right + 0.5 || rb.bottom > fb.bottom + 0.5,
      fw: Math.round(fb.width)
    };
  });
for (const [mode, real] of [
  ["sample", false],
  ["real", true]
])
  for (const size of SIZES) {
    const SZ = size.join("x");
    const P = await open(real, size, "view=o01-clients");
    await P.pg.waitForSelector(".o01cls-page [data-t-row]", { timeout: 15000 }).catch(() => {});
    await P.pg.waitForTimeout(1000);
    /* C3: a client whose relationship reads "No request in 12 months" (the list's own word) */
    const noneRow = P.pg.locator(".o01cls-page [data-t-row]", { hasText: "No request in 12 months" }).first();
    if (await noneRow.count()) {
      await noneRow
        .locator(".who b")
        .first()
        .click()
        .catch(() => {});
      await P.pg.waitForSelector("aside.o01cls-pn", { timeout: 8000 }).catch(() => {});
      await P.pg.waitForTimeout(2500);
      const f = await relFig(P);
      MEAS.push({ k: `C3 ${mode} ${SZ}`, ...f });
      say(
        f.text === "No request in 12 months" && f.lines >= 1 && f.lines <= 2 && !f.cutX && !f.out,
        `RF-C3 ${mode} ${SZ}: the panel's Relationship figure "No request in 12 months" holds on at most 2 lines, no text cut`,
        f
      );
      await shot(P, `clients-panel-none-${mode}-${SZ}`);
      await P.pg.keyboard.press("Escape").catch(() => {});
      await P.pg.waitForTimeout(800);
    } else
      console.log(
        `CANNOT-SHOW RF-C3 ${mode} ${SZ}: no client of this list reads "No request in 12 months" (not a pass)`
      );
    /* C2: the first client: the panel's number, then the page's number for the same client */
    await P.go("view=o01-clients");
    await P.pg.waitForSelector(".o01cls-page [data-t-row]", { timeout: 15000 }).catch(() => {});
    await P.pg
      .locator(".o01cls-page [data-t-row] .who b")
      .first()
      .click()
      .catch(() => {});
    await P.pg.waitForSelector('aside.o01cls-pn [data-cls-sec="activity"]', { timeout: 15000 }).catch(() => {});
    await P.pg.waitForTimeout(2500);
    const pa = await ev(P, () => {
      const pn = document.querySelector("aside.o01cls-pn");
      const s = pn && pn.querySelector('[data-cls-sec="activity"] .cnt');
      return {
        client: pn ? (pn.querySelector("header .tt b") || {}).textContent : null,
        n: s ? s.textContent.trim() : null,
        lines: pn ? pn.querySelectorAll('[data-cls-list="activity"] .o01cls-row').length : null
      };
    });
    await shot(P, `clients-panel-${mode}-${SZ}-c2`);
    await P.pg.click("aside.o01cls-pn [data-cls-page]").catch(() => {});
    await P.pg.waitForSelector('#view [data-cl2-card="latest"] .o01nt-ch', { timeout: 15000 }).catch(() => {});
    await P.pg.waitForTimeout(2500);
    const pgN = await ev(P, () => {
      const h = document.querySelector('#view [data-cl2-card="latest"] .o01nt-ch .cnt'),
        t = document.querySelector('#view [data-cl2-tab="activity"] .n'),
        nm = document.querySelector("#view .crumbs b, .crumbs b");
      return {
        client: nm ? nm.textContent : null,
        n: h ? h.textContent.trim() : null,
        tab: t ? t.textContent.trim() : null
      };
    });
    MEAS.push({ k: `C2 ${mode} ${SZ}`, panel: pa, page: pgN });
    say(
      pa.n != null && pgN.n != null && pa.n === pgN.n && pa.client === pgN.client,
      `RF-C2 ${mode} ${SZ}: the panel's Latest activity number equals the client page's for the same client`,
      { panel: pa, page: pgN }
    );
    say(
      P.outside.length === 0 && P.errs.length === 0,
      `RF-C2/C3 ${mode} ${SZ}: no page error, no request left this computer`,
      { errs: P.errs.slice(0, 3), outside: P.outside.slice(0, 3) }
    );
    await P.ctx.close();
  }
if (OUT) fs.writeFileSync(path.join(OUT, "measures.json"), JSON.stringify(MEAS, null, 1));
await b.close();
clearTimeout(kill);
console.log(`RESULT ${n - bad} of ${n} steps OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
