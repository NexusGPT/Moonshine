// One calibration: the need's Criteria page, the need document's Calibrate and the New need step open the same calibration screen
// (calib-dock.js), and no page shows the old calibration's words ("10 choices", "Choice 1 of").
// Sample mode (nostore=1&nopdl=1), 1440x900, invented sample data. A request to a host that is not localhost is aborted and counted.
// Last lines: "RESULT all <n> checks OK" or "RESULT <k> of <n> checks BAD", then "exit=<code>".
import "./lib/env.mjs";
const BASE = process.env.APP_BASE;
const pw = await import("playwright");
const { chromium } = pw.default || pw;
let bad = 0,
  n = 0;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  console.log("exit=3");
  process.exit(3);
}, 200000);
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(2) +
      " " +
      l +
      (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))
  );
};
const OLD = /10 choices|ten choices|Choice 1 of/i;
const b = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || undefined
}); /* CHROMIUM_PATH: a browser already on this machine */
const errs = [],
  out = [];
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.setDefaultTimeout(5000);
p.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
await p.route(
  u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
  r => {
    out.push(r.request().url().slice(0, 80));
    return r.abort();
  }
);
const view = () => p.evaluate(() => (document.querySelector("#view") || {}).innerText || "");
const look = async name => {
  const t = await view(),
    m = t.match(OLD);
  say(
    !m,
    `${name}: none of the old calibration's words on the page`,
    m ? t.slice(Math.max(0, m.index - 80), m.index + 40) : undefined
  );
};
const dock = () =>
  p.evaluate(() => ({
    view: (document.querySelector("#view .scr") || {}).className || "",
    calibration: !!document.querySelector("#view [data-cd]"),
    host: !!document.querySelector("#view [data-cr-dock]"),
    profiles: document.querySelectorAll("#view [data-cd-col] .pk-profile").length,
    empty: !!document.querySelector("#view [data-cd-empty]")
  }));
const click = async (sel, ms) => {
  const r = await p.click(sel, { timeout: 3000 }).then(
    () => true,
    e => {
      console.log("NOTE click " + sel + " " + String(e).split("\n")[0].slice(0, 100));
      return false;
    }
  );
  await p.waitForTimeout(ms);
  return r;
};

/* the need's Criteria page: the card's button reads "Calibrate"; it opens the calibration screen with one profile */
await p.goto(`${BASE}?view=o01-criteria&chrome=0&nostore=1&nopdl=1`, { waitUntil: "load" });
await p.waitForTimeout(1500);
await look("the need's Criteria page");
const btn = await p.evaluate(() => {
  const e = document.querySelector("#view [data-s-round]");
  return e ? e.innerText.trim() : null;
});
say(btn === "Calibrate", 'the Criteria page\'s button reads "Calibrate"', btn);
await click("#view [data-s-round]", 1200);
let d = await dock();
say(
  d.host && d.calibration && d.profiles === 1,
  "Calibrate on the Criteria page opens the calibration screen, one profile on screen",
  d
);
await look("the need's Criteria page after Calibrate");
const back = await click("#view [data-cr-calx]", 900);
d = await dock();
say(
  back && !d.calibration && !!(await p.$("#view [data-s-round]")),
  "Back to the criteria closes the calibration screen",
  d
);

/* the need document's Calibrate opens the same screen on the Criteria page */
await p.goto(`${BASE}?view=o01-need&chrome=0&nostore=1&nopdl=1`, { waitUntil: "load" });
await p.waitForTimeout(1500);
await look("the need page");
const has = await p.$("#view [data-ned-cal]");
if (has) {
  await click("#view [data-ned-cal]", 1500);
  d = await dock();
}
say(
  !!has && /v-o01-criteria/.test(d.view) && d.calibration && d.profiles === 1,
  "the need document's Calibrate opens the Criteria page with the calibration screen, one profile on screen",
  { has: !!has, d }
);

/* New need: the weights line of a client team that was calibrated says when, never "with 10 choices" */
await p.goto(`${BASE}?view=o01-newneed&chrome=0&nostore=1&nopdl=1`, { waitUntil: "load" });
await p.waitForTimeout(1500);
const cal = await p.evaluate(() => {
  const X = window.moonshine.O01X;
  return ((X && X.needs) || [])
    .filter(Boolean)
    .map(nd => {
      const c = window.moonshine.O01NNCAL ? window.moonshine.O01NNCAL(nd.client, nd.clientTeam) : null;
      return c ? { k: c.k, s: c.s } : null;
    })
    .filter(Boolean);
});
say(
  cal.length > 0 && cal.every(c => !OLD.test(c.s || "")),
  `New need: the weights lines of the client teams carry none of the old words (${cal.length} read)`,
  cal.filter(c => OLD.test(c.s || "")).slice(0, 3)
);
await look("New need, first step");

say(errs.length === 0 && out.length === 0, "no page error, no outside call", {
  errs: errs.slice(0, 3),
  out: out.slice(0, 3)
});
clearTimeout(kill);
await b.close();
console.log(bad ? `RESULT ${bad} of ${n} checks BAD` : `RESULT all ${n} checks OK`);
console.log(`exit=${bad ? 1 : 0}`);
process.exit(bad ? 1 : 0);
