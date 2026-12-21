// node journeys/v3/drive-need-way-close.mjs   A start window opened from a need closes back to that need.
// THis cannot be".
// The four start buttons of a need's Searches tab (Find similar, Job description, Boolean, Select manually) open their window over the need itself
// Closing it (Cancel, a click beside the window, Escape) lands on the same need, on its Searches tab. Opened on the New search screen itself, the
// window closes to New search, as before. Sample mode, invented people only; every address carries nopdl=1 and nostore=1; no call leaves localhost.
// SAMPLE_BASE=<sample front> (default http://localhost:5290/app/ui/index.html).
import "./lib/env.mjs";
import path from "node:path";
const BASE = process.env.SAMPLE_BASE || "http://localhost:5290/app/ui/index.html";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 170000);
let bad = 0,
  n = 0;
const errs = [],
  outside = [];
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(2) +
      " " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 300))
  );
};
const WAYS = [
  ["similar", "Find similar"],
  ["jd", "Job description"],
  ["boolean", "Boolean"],
  ["manual", "Select manually"]
];
const CLOSES = [
  ["Cancel", async pg => pg.click("#view .o01sheet footer [data-s-close]")],
  ["the cross", async pg => pg.click("#view .o01sheet header button[data-s-close]")],
  ["a click beside the window", async pg => pg.mouse.click(6, 300)],
  [
    "Escape",
    async pg => {
      await pg.evaluate(() => {
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      });
      await pg.keyboard.press("Escape");
    }
  ]
];
for (const [w, h] of [
  [1440, 900],
  [1280, 800]
]) {
  const pg = await b.newPage({ viewport: { width: w, height: h } });
  pg.setDefaultTimeout(5000);
  pg.on("pageerror", e => errs.push(String(e.message).slice(0, 200)));
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  const at = () =>
    pg.evaluate(() => ({
      cur: document.body.dataset.cur,
      st: window.moonshine.APP.state(),
      sheet: !!document.querySelector("#view .o01sheet"),
      tab: (document.querySelector(".o01nt-tabs [data-s-tab].on") || { dataset: {} }).dataset.sTab || "",
      need: (document.querySelector(".o01nt-h h1, .o01nt-top h1, #view h1") || {}).textContent || "",
      url: location.search
    }));
  await pg.goto(`${BASE}?view=o01-need&tab=searches&nopdl=1&nostore=1`);
  await pg.waitForSelector('[data-tp="searches"] [data-s-way="manual"]');
  const need0 = (await at()).need;
  for (const [way, label] of WAYS)
    for (const [cn, close] of CLOSES) {
      try {
        await pg.evaluate(() => {
          if (document.body.dataset.cur !== "o01-need") window.moonshine.APP.go("o01-need", null, "tab=searches");
        });
        await pg.waitForSelector(`[data-tp="searches"] [data-s-way="${way}"]`);
        await pg.click(`[data-tp="searches"] [data-s-way="${way}"]`);
        await pg.waitForSelector("#view .o01sheet");
        await pg.waitForTimeout(250);
        const open = await at();
        await close(pg);
        await pg.waitForTimeout(350);
        const a = await at();
        say(
          open.cur === "o01-need" &&
            open.sheet &&
            a.cur === "o01-need" &&
            a.tab === "searches" &&
            !a.sheet &&
            a.need === need0 &&
            /tab=searches/.test(a.url),
          `${w}: ${label} opened from the need's Searches tab, closed by ${cn}: back on the same need, Searches tab`,
          { open: { cur: open.cur, st: open.st, sheet: open.sheet }, after: a }
        );
      } catch (e) {
        say(false, `${w}: ${label} from the need, closed by ${cn}`, String(e).slice(0, 200));
      }
    }
  /* the text typed in the need's box is still there after a window was opened and closed */
  try {
    await pg.evaluate(() => {
      if (document.body.dataset.cur !== "o01-need") window.moonshine.APP.go("o01-need", null, "tab=searches");
    });
    await pg.waitForSelector('[data-tp="searches"] [data-s-sq]');
    await pg.fill('[data-tp="searches"] [data-s-sq]', "Planner in Ghent");
    await pg.click('[data-tp="searches"] [data-s-way="manual"]');
    await pg.waitForSelector("#view .o01sheet");
    await pg.waitForTimeout(250);
    await pg.click("#view .o01sheet footer [data-s-close]");
    await pg.waitForTimeout(350);
    const v = await pg.evaluate(() => (document.querySelector('[data-tp="searches"] [data-s-sq]') || {}).value || "");
    say(
      v === "Planner in Ghent",
      `${w}: the sentence typed on the need is kept after Select manually was opened and closed`,
      v
    );
    await pg.fill('[data-tp="searches"] [data-s-sq]', "");
  } catch (e) {
    say(false, `${w}: the typed sentence is kept`, String(e).slice(0, 200));
  }
  /* control: opened on the New search screen itself, a window closes to New search */
  for (const [way, label] of WAYS) {
    try {
      await pg.evaluate(() => window.moonshine.APP.go("o01-search"));
      await pg.waitForTimeout(300);
      await pg.evaluate(() => window.moonshine.APP.setState("loaded"));
      await pg.waitForSelector(`#view [data-s-way="${way}"]`);
      await pg.click(`#view [data-s-way="${way}"]`);
      await pg.waitForSelector("#view .o01sheet");
      await pg.waitForTimeout(250);
      await pg.click("#view .o01sheet footer [data-s-close]");
      await pg.waitForTimeout(350);
      const a = await at();
      say(
        a.cur === "o01-search" && a.st === "loaded" && !a.sheet,
        `${w}: ${label} opened on the New search screen, closed by Cancel: stays on New search`,
        a
      );
    } catch (e) {
      say(false, `${w}: ${label} on New search, closed by Cancel`, String(e).slice(0, 200));
    }
  }
  await pg.close();
}
say(errs.length === 0, "no page error", errs.slice(0, 3));
say(outside.length === 0, "no request left localhost", outside.slice(0, 3));
clearTimeout(kill);
await b.close();
console.log(`RESULT ${bad ? bad + " of " + n + " checks BAD" : "all " + n + " checks OK"}, ${errs.length} page errors`);
process.exit(bad ? 1 : 0);
