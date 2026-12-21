// node drive-icons.mjs   Company and client icons on the list of a search (K5) and no icon request in sample data or with nostore/nopdl (K6).
// Invented people and invented domains only. Every address carries nostore=1 or nopdl=1. No outside request: the icon route is answered by
// the test itself (page.route), and the check counts every request that leaves localhost.
// K5 needs icons on, so its page gets window.APP_ICON_TEST = 1 before the app loads (no address can set it): the real tile code then asks
// the route, which this test answers with a 1x1 PNG for good-icon.com and a 404 for every other domain.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 150000);
const b = await chromium.launch({ headless: true });
const BREAK = process.env.BREAK === "1";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64"
);
const mk = (i, company, site) => ({
  id: "icon" + i,
  name: "Invented Person " + i,
  title: "Contract manager",
  company,
  companyWebsite: site,
  location: "Ghent, Belgium",
  linkedin: "",
  years: 12,
  industry: "Rail",
  skills: ["FIDIC"],
  languages: ["Dutch", "French"],
  summary: "Invented about text",
  experience: [{ title: "Contract manager", company, from: "2012", to: null, summary: "Invented work." }],
  education: []
});
const FAKE = [
  mk(0, "Good Icon Works", "good-icon.com"),
  mk(1, "Bad Icon Works", "bad-icon.com"),
  mk(2, "No Site Works", null),
  mk(3, "Sample Domain Works", "sample-co.example")
];
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x)));
};

async function page(query, { icons = false } = {}) {
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  pg.setDefaultTimeout(5000);
  const seen = { icon: [], outside: [] },
    errs = [];
  pg.on("request", r => {
    const u = new URL(r.url());
    if (u.pathname === "/api/v3/icon") seen.icon.push(u.searchParams.get("domain"));
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) seen.outside.push(r.url());
  });
  pg.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
  pg.on("console", m => {
    if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160));
  });
  await pg.route(
    u => new URL(u).pathname === "/api/v3/icon",
    r => {
      const d = new URL(r.request().url()).searchParams.get("domain");
      return d === "good-icon.com"
        ? r.fulfill({ status: 200, contentType: "image/png", body: PNG })
        : r.fulfill({
            status: 404,
            contentType: "application/json",
            body: '{"error":{"code":"not-found","message":"no icon for this domain"}}'
          });
    }
  );
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (icons)
    await pg.addInitScript(() => {
      window.APP_ICON_TEST = 1;
    });
  await pg.goto(APP_BASE + "?view=o01-searches&chrome=0&" + query, { waitUntil: "load" });
  await pg.waitForTimeout(900);
  return { pg, seen, errs };
}
async function runSearch(pg) {
  await pg.click("[data-c-run]");
  await pg.waitForTimeout(500);
  const ok = await pg.evaluate(
    f => window.moonshine.O01PDL.apply({ source: "people-data-labs", live: true, total: 4, cap: 5, people: f }),
    FAKE
  );
  await pg.waitForTimeout(800);
  if (await pg.locator("[data-out-group]:not(.on)").count()) {
    await pg.click("[data-out-group]");
    await pg.waitForTimeout(400);
  }
  return ok;
}
const tiles = pg =>
  pg.evaluate(() =>
    [...document.querySelectorAll(".o01tb.ppl [data-sr-person]")]
      .map(r => {
        const t = r.querySelector(".o01ct");
        if (!t) return null;
        const i = t.querySelector("img"),
          tb = t.getBoundingClientRect(),
          rb = r.getBoundingClientRect();
        return {
          co: (t.parentElement.innerText || "").trim(),
          letter: t.firstChild && t.firstChild.nodeType === 3 ? t.firstChild.textContent : "",
          w: tb.width,
          h: tb.height,
          radius: getComputedStyle(t).borderRadius,
          row: rb.height,
          img: i
            ? {
                loaded: i.complete && i.naturalWidth > 0,
                opacity: getComputedStyle(i).opacity,
                w: i.getBoundingClientRect().width,
                h: i.getBoundingClientRect().height,
                radius: getComputedStyle(i).borderRadius
              }
            : null
        };
      })
      .filter(Boolean)
  );

