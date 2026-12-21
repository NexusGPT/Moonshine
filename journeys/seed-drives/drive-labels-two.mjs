// node journeys/v3/drive-labels-two.mjs
// APP_BASE: sample address; APP_REAL: real mode over the invented database (read only). CAPS=<dir> writes one picture per point and size.
// Every address carries nostore=1 and nopdl=1. No call leaves localhost; the people search is refused.
// L1 People table head (copy table and the old table, copy=0): a group that shows ONE column has no group label (one label only);
//    a group of two or more columns keeps its label; every shown column keeps its label and its sort. Checked for each count of shown
//    columns the Columns menu gives: as first shown, each group of two or more brought down to one column, then back, then Show all.
// L2 Client page, a client named in the address that is not found: "This client was not found", one sentence naming the client asked for,
//    (one sentence; it may wrap at the width of the shared empty card), no "copy", "address", "hold" or the CRM product's name; the "Back to Clients" button opens the Clients list.
// L3 Clients list foot when some pages of the list did not answer (real mode; the answers of the page reads are cut here, nothing is written):
//    the foot says some clients could not be read, with no "copy".
import "./lib/env.mjs";
import path from "node:path";
import { crmWord } from "../lib/crm-word.mjs";
/* the word of the CRM product (read from connectors/crm/, never written here): a label or a sentence of the core says "CRM", never the product */
const PRODUCT = new RegExp(
  "\\b" + crmWord(path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..")) + "\\b",
  "i"
);
const APP_BASE = process.env.APP_BASE || "http://localhost:5529/app/ui/index.html";
const APP_REAL = process.env.APP_REAL || "http://localhost:5530/app/ui/index.html";
const CAPS = process.env.CAPS || "";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const U = q => APP_BASE + "?" + q + "&nostore=1&nopdl=1&chrome=0";
const MISSING = "Nowhere Invented Test Client";
console.log("APP_BASE " + APP_BASE + " APP_REAL " + APP_REAL);
for (const [W, H] of [
  [1440, 900],
  [1280, 800]
]) {
  const ctx = await b.newContext({ viewport: { width: W, height: H } }),
    pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  pg.setDefaultNavigationTimeout(30000);
  const errs = [];
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  await pg.route(
    u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new globalThis.URL(u).pathname),
    r => r.abort()
  );
  async function step(name, act, check) {
    n++;
    try {
      await act();
      await pg.waitForTimeout(300);
      const r = await check();
      const ok = r === true;
      if (!ok) bad++;
      console.log(
        (ok ? "OK  " : "BAD ") +
          String(n).padStart(3) +
          ` ${W} ` +
          name +
          (ok ? "" : " -> " + JSON.stringify(r).slice(0, 600))
      );
    } catch (e) {
      bad++;
      console.log(
        "BAD " + String(n).padStart(3) + ` ${W} ` + name + " -> " + String(e).slice(0, 240).replace(/\n/g, " ")
      );
    }
  }
  const shot = async (name, sel) => {
    if (!CAPS) return;
    try {
      await pg
        .locator(sel)
        .first()
        .screenshot({ path: path.join(CAPS, `${name}-${W}.png`) });
      console.log(`  picture ${name}-${W}.png`);
    } catch (e) {
      console.log("  picture " + name + " not taken: " + String(e).slice(0, 120));
    }
  };
  const view = () =>
    pg.evaluate(() => ((document.querySelector("#view .scr") || {}).className.match(/v-(\S+)/) || [])[1]);

  /* ---------- L1 People head ---------- */
  const read = () =>
    pg.evaluate(() => {
      const root = document.querySelector(".o01pp-page");
      if (!root) return { err: "no people page" };
      const gr = root.querySelector(".o01tr.th.grp"),
        hr = root.querySelector(".o01tr.th:not(.grp)");
      if (!gr || !hr) return { err: "no head" };
      const groups = [...gr.children]
        .filter(c => !c.classList.contains("bs0"))
        .map(c => ({
          span: +((c.getAttribute("style") || "").match(/span (\d+)/) || [0, 1])[1],
          label: c.textContent.trim()
        }));
      const cols = [...hr.children]
        .filter(c => !c.classList.contains("bs0") && !c.classList.contains("bs1"))
        .map(c => ({ label: c.textContent.trim(), sort: !!c.querySelector("[data-t-sort]") }));
      return { groups, cols };
    });
  const SORT = new Map(); /* label -> sort flag as first seen on this page: no column may lose its sort */
  const rule = async label => {
    const r = await read();
    if (r.err) return r;
    const out = [];
    r.groups.forEach(g => {
      if (g.span === 1 && g.label) out.push(["one column, a group label too", g.label]);
      if (g.span > 1 && !g.label) out.push(["several columns, no group label", g.span]);
      if (PRODUCT.test(g.label)) out.push(["names the CRM product", g.label]);
    });
    if (r.groups.reduce((a, g) => a + g.span, 0) !== r.cols.length)
      out.push(["group spans do not add up to the columns", r.groups.map(g => g.span), r.cols.length]);
    r.cols.forEach(c => {
      if (!c.label) out.push(["a column with no label"]);
      if (PRODUCT.test(c.label)) out.push(["names the CRM product", c.label]);
      if (!SORT.has(c.label)) SORT.set(c.label, c.sort);
      else if (SORT.get(c.label) && !c.sort) out.push(["a column lost its sort", c.label]);
    });
    const g = r.groups.map(x => x.span + ":" + (x.label || "-")),
      cl = r.cols.map(c => c.label + (c.sort ? "" : "(no sort)"));
    console.log(`  head ${W} ${label}: groups ${JSON.stringify(g)} columns ${JSON.stringify(cl)}`);
    return out.length ? { out, groups: g } : true;
  };
  const menuOpen = async () => {
    if (!(await pg.locator(".o01pp-page .o01nt-cm").count())) {
      await pg.click('.o01pp-page [data-t-menu="cols"]');
      await pg.waitForTimeout(250);
    }
  };
  const menuClose = async () => {
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(200);
    if (await pg.locator(".o01pp-page .o01nt-cm").count()) {
      await pg.click('.o01pp-page [data-t-menu="cols"]').catch(() => {});
      await pg.waitForTimeout(200);
    }
  };
  const menuGroups = async () => {
    await menuOpen();
    const g = await pg.evaluate(() =>
      [...document.querySelectorAll(".o01pp-page .o01nt-cm [data-t-cg]")].map(x => ({
        g: x.dataset.tCg,
        on: [...x.querySelectorAll("[data-t-ci].on")].map(i => i.dataset.tCi)
      }))
    );
    await menuClose();
    return g;
  };
  const toggle = async id => {
    await menuOpen();
    await pg.click(`.o01pp-page [data-t-col="${id}"]`);
    await pg.waitForTimeout(350);
  };
  for (const [tbl, q] of [
    ["copy table", "view=o01-people&copy=1"],
    ["old table (copy=0)", "view=o01-people&copy=0"]
  ]) {
    SORT.clear();
    await step(
      `L1 People ${tbl}, the columns shown at first: no group label over one column, the group label over two or more, every column its label and sort`,
      async () => {
        await pg.goto(U(q), { waitUntil: "load" });
        await pg.waitForSelector(".o01pp-page .o01tr.th.grp", { timeout: 20000 });
        await pg.waitForTimeout(1200);
      },
      () => rule(tbl + " first")
    );
    if (tbl === "copy table") await shot("l1-people-head-first", ".o01pp-page .o01bw");
    const gs = await menuGroups();
    console.log(`  menu ${W} ${tbl}: ${JSON.stringify(gs.map(x => x.g + ":" + x.on.length))}`);
    for (const g of gs.filter(x => x.on.length >= 2)) {
      const off = g.on.slice(1);
      await step(
        `L1 People ${tbl}, Columns menu: the group ${g.g} brought from ${g.on.length} columns to one`,
        async () => {
          for (const id of off) await toggle(id);
          await menuClose();
        },
        () => rule(`${tbl} ${g.g} at 1`)
      );
      if (tbl === "copy table" && g === gs.filter(x => x.on.length >= 2)[0])
        await shot("l1-people-head-one", ".o01pp-page .o01bw");
      await step(
        `L1 People ${tbl}, Columns menu: the group ${g.g} back to ${g.on.length} columns`,
        async () => {
          for (const id of off) await toggle(id);
          await menuClose();
        },
        () => rule(`${tbl} ${g.g} back at ${g.on.length}`)
      );
    }
    await step(
      `L1 People ${tbl}, Columns menu: Show all`,
      async () => {
        await menuOpen();
        if (await pg.locator(".o01pp-page [data-t-colall]:not([disabled])").count())
          await pg.click(".o01pp-page [data-t-colall]");
        await pg.waitForTimeout(350);
        await menuClose();
      },
      () => rule(`${tbl} show all`)
    );
  }

  /* ---------- L2 client page, a named client that is not found ---------- */
  await step(
    'L2a Client page, a client named in the address and not found: "This client was not found", one sentence naming the client, no copy/address/hold, Back to Clients',
    async () => {
      await pg.goto(U("view=o01-client&client=" + encodeURIComponent(MISSING)), { waitUntil: "load" });
      await pg.waitForSelector("[data-cl2-state='missing']", { timeout: 20000 });
      await pg.waitForTimeout(500);
    },
    async () =>
      pg.evaluate(
        ([nm, product]) => {
          const s = document.querySelector("[data-cl2-state='missing']"),
            t = s.innerText.replace(/\s+/g, " ").trim(),
            bb = s.querySelector(".o01nt-none b"),
            sm = s.querySelector(".o01nt-none small"),
            btn = s.querySelector('[data-go="o01-clients"]');
          const lh = sm ? parseFloat(getComputedStyle(sm).lineHeight) || 18 : 0,
            lines = sm ? Math.round(sm.getBoundingClientRect().height / lh) : 0;
          const ok =
            !!bb &&
            bb.textContent.trim() === "This client was not found" &&
            !!sm &&
            sm.textContent.includes(nm) &&
            /^[^.]+\.$/.test(sm.textContent.replace(nm, "N").trim()) &&
            !/\bcopy\b|address|\bhold/i.test(t) &&
            !new RegExp(product, "i").test(t) &&
            !!btn &&
            btn.getBoundingClientRect().width > 0 &&
            /^Back to Clients$/.test(btn.textContent.trim());
          return (
            ok || {
              t,
              title: bb && bb.textContent.trim(),
              line: sm && sm.textContent,
              lines,
              btn: btn ? btn.textContent.trim() : null
            }
          );
        },
        [MISSING, PRODUCT.source]
      )
  );
  await shot("l2-client-notfound", "[data-cl2-state='missing']");
  await step(
    "L2b the Back to Clients button opens the Clients list",
    async () => {
      await pg.click("[data-cl2-state='missing'] [data-go=\"o01-clients\"]");
      await pg.waitForTimeout(900);
    },
    async () => {
      const v = await view();
      return v === "o01-clients" || { view: v };
    }
  );

  /* ---------- L3 Clients foot, some pages did not answer (real mode, read only) ---------- */
  {
    let cut = 0;
    /* the first page answers as it is, with a total of 400 more lines than it holds, so the page asks for the rest; the rest answers none
       and each later page answers "no answer": the list is short by those pages, whatever the size of the run's copy */
    await pg.route(
      u => new globalThis.URL(u).pathname === "/api/v3/copy/clients",
      async r => {
        const body = JSON.parse(r.request().postData() || "{}");
        if (!body.offset) {
          const res = await r.fetch();
          const j = await res.json();
          if (Array.isArray(j.clients)) j.total = j.clients.length + 400;
          return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(j) });
        }
        cut++;
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ mode: "real", available: false, reason: "no answer (test)" })
        });
      }
    );
    await step(
      'L3 Clients list foot, some pages did not answer: it says some clients could not be read, with no "copy"',
      async () => {
        await pg.goto(APP_REAL + "?view=o01-clients&real=1&nopdl=1&chrome=0", { waitUntil: "load" });
        await pg.waitForFunction(
          () => {
            const f = document.querySelector("[data-cls-ft]");
            return !!f && /did not answer|could not be read/.test(f.textContent);
          },
          null,
          { timeout: 30000 }
        );
        await pg.waitForTimeout(500);
      },
      async () => {
        const t = (await pg.locator("[data-cls-ft]").innerText()).replace(/\s+/g, " ").trim();
        console.log(`  foot ${W}: ${t} (answers cut: ${cut})`);
        return (
          (/^\d[\d,]* clients?( · sorted by [a-z ]+)? · some clients could not be read; reload to try again$/.test(t) &&
            !/copy|CRM/i.test(t)) ||
          t
        );
      }
    );
    await shot("l3-clients-foot", "[data-cls-ft]");
    await pg.unroute(u => new globalThis.URL(u).pathname === "/api/v3/copy/clients").catch(() => {});
  }
  if (errs.length) {
    bad++;
    n++;
    console.log(`BAD ${String(n).padStart(3)} ${W} page errors: ${JSON.stringify(errs.slice(0, 5))}`);
  }
  await ctx.close();
}
clearTimeout(kill);
await b.close();
console.log(`RESULT ${bad ? bad + " of " + n + " steps BAD" : "all " + n + " steps OK"}`);
process.exit(bad ? 1 : 0);
