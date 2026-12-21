// and on New search, through the path of the Criteria screen (POST ai/write-formula). The AI route is faked in the page; CRM answers
// "sample". The page runs on the store of the app (nopdl=1), whose sample need is opened: the writer is not asked with nostore=1, as on the Criteria screen.
// node drive-need-criteria.mjs   One line per step: OK or BAD; exit 1 on any BAD or page error.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 120000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => {
  if (m.type() === "error" && !/409/.test(m.text())) errs.push(m.text().slice(0, 200));
});
const asked = [];
const PROPOSALS = {
  available: true,
  proposals: [
    {
      name: "Holds a site safety pass",
      source: "a site safety pass",
      formula: { type: "must", parts: [{ kind: "calc", measure: "flag", groups: [{ words: ["master"] }] }] }
    },
    {
      name: "Tunnel projects",
      source: "tunnel works",
      formula: { type: "nice", parts: [{ kind: "calc", measure: "found", groups: [{ words: ["infrastructure"] }] }] }
    }
  ],
  left_out: [],
  failed: []
};
await pg.route("**/api/v3/ai/**", r => {
  asked.push(
    r
      .request()
      .url()
      .replace(/.*\/ai\//, "")
  );
  r.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(/write-formula/.test(r.request().url()) ? PROPOSALS : { available: false })
  });
});
await pg.route("**/api/v3/crm**", r =>
  r.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ mode: "sample", available: false })
  })
);
await pg.route("**/api/v3/autocomplete", r =>
  r.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ available: true, fields: [], identified: [] })
  })
);
let bad = 0;
async function step(name, act, check) {
  try {
    await act();
    await pg.waitForTimeout(400);
    const r = await check();
    const ok = r === true;
    if (!ok) bad++;
    console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r)));
  } catch (e) {
    bad++;
    console.log("BAD " + name + " -> " + String(e).slice(0, 160));
  }
}
const cnt = s => pg.locator(s).count();
await pg.goto(`${APP_BASE}?view=o01-need&tab=people&nopdl=1`, { waitUntil: "load" });
await pg.waitForTimeout(1000);
await step(
  "a need with confirmed criteria: no line, the strip gives their count",
  async () => {},
  async () => {
    const n = await pg.evaluate(() => window.moonshine.O01X.model.crit.length),
      chips = await pg.locator(".o01ddh .chip").allInnerTexts();
    return ((await cnt("[data-s-nocrit]")) === 0 && chips.some(c => c.trim() === `${n} assessment criteria`)) || chips;
  }
);
await step(
  "no confirmed criteria: the line above the people, and the strip says it",
  () =>
    pg.evaluate(() => {
      window.moonshine.O01X.open.critOK = null;
      window.moonshine.APP.redraw();
    }),
  async () => {
    const t = await pg
        .locator("[data-s-nocrit]")
        .innerText()
        .catch(() => ""),
      chips = await pg.locator(".o01ddh .chip").allInnerTexts();
    return (
      (/No assessment criteria/.test(t) &&
        /People are listed but not scored\./.test(t) &&
        /Propose criteria/.test(t) &&
        chips.some(c => c.trim() === "No assessment criteria") &&
        (await cnt("[data-s-ncpop]")) === 0) || { t, chips }
    );
  }
);
await step(
  "Propose criteria asks the path of the Criteria screen and shows the proposals for review, nobody scored",
  async () => {
    await pg.fill("[data-s-ncq]", "A site safety pass, and tunnel works are a plus");
    await pg.click("[data-s-ncgo]");
  },
  async () => {
    const rows = await pg.locator("[data-s-ncpop] .o01sl-cr-pr").count(),
      sc = await pg.evaluate(() => window.moonshine.APP.P.filter(p => window.moonshine.O01X.scoreOf(p) != null).length);
    return (asked.join() === "write-formula" && rows === 2 && sc === 0) || { asked, rows, sc };
  }
);
await step(
  "Confirm: the criteria are confirmed, the line goes, the people get their score without a reload",
  () => pg.click("[data-s-cwok]"),
  async () => {
    const r = {
      ok: await pg.evaluate(() => !!window.moonshine.O01X.critOK()),
      line: await cnt("[data-s-nocrit]"),
      empty: await cnt("[data-noscore]"),
      url: await pg.evaluate(() => location.search)
    };
    return (r.ok && r.line === 0 && r.empty === 0 && /view=o01-need/.test(r.url)) || r;
  }
);
await step(
  "New search reads the same criteria: a pill for each new one",
  () => pg.evaluate(() => window.moonshine.APP.go("o01-search")),
  async () => {
    const p = (await pg.locator("[data-s-crit] .o01sl-cr-p").allTextContents()).map(x => x.trim());
    return (p.includes("Holds a site safety pass") && p.some(x => /^Tunnel projects\d+%$/.test(x))) || p;
  }
);
await step(
  "the Criteria screen reads them too",
  () => pg.evaluate(() => window.moonshine.APP.go("o01-criteria")),
  async () => {
    const t = await pg.evaluate(() => document.querySelector("#view").innerText);
    return (/Holds a site safety pass/.test(t) && /Tunnel projects/.test(t)) || "not listed";
  }
);
{
  const np = async (q, w = 1440, h = 900) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.setDefaultTimeout(5000);
    p.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
    await p.route("**/api/**", r => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
    await p.goto(`${APP_BASE}?${q}&nostore=1&nopdl=1`, { waitUntil: "load" });
    await p.waitForTimeout(1000);
    return p;
  };
  const say10 = (ok, l, x) => {
    if (!ok) bad++;
    console.log((ok ? "OK  " : "BAD ") + l + (ok ? "" : " -> " + JSON.stringify(x).slice(0, 400)));
  };
  /* N8 */
  {
    const p = await np("view=o01-need");
    await p.click('#top [data-go="o01-criteria"], .acts [data-go="o01-criteria"]');
    await p.waitForTimeout(900);
    const r = await p.evaluate(() => ({
      v: (document.querySelector("#view .scr") || {}).className,
      t: (document.querySelector("#view") || {}).innerText.slice(0, 4000),
      picks: document.querySelectorAll("[data-s-pick]").length
    }));
    /* the calibration of today: rounds of two candidates, A and B, names hidden (calib-dock.js) */
    say10(
      /o01-criteria/.test(r.v) &&
        /Calibrate the weights/.test(r.t) &&
        /Round 1\b/.test(r.t) &&
        /Candidate A/.test(r.t) &&
        /Candidate B/.test(r.t),
      "R10-N8 Calibrate at the top of a need with people opens the Criteria page with the choices started (round 1, candidates A and B on screen, no second click)",
      { v: r.v, r1: /Round 1\b/.test(r.t), ab: [/Candidate A/.test(r.t), /Candidate B/.test(r.t)] }
    );
    /* N5 (the result of ten choices with no reason, "No reason given yet") belonged to the calibration of ten choices, which Moonshine replaced by
       the dock of rounds and candidates (calib-dock.js); its reasons of a pick are checked by J13 step 2. */
    await p.close();
  }
  /* N9 L1 and L2 */
  {
    const p = await np("view=o01-need");
    await p.evaluate(() => {
      const n = window.moonshine.O01X.open;
      n.clientTeam = "";
      n.client = "Invented Rail Operator";
      window.moonshine.APP.go("o01-criteria");
    });
    await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const sm = (document.querySelector(".o01yh small") || {}).innerText || "",
        card = document.querySelector(".o01yfrom"),
        bars = document.querySelectorAll(".o01wl > div").length;
      return { sm, head: card ? card.innerText : "", bars };
    });
    say10(
      !/[·•]\s*$/.test(r.sm.trim()) && r.sm.trim().length > 0,
      "R10-N9 the Criteria screen's subtitle of a need with no team ends on no dangling dot",
      r
    );
    say10(
      !(/No weights yet/.test(r.head) && r.bars > 0),
      "R10-N9 the weights card never says No weights yet above weights it shows",
      r
    );
    await p.close();
  }
  /* N9 L5 */
  {
    const p = await np("view=o01-need&tab=notes");
    try {
      await p.click("text=Open the recording >> visible=true");
      await p.waitForTimeout(700);
      await p.click('.ned-v [aria-label="Expand"] >> visible=true');
      await p.waitForTimeout(700);
    } catch (e) {
      errs.push("N9 viewer: " + String(e).slice(0, 120));
    }
    const r = await p.evaluate(() => {
      const v = document.querySelector(".ned-v.ned-vfull");
      if (!v) return { none: true };
      const b = v.getBoundingClientRect(),
        kids = [...v.querySelectorAll("*")].filter(
          e => e.offsetParent && e.children.length === 0 && e.getBoundingClientRect().height > 0
        ),
        low = Math.max(...kids.map(e => e.getBoundingClientRect().bottom));
      return { h: Math.round(b.height), w: Math.round(b.width), blank: Math.round(b.bottom - low), wh: innerHeight };
    });
    say10(
      !r.none && r.blank <= 120 && r.w <= 900,
      "R10-N9 the full-window viewer of a recording sits at a sensible width and height around its content (no blank two thirds)",
      r
    );
    await p.close();
  }
}
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad || errs.length ? 1 : 0);