/* ---- K6: sample data and nostore=1: no icon request, even for a person whose company has a real-looking website ---- */
{
  const { pg, seen, errs } = await page("nostore=1&state=confirm");
  const applied = await runSearch(pg);
  const ts = await tiles(pg);
  say(applied === true && ts.length >= 4, "K6 nostore=1: the 4 invented people are listed", {
    applied,
    tiles: ts.length
  });
  say(seen.icon.length === 0 && ts.every(t => !t.img), "K6 nostore=1: 0 icon requests and no image in a company tile", {
    icon: seen.icon,
    imgs: ts.filter(t => t.img).length
  });
  say(seen.outside.length === 0, "K6 nostore=1: 0 requests leave localhost", seen.outside.slice(0, 3));
  say(errs.length === 0, "K6 nostore=1: no page error", errs.slice(0, 2));
  await pg.close();
}
{
  const { pg, seen, errs } = await page("nopdl=1");
  const gate = await pg.evaluate(() =>
    window.moonshine.O01ICON ? window.moonshine.O01ICON.src("good-icon.com") : "no O01ICON"
  );
  await pg.waitForTimeout(400);
  say(
    seen.icon.length === 0 && gate === "",
    "K6 nopdl=1: the sample searches page makes 0 icon requests and the tile code gives no address",
    { icon: seen.icon, gate }
  );
  say(seen.outside.length === 0 && errs.length === 0, "K6 nopdl=1: 0 requests leave localhost, no page error", {
    outside: seen.outside.slice(0, 3),
    errs: errs.slice(0, 2)
  });
  await pg.close();
}

/* ---- K5: icons on (test switch), the route answered by this test ---- */
{
  const { pg, seen, errs } = await page("nostore=1&state=confirm", { icons: true });

  await runSearch(pg);
  await pg.waitForTimeout(600);
  const ts = await tiles(pg),
    by = n => ts.find(t => t.co.includes(n));
  const good = by("Good Icon"),
    badT = by("Bad Icon"),
    none = by("No Site"),
    smp = by("Sample Domain");
  say(
    !!good && !!good.img && good.img.loaded && good.img.opacity === "1",
    "K5 a company with a website shows its icon",
    good
  );
  say(
    !!good && !!good.img && good.img.w === good.w && good.img.h === good.h && good.img.radius === good.radius,
    "K5 the icon has the size and corner radius of the letter tile",
    good && { tile: [good.w, good.h, good.radius], img: good.img }
  );
  say(!!badT && !badT.img && badT.letter === "B", "K5 a failed icon leaves the letter tile, no broken image", badT);
  say(!!none && !none.img && none.letter === "N", "K5 a company with no website shows the letter tile", none);
  say(!!smp && !smp.img, "K6 a domain ending in .example is never asked", smp);
  const sizes = [...new Set(ts.map(t => `${t.w}x${t.h} ${t.radius} row ${t.row}`))];
  say(sizes.length === 1, "K5 no layout shift: every company tile and row has one size, icon or letter", sizes);
  say(
    JSON.stringify(seen.icon.sort()) === JSON.stringify(["bad-icon.com", "good-icon.com"]),
    "K5 only the two real-looking domains were asked, each once",
    seen.icon
  );
  say(seen.outside.length === 0, "K5 0 requests leave localhost", seen.outside.slice(0, 3));
  say(errs.length === 0, "K5 no page error on the list of a search", errs.slice(0, 2));
  await pg.close();
}
/* a client with a domain: on the list of searches (the client tile of the need is in its header), the clients are given an invented domain,
   then the page is drawn again */
{
  const { pg, seen, errs } = await page("nostore=1&state=loaded", { icons: true });
  const before = seen.icon.length;
  await pg.evaluate(() => {
    const X = window.moonshine.O01X;
    X.needs.forEach(n => {
      n.domain = "good-icon.com";
    });
    window.moonshine.APP.go("o01-searches");
  });
  await pg.waitForTimeout(800);
  say(
    before === 0,
    "K6 the sample clients (.example domains) made 0 icon requests before the test gave them a domain",
    { before }
  );
  const cl = await pg.evaluate(() => {
    const t = document.querySelector("#view .tile.letter");
    if (!t) return null;
    const i = t.querySelector("img"),
      tb = t.getBoundingClientRect();
    return {
      w: tb.width,
      h: tb.height,
      radius: getComputedStyle(t).borderRadius,
      img: i
        ? {
            loaded: i.complete && i.naturalWidth > 0,
            opacity: getComputedStyle(i).opacity,
            w: i.getBoundingClientRect().width,
            h: i.getBoundingClientRect().height,
            radius: getComputedStyle(i).borderRadius
          }
        : null
    };
  });
  say(
    !!cl &&
      !!cl.img &&
      cl.img.loaded &&
      cl.img.opacity === "1" &&
      cl.img.w === cl.w &&
      cl.img.h === cl.h &&
      cl.img.radius === cl.radius,
    "K5 a client with a domain shows its icon in its tile, same size and radius",
    cl
  );
  say(errs.length === 0, "K5 no page error", errs.slice(0, 2));
  await pg.close();
}

await b.close();
clearTimeout(kill);
if (BREAK) bad++;
console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all steps OK");
process.exit(bad ? 1 : 0);
