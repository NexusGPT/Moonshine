// node journeys/v3/drive-small-texts.mjs      sample data (the page's own invented copy), at 1440x900 and 1280x800
// APP_BASE sets the app address. CAPS=<dir> writes one picture per point and size. Every address carries nostore=1 and nopdl=1.
// S1 Home, card "Outreach funnel": no text of the card's head is cut, clipped or out of the card; no text of it is hidden.
// S2 Table heads (the shared head of window.moonshine.O01TABLE): a group that shows ONE column has no group label (one label only);
//    a group of two or more columns keeps its label; every shown column keeps its label, and each sortable column its sort button.
//    Checked on the Clients list (which sets oneLabel) for several counts of shown columns (changed with the Columns menu); the People head is printed as INFO.
// S3 Clients list foot: the count and the sort only (no "drawn as you scroll").
// S4 Client page with no client named: plain words that the client was not found, a button to the Clients list that opens it;
//    neither "address" nor "copy" in the card.
// S5 Client page (Brivane Group, a client of the invented copy): the label reads "In the CRM since <year>".   S6 Contacts tab: the foot reads "From the CRM." (or "From the CRM. <n> ... left out.").
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5527/app/ui/index.html";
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
console.log("APP_BASE " + APP_BASE);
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
      const el = sel ? pg.locator(sel).first() : null;
      if (el) await el.screenshot({ path: path.join(CAPS, `${name}-${W}.png`) });
      else await pg.screenshot({ path: path.join(CAPS, `${name}-${W}.png`) });
    } catch (e) {
      console.log("  picture " + name + " not taken: " + String(e).slice(0, 120));
    }
  };
  const view = () =>
    pg.evaluate(() => ((document.querySelector("#view .scr") || {}).className.match(/v-(\S+)/) || [])[1]);

  /* ---------- S1 Home, funnel card head ---------- */
  await step(
    'S1 Home, card "Outreach funnel": every text of the head is whole, inside the card and inside every box that clips it; none hidden',
    async () => {
      await pg.goto(U("view=o01-home"), { waitUntil: "load" });
      await pg.waitForSelector(".o01h .o01card .mh .o01leg", { timeout: 15000 });
      await pg.waitForTimeout(900);
    },
    async () =>
      pg.evaluate(() => {
        const card = [...document.querySelectorAll(".o01h .o01card")].find(c =>
          /Outreach funnel/.test((c.querySelector(".mh h3") || {}).textContent || "")
        );
        if (!card) return "no funnel card";
        const mh = card.querySelector(".mh"),
          C = card.getBoundingClientRect(),
          out = [];
        const items = [
          mh.querySelector("h3"),
          mh.querySelector(".muted"),
          ...mh.querySelectorAll(".o01leg > span")
        ].filter(Boolean);
        for (const e of items) {
          const r = e.getBoundingClientRect(),
            cs = getComputedStyle(e),
            t = e.textContent.trim();
          if (!r.width || !r.height || cs.visibility === "hidden" || cs.display === "none") {
            out.push(["hidden", t]);
            continue;
          }
          if (e.scrollWidth > e.clientWidth + 1) out.push(["cut", t, e.scrollWidth, e.clientWidth]);
          if (r.left < C.left - 0.5 || r.right > C.right + 0.5)
            out.push(["out of the card", t, Math.round(r.right), Math.round(C.right)]);
          for (let a = e.parentElement; a && a !== card.parentElement; a = a.parentElement) {
            const s = getComputedStyle(a);
            if (s.overflowX !== "visible") {
              const q = a.getBoundingClientRect();
              if (r.left < q.left - 0.5 || r.right > q.right + 0.5 || r.bottom > q.bottom + 0.5)
                out.push(["clipped by " + a.className, t, Math.round(r.right), Math.round(q.right)]);
            }
          }
          if (/CRM/.test(t)) out.push(["names the CRM product", t]);
        }
        const leg = mh.querySelectorAll(".o01leg > span").length,
          cnt = (mh.querySelector(".muted") || {}).textContent || "";
        if (!leg) out.push(["no legend entry"]);
        if (!/^\d+ open needs?$/.test(cnt.trim())) out.push(["count text", cnt]);
        return out.length ? { out, leg, cnt } : true;
      })
  );
  await shot("s1-home-funnel", ".o01h .o01c2 > .o01card:nth-child(2)");

  /* ---------- S2 table heads ---------- */
  const headRule = (scope, noSort) =>
    pg.evaluate(
      ([scope, noSort]) => {
        const root = document.querySelector(scope);
        if (!root) return { err: "no " + scope };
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
        const bad = [];
        groups.forEach(g => {
          if (g.span === 1 && g.label) bad.push(["one column, a group label too", g.label]);
          if (g.span > 1 && !g.label) bad.push(["several columns, no group label", g.span]);
        });
        if (groups.reduce((a, g) => a + g.span, 0) !== cols.length)
          bad.push(["group spans do not add up to the columns", groups.map(g => g.span), cols.length]);
        cols.forEach(c => {
          if (!c.label) bad.push(["a column with no label"]);
          if (!c.sort && !noSort.includes(c.label)) bad.push(["a column with no sort", c.label]);
          if (/CRM/.test(c.label)) bad.push(["names the CRM product", c.label]);
        });
        groups.forEach(g => {
          if (/CRM/.test(g.label)) bad.push(["names the CRM product", g.label]);
        });
        return {
          bad,
          groups: groups.map(g => g.span + ":" + (g.label || "-")),
          cols: cols.map(c => c.label + (c.sort ? "" : "(no sort)"))
        };
      },
      [scope, noSort]
    );
  const colToggle = async id => {
    if (!(await pg.locator(`[data-t-col="${id}"]`).count())) {
      await pg.click('.o01cls-page [data-t-menu="cols"]');
      await pg.waitForTimeout(250);
    }
    await pg.click(`[data-t-col="${id}"]`);
    await pg.waitForTimeout(350);
  };
  const closeMenu = async () => {
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(200);
    if (await pg.locator(".o01nt-cm").count()) {
      await pg.click('.o01cls-page [data-t-menu="cols"]').catch(() => {});
      await pg.waitForTimeout(200);
    }
  };
  const clientsHead = async label => {
    const r = await headRule(".o01cls-page", ["Needs"]);
    console.log(`  head ${W} ${label}: groups ${JSON.stringify(r.groups)} columns ${JSON.stringify(r.cols)}`);
    return r.err ? r : r.bad.length ? r : true;
  };
  await step(
    "S2a Clients list, the columns shown at first: one label over a one-column group, the group label over two or more",
    async () => {
      await pg.goto(U("view=o01-clients"), { waitUntil: "load" });
      await pg.waitForSelector(".o01cls-page .o01tr.th.grp", { timeout: 20000 });
      await pg.waitForTimeout(900);
    },
    () => clientsHead("first")
  );
  await shot("s2-clients-head-first", ".o01cls-page .o01bw");
  await step(
    "S2b Clients list, Columns menu: Mine shown (the Owner group has two columns)",
    () => colToggle("mine"),
    async () => {
      await closeMenu();
      return clientsHead("mine shown");
    }
  );
  await shot("s2-clients-head-mine", ".o01cls-page .o01bw");
  await step(
    "S2c Clients list, Columns menu: Town shown too (the Client group has one column)",
    () => colToggle("town"),
    async () => {
      await closeMenu();
      return clientsHead("town shown");
    }
  );
  await step(
    "S2d Clients list, Columns menu: Placed now and Accepted hidden (the Work group has one column)",
    async () => {
      await colToggle("placed");
      await colToggle("acc");
    },
    async () => {
      await closeMenu();
      return clientsHead("work one");
    }
  );
  await shot("s2-clients-head-work1", ".o01cls-page .o01bw");
  await step(
    "S2e Clients list, Columns menu: Show all (every group has two or more columns)",
    async () => {
      if (!(await pg.locator("[data-t-colall]").count())) {
        await pg.click('.o01cls-page [data-t-menu="cols"]');
        await pg.waitForTimeout(250);
      }
      await pg.click("[data-t-colall]");
      await pg.waitForTimeout(350);
    },
    async () => {
      await closeMenu();
      return clientsHead("show all");
    }
  );
  /* the People page takes the same rule only when screen-people.js sets oneLabel: true on its table (another builder's file): read here, not judged */
  {
    await pg.goto(U("view=o01-people"), { waitUntil: "load" });
    await pg.waitForSelector(".o01pp-page .o01tr.th.grp", { timeout: 20000 }).catch(() => {});
    await pg.waitForTimeout(900);
    const r = await headRule(".o01pp-page", []);
    console.log(
      `INFO ${W} People head (not judged; the rule needs oneLabel in screen-people.js): groups ${JSON.stringify(r.groups)} one-column groups with a label ${JSON.stringify((r.bad || []).filter(x => x[0] === "one column, a group label too").map(x => x[1]))}`
    );
    await shot("s2-people-head", ".o01pp-page .o01bw");
  }

  /* ---------- S3 Clients foot ---------- */
  await step(
    "S3 Clients list foot: the count and the sort only",
    async () => {
      await pg.goto(U("view=o01-clients"), { waitUntil: "load" });
      await pg.waitForSelector("[data-cls-ft]", { timeout: 20000 });
      await pg.waitForTimeout(700);
    },
    async () => {
      const t = (await pg.locator("[data-cls-ft]").innerText()).replace(/\s+/g, " ").trim();
      console.log(`  foot ${W}: ${t}`);
      return (/^\d[\d,]* clients?( · sorted by [a-z ]+)?$/.test(t) && !/scroll|drawn|CRM/i.test(t)) || t;
    }
  );
  await shot("s3-clients-foot", "[data-cls-ft]");

  /* ---------- S4 client page, no client named ---------- */
  await step(
    'S4a Client page with no client named: plain not-found words, no "address", no "copy", a button to the Clients list',
    async () => {
      await pg.goto(U("view=o01-client"), { waitUntil: "load" });
      await pg.waitForSelector("[data-cl2-state='missing']", { timeout: 20000 });
      await pg.waitForTimeout(500);
    },
    async () =>
      pg.evaluate(() => {
        const s = document.querySelector("[data-cl2-state='missing']"),
          t = s.innerText.replace(/\s+/g, " ").trim(),
          btn = s.querySelector('[data-go="o01-clients"]');
        return (
          (/not found/i.test(t) && !/address|copy|CRM/i.test(t) && !!btn && btn.getBoundingClientRect().width > 0) || {
            t,
            btn: !!btn
          }
        );
      })
  );
  await shot("s4-client-missing", "[data-cl2-state='missing']");
  await step(
    "S4b the button opens the Clients list",
    async () => {
      await pg.click("[data-cl2-state='missing'] [data-go=\"o01-clients\"]");
      await pg.waitForTimeout(900);
    },
    async () => {
      const v = await view();
      return v === "o01-clients" || { view: v };
    }
  );

  /* ---------- S5, S6 client page labels ---------- */
  await step(
    'S5 Client page: the label reads "In the CRM since <year>"',
    async () => {
      await pg.goto(U("view=o01-client&client=" + encodeURIComponent("Brivane Group")), { waitUntil: "load" });
      await pg.waitForFunction(
        () => {
          const s = document.querySelector("#view .scr.v-o01-client");
          return !!s && !s.querySelector(".o01cl2-load");
        },
        null,
        { timeout: 20000 }
      );
      await pg.waitForTimeout(500);
    },
    async () => {
      const t = await pg.locator('[data-tip="The day the client entered the CRM"]').allInnerTexts();
      console.log(`  since ${W}: ${JSON.stringify(t)}`);
      return (t.length >= 1 && t.every(x => /^In the CRM since \d{4}$/.test(x.trim()))) || t;
    }
  );
  await shot("s5-client-since", '[data-tip="The day the client entered the CRM"]');
  await step(
    'S6 Contacts tab: the foot reads "From the CRM."',
    async () => {
      await pg.evaluate(() => document.querySelector('.o01cl2-menu [data-cl2-tab="contacts"]').click());
      await pg.waitForSelector(".o01cl2r-foot", { timeout: 15000 });
      await pg.waitForTimeout(400);
    },
    async () => {
      const t = (await pg.locator(".o01cl2r-foot").first().innerText()).replace(/\s+/g, " ").trim();
      console.log(`  contacts foot ${W}: ${t}`);
      return /^From the CRM(\. .+)?\.$/.test(t) || t;
    }
  );
  await shot("s6-contacts-foot", '[data-cl2-card="contacts-tab"]');
  /* The strip's height and every tile's box as on the base 57b0e493 (same log, sample and real equal). */
  const DRAWN = { title: 83.0, big: 116.4 },
    STRIP = { 1440: 84.1, 1280: 83.3 },
    BOXES = {
      1440: [
        [230, 70, 150, 84],
        [390, 70, 253, 84],
        [653, 70, 225, 84],
        [887, 70, 187, 84],
        [1084, 70, 168, 84],
        [1263, 70, 159, 84]
      ],
      1280: [
        [230, 70, 150, 83],
        [390, 70, 281, 83],
        [680, 70, 225, 83],
        [915, 70, 178, 83],
        [1103, 70, 159, 83],
        [0, 0, 0, 0]
      ]
    };
  for (const [mode, url] of [
    ["sample", U("view=o01-clients")],
    ["real", (process.env.APP_REAL || "http://localhost:5528/app/ui/index.html") + "?view=o01-clients&nopdl=1&chrome=0"]
  ]) {
    await step(
      `S7 ${mode}: the "Open needs" tile: title top ${DRAWN.title} and big number top ${DRAWN.big} as drawn (1 px), title in line with Relationship's, strip ${STRIP[W]} px, no tile moved`,
      async () => {
        await pg.goto(url, { waitUntil: "load" });
        await pg.waitForSelector('[data-cls-tile="open"] .o01cls-big b.num', { timeout: 20000 });
        await pg.waitForTimeout(1500);
      },
      async () => {
        const m = await pg.evaluate(() => {
          const q = s => document.querySelector(s),
            top = e => Math.round(e.getBoundingClientRect().top * 10) / 10,
            st = q(".o01cls-strip");
          return {
            rel: top(q('[data-cls-tile="rel"] .o01pp-kh b')),
            title: top(q('[data-cls-tile="open"] .o01pp-kh b')),
            big: top(q('[data-cls-tile="open"] .o01cls-big b.num')),
            strip: Math.round(st.getBoundingClientRect().height * 10) / 10,
            boxes: [...st.children].map(e => {
              const x = e.getBoundingClientRect();
              return [Math.round(x.left), Math.round(x.top), Math.round(x.width), Math.round(x.height)];
            })
          };
        });
        console.log(`  open tile ${W} ${mode}: ${JSON.stringify(m)}`);
        const ok =
          Math.abs(m.title - DRAWN.title) <= 1 &&
          Math.abs(m.big - DRAWN.big) <= 1 &&
          Math.abs(m.title - m.rel) <= 1 &&
          Math.abs(m.strip - STRIP[W]) <= 0.25 &&
          JSON.stringify(m.boxes) === JSON.stringify(BOXES[W]);
        return ok || m;
      }
    );
    if (mode === "sample") await shot("s7-clients-strip", ".o01cls-strip");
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
