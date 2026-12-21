/* Sample mode, no outside call. NEWDIR=<dir> serves screen-inbox.js and lane-inbox.css from that folder. */
import "./lib/env.mjs";
import { readFileSync } from "node:fs";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html",
  NEW = process.env.NEWDIR || "";
const b = await chromium.launch({ headless: true });
let bad = 0;
const errs = [];
const ok = (c, what, extra) => {
  if (!c) bad++;
  console.log(`${c ? "OK " : "BAD"} ${what}${extra !== undefined ? " " + JSON.stringify(extra) : ""}`);
};
const open = async (w, h, q) => {
  const pg = await b.newPage({ viewport: { width: w, height: h } });
  pg.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (NEW) {
    await pg.route(/\/screen-inbox\.js(\?|$)/, r =>
      r.fulfill({ contentType: "application/javascript", body: readFileSync(NEW + "/screen-inbox.js", "utf8") })
    );
    await pg.route(/\/lane-inbox\.css(\?|$)/, r =>
      r.fulfill({ contentType: "text/css", body: readFileSync(NEW + "/lane-inbox.css", "utf8") })
    );
  }
  await pg.goto(`${BASE}?view=o01-inbox&nostore=1&nopdl=1${q || ""}`, { waitUntil: "load" });
  await pg.waitForTimeout(1100);
  return pg;
};
const n = (pg, sel) => pg.locator(sel).count(),
  settle = pg => pg.waitForTimeout(450);
{
  const pg = await open(1440, 900, "&state=thread");
  await pg.keyboard.press("Escape");
  await settle(pg); /* the state opens the profile: close it */
  ok(
    (await n(pg, ".o01ib-fb [data-s-menu]")) === 4,
    "four filters, one per question: turn, need, channel, contact",
    await n(pg, ".o01ib-fb [data-s-menu]")
  );
  ok((await n(pg, ".o01ib-pg")) >= 2, "people with several threads are groups", await n(pg, ".o01ib-pg"));
  const sub = ".o01ib-pg.open .o01ib-r.sub";
  ok((await n(pg, sub)) === 2, "the person of the open thread is unfolded into one line per thread", await n(pg, sub));
  ok(
    (await n(pg, `${sub} .o01ib-fs .o01ib-chb`)) === 2 &&
      (await n(pg, `${sub} .o01ib-fs .nd`)) === 2 &&
      (await n(pg, `${sub} .o01ib-fs .o01ib-wa`)) === 2,
    "each thread line names its channel, its need and who holds it"
  );
  ok(
    (await n(pg, ".o01ib-cv .o01ib-m.w-col")) === 0 && (await n(pg, ".o01ib-cv .o01ib-m")) >= 2,
    "my thread holds my letters and the person's, none of a colleague",
    [await n(pg, ".o01ib-cv .o01ib-m"), await n(pg, ".o01ib-cv .o01ib-m.w-col")]
  );
  await pg.locator('.o01ib-cv [data-s-menu="beside"]').click();
  await settle(pg);
  await pg.locator(".o01ib-bm [data-s-bes]").first().click();
  await settle(pg);
  ok(
    (await n(pg, ".o01ib-bs")) === 1 &&
      (await n(pg, ".o01ib-bs .o01ib-m.w-col")) >= 1 &&
      (await n(pg, ".o01ib-bs textarea")) === 0 &&
      (await n(pg, ".o01ib-cv textarea")) === 1,
    "Read beside: the colleague's thread opens in its own column, read-only, while my reply box stays"
  );
  ok(/Read-only/.test(await pg.locator(".o01ib-bs").innerText()), "the column says Read-only");
  await pg.keyboard.press("Escape");
  await settle(pg);
  ok((await n(pg, ".o01ib-bs")) === 0, "Escape closes the column");
  await pg.locator(`${sub}`).nth(1).click();
  await settle(pg);
  ok(
    (await n(pg, ".o01ib-cv textarea")) === 0 &&
      (await n(pg, ".o01ib-cv [data-s-ask]")) === 1 &&
      (await n(pg, ".o01ib-cv .o01ib-cp [data-s-nt]")) === 1,
    "a colleague's thread opened as the main one is read-only: Ask for a hand-over, New thread"
  );
  await pg.locator(".o01ib-cv .o01ib-cp [data-s-nt]").click();
  await settle(pg);
  ok(
    (await n(pg, ".o01ov .o01ib-sh.nt")) === 1 &&
      (await pg.locator(".o01ov").evaluate(e => e.matches(":popover-open"))),
    "New thread opens a sheet in the shared popup layer"
  );
  await pg.locator('.o01ov [data-s-ntch="ol"]').click();
  await settle(pg);
  await pg.locator(".o01ov [data-s-ntok]").click();
  await settle(pg);
  ok(
    (await n(pg, sub)) === 3 && (await n(pg, `${sub}.on`)) === 1,
    "the new thread is a third line under the person, selected",
    await n(pg, sub)
  );
  ok(
    (await n(pg, ".o01ib-cv .o01ib-ne")) === 1 &&
      (await n(pg, ".o01ib-cv textarea")) === 1 &&
      (await pg.locator(".o01ib-cv .o01ib-rc").innerText())
        .toLowerCase()
        .includes(String(await pg.evaluate(() => window.moonshine.APPSERVICE.emailName)).toLowerCase()),
    "it opens empty, with a reply box fixed to its channel (the e-mail, by the name the page gives it)"
  );
  await pg.locator('.o01ib-fb [data-s-menu="who"]').click();
  await settle(pg);
  await pg.locator('.o01ib-fm [data-s-who="1"]').click();
  await settle(pg);
  const held = await pg.evaluate(() =>
    [...document.querySelectorAll(".o01ib-r[data-s-th] .o01ib-fs .o01ib-wa")].map(e => e.className.includes("w-col"))
  );
  ok(
    held.length >= 2 && held.every(Boolean),
    "the contact filter keeps only the threads a colleague holds",
    held.length
  );
  ok((await n(pg, "[data-s-clear]")) === 1, "with a filter on, one control clears the filters");
  {
    const sel = await pg.evaluate(() => {
      const o = document.querySelector(".o01ib-r.on[data-s-th], .o01ib-r[aria-current='true']");
      return { shown: !!o, note: (document.querySelector(".o01ib-hid") || {}).innerText || "" };
    });
    ok(
      sel.shown ? sel.note === "" : /hidden by the filters/.test(sel.note),
      "when a filter hides the open thread, the list says so (and says nothing when it is shown)",
      sel
    );
  }
  await pg.locator("[data-s-clear]").click();
  await settle(pg);
  ok(
    (await n(pg, "[data-s-clear]")) === 0 && (await n(pg, ".o01ib-r[data-s-th]")) >= 8,
    "it brings every thread back in one click",
    await n(pg, ".o01ib-r[data-s-th]")
  );
  await pg.locator(".o01ib-pg.open [data-s-fold]").first().click();
  await settle(pg);
  ok((await n(pg, ".o01ib-pg.open")) < 2, "a click on the person folds his threads");
  await pg.locator(".o01ib-cv [data-s-prof]").first().click();
  await settle(pg);
  ok(
    (await n(pg, ".o01ib-pp .o01ib-tl .o01ib-to")) === 3,
    "the profile lists the three threads with this person",
    await n(pg, ".o01ib-pp .o01ib-tl .o01ib-to")
  );
  await pg.close();
}
{
  const pg = await open(1280, 800, "&state=beside");
  ok(
    (await n(pg, ".o01ib-bs")) === 1 && !(await pg.locator(".o01ib-lc").isVisible()),
    "at 1280 the reading column hides the list"
  );
  await pg.locator(".o01ib-cv [data-s-list]").click();
  await settle(pg);
  ok(await pg.locator(".o01ib-lc").isVisible(), "the list button brings it back");
  ok(!(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "no sideways scroll at 1280");
  await pg.close();
}
ok(errs.length === 0, "0 page errors", errs.slice(0, 3));
console.log(bad ? `RESULT ${bad} step(s) FAILED` : "RESULT all steps OK");
await b.close();
process.exit(bad ? 1 : 0);
