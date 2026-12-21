// Criteria screen: the criterion editor ("Write the formula") and the rules box ("Propose rules"). The write-formula route is answered
// inside the page with invented rules and check objects; every other AI route answers 503; a request leaving localhost is aborted.
// The page runs on the store of the app (nopdl=1), whose sample need holds the criteria c1 to c5: the writer is not asked with nostore=1.
// OLD=<folder> serves screen-criteria.js and lane-criteria.css from that folder (red first). SHOTS=<folder> writes the captures.
// OLDREF=<folder> holds the two files of an older copy for the last comparison; without it that comparison is not made (the "none" cases of parts 1 and 2 check that no line shows).
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("playwright");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 240000);
const OLD = process.env.OLD || "",
  SHOTS = process.env.SHOTS || "";
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 500)));
};

const RULE = {
  type: "must",
  parts: [
    {
      kind: "calc",
      measure: "flag",
      secs: ["exp"],
      groups: [{ words: ["forklift driver", "heftruck*"] }],
      min: 1,
      match: "r2"
    }
  ]
};
const TEXT = "Works as a forklift driver in a warehouse, the forklift licence is required.";
const CK = {
  ok: { ran: true, cases: 7, missed: [], leaked: [], rewritten: false },
  faults: {
    ran: true,
    cases: 7,
    missed: ["Heftruck driver, Dutch wording"],
    leaked: ["Forklift sales representative"],
    rewritten: false
  },
  rewritten: { ran: true, cases: 7, missed: [], leaked: [], rewritten: true },
  notrun: {
    ran: false,
    cases: 0,
    missed: [],
    leaked: [],
    rewritten: false,
    reason: "the AI task formula-cases gave no answer within 20 seconds"
  },
  none: null
};
const WANT = {
  ok: "Checked on 7 invented profiles: all read as expected.",
  faults:
    "Checked on 7 invented profiles. Still missed: Heftruck driver, Dutch wording. Wrongly accepted: Forklift sales representative.",
  rewritten: "Checked on 7 invented profiles: all read as expected. Moonshine rewrote the rule once after the check.",
  notrun: null,
  none: null
};
const answer = (mode, old) => {
  const p = {
    name: "Forklift driver",
    source: "Works as a forklift driver in a warehouse",
    formula: RULE,
    ran: true,
    ...(CK[mode] ? { check: CK[mode] } : {})
  };
  return {
    available: true,
    proposals: [p],
    left_out: [],
    failed: [],
    reason: null,
    ...(old ? { name: p.name, formula: p.formula } : {})
  };
};

async function page(vp = { width: 1440, height: 900 }) {
  const pg = await b.newPage({ viewport: vp }),
    errs = [];
  pg.setDefaultTimeout(6000);
  pg.__mode = "ok";
  pg.__delay = 150;
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 160)));
  pg.on("console", m => {
    if (m.type() === "error") errs.push(m.text().slice(0, 160));
  });
  if (OLD)
    for (const f of ["screen-criteria.js", "lane-criteria.css"])
      await pg.route(`**/app/ui/${f}*`, r =>
        r.fulfill({
          status: 200,
          contentType: f.endsWith(".js") ? "text/javascript" : "text/css",
          path: path.join(OLD, f)
        })
      );
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route("**/api/v3/ai/**", async r => {
    const u = r.request().url();
    if (!/\/ai\/write-formula/.test(u))
      return r.fulfill({ status: 200, contentType: "application/json", body: '{"available":false}' });
    let q = {};
    try {
      q = JSON.parse(r.request().postData() || "{}");
    } catch (e) {
      q = {};
    }
    await new Promise(z => setTimeout(z, pg.__delay));
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(answer(pg.__mode, q.sentence != null))
    }).catch(() => {});
  });
  await pg.goto(`${BASE}?view=o01-criteria&chrome=0&nopdl=1`, { waitUntil: "load" });
  await pg.waitForTimeout(1000);
  return { pg, errs };
}
const lineOf = (pg, within) =>
  pg.evaluate(w => {
    const l = document.querySelector(`${w} [data-cr-check]`);
    return l
      ? {
          t: l.textContent.trim(),
          kind: l.dataset.crCheck,
          warn: l.classList.contains("warn"),
          left: getComputedStyle(l).borderLeftWidth,
          color: getComputedStyle(l).color
        }
      : null;
  }, within);
const shot = async (pg, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await pg.screenshot({ path: path.join(SHOTS, name + ".png") });
};
const openEd = async pg => {
  if (!(await pg.locator('[data-detail="c3"]').count())) {
    await pg.click('[data-cr-row="c3"]');
    await pg.waitForTimeout(200);
  }
  await pg.click('[data-cr-edit="c3"]');
  await pg.waitForTimeout(300);
};
const genEd = async pg => {
  await pg.fill('[data-fid="desc"]', TEXT);
  await pg.locator('[data-fid="desc"]').dispatchEvent("input");
  await pg.click("[data-gen]");
  await pg.waitForTimeout(150);
};
const ruleBox = async pg => {
  await pg.click("[data-cr-rb]");
  await pg.waitForTimeout(300);
  await pg.fill("[data-rb-text]", TEXT);
  await pg.locator("[data-rb-text]").dispatchEvent("input");
  await pg.click("[data-rb-propose]");
  await pg.waitForTimeout(900);
};

/* 1. the editor: each case shows its exact line (or none) */
for (const mode of ["ok", "faults", "rewritten", "notrun", "none"]) {
  const { pg, errs } = await page();
  try {
    pg.__mode = mode;
    await openEd(pg);
    await genEd(pg);
    await pg.waitForTimeout(800);
    const l = await lineOf(pg, ".o01cr-veil"),
      want = WANT[mode];
    const ok = want === null ? l === null : !!l && l.t === want && l.warn === (mode === "faults") && l.left === "0px";
    say(
      ok && !errs.length,
      `editor, ${mode}: ${want === null ? "no line" : `"${want}"`}${mode === "faults" ? " in the warning tone" : ""}`,
      { l, errs }
    );
    if (mode === "faults" || mode === "ok") await shot(pg, `editor-${mode}-1440`);
  } catch (e) {
    say(false, `editor, ${mode}`, String(e).slice(0, 200));
  }
  await pg.close();
}

/* 2. the rules box: each case shows its exact line under the proposed rule (or none) */
for (const mode of ["ok", "faults", "rewritten", "notrun", "none"]) {
  const { pg, errs } = await page();
  try {
    pg.__mode = mode;
    await ruleBox(pg);
    const l = await lineOf(pg, "[data-rb-rule]"),
      want = WANT[mode];
    const ok = want === null ? l === null : !!l && l.t === want && l.warn === (mode === "faults") && l.left === "0px";
    say(ok && !errs.length, `rules box, ${mode}: ${want === null ? "no line" : `"${want}"`}`, { l, errs });
    if (mode === "faults") {
      await shot(pg, "rules-faults-1440");
      await pg.setViewportSize({ width: 1280, height: 720 });
      await pg.waitForTimeout(400);
      await shot(pg, "rules-faults-1280");
    }
  } catch (e) {
    say(false, `rules box, ${mode}`, String(e).slice(0, 200));
  }
  await pg.close();
}

/* 3. the waiting line: today's wording until an answer of this visit carried a check, then "writing and checking" */
{
  const { pg, errs } = await page();
  try {
    pg.__mode = "ok";
    pg.__delay = 1500;
    await openEd(pg);
    await genEd(pg);
    const w1 = await pg.evaluate(() => (document.querySelector("[data-cr-genmark]") || {}).textContent || "");
    await pg.waitForTimeout(1800);
    await genEd(pg);
    const w2 = await pg.evaluate(() => (document.querySelector("[data-cr-genmark]") || {}).textContent || "");
    await pg.waitForTimeout(1800);
    await pg.setViewportSize({ width: 1280, height: 720 });
    await pg.waitForTimeout(400);
    await shot(pg, "editor-ok-1280");
    say(
      w1 === "Moonshine is writing the formula" &&
        w2 === "Moonshine is writing and checking the formula" &&
        !errs.length,
      'waiting line: today\'s wording first, then "Moonshine is writing and checking the formula" once a check was seen',
      { w1, w2, errs }
    );
  } catch (e) {
    say(false, "waiting line", String(e).slice(0, 200));
  }
  await pg.close();
}

/* 4. no check object (setting off): the editor and the rules box read exactly as with the files of OLDREF, waiting line included */
{
  let REF = process.env.OLDREF || "",
    refWhy = "OLDREF not set";
  const read = async ref => {
    const { pg, errs } = await (async () => {
      const P = await page();
      return P;
    })();
    if (ref) {
      await pg.unroute("**/app/ui/screen-criteria.js*");
      await pg.unroute("**/app/ui/lane-criteria.css*");
      for (const f of ["screen-criteria.js", "lane-criteria.css"])
        await pg.route(`**/app/ui/${f}*`, r =>
          r.fulfill({
            status: 200,
            contentType: f.endsWith(".js") ? "text/javascript" : "text/css",
            path: path.join(ref, f)
          })
        );
      await pg.reload({ waitUntil: "load" });
      await pg.waitForTimeout(1000);
    }
    pg.__mode = "none";
    pg.__delay = 900;
    await openEd(pg);
    await genEd(pg);
    const wait = await pg.evaluate(() => (document.querySelector("[data-cr-genmark]") || {}).textContent || "");
    await pg.waitForTimeout(1200);
    const ed = await pg.evaluate(() => (document.querySelector(".o01cr-veil .g5-L") || {}).innerText || "");
    await pg.keyboard.press("Escape");
    await pg.goto(`${BASE}?view=o01-criteria&chrome=0&nopdl=1`, { waitUntil: "load" });
    await pg.waitForTimeout(900);
    pg.__delay = 150;
    await ruleBox(pg);
    const rb = await pg.evaluate(() => (document.querySelector("[data-rb-win]") || {}).innerText || "");
    await pg.close();
    return { wait, ed, rb, errs };
  };
  if (!REF) console.log("FACT no check object: not compared, " + refWhy);
  else {
    const now = await read(""),
      then = await read(REF);
    say(
      now.wait === then.wait && now.ed === then.ed && now.rb === then.rb && !now.errs.length,
      "no check object (setting off): the editor, its waiting line and the rules box read exactly as with the files of OLDREF",
      {
        now: [now.wait, now.ed.slice(0, 120), now.rb.slice(0, 120)],
        then: [then.wait, then.ed.slice(0, 120), then.rb.slice(0, 120)],
        errs: now.errs
      }
    );
  }
}

console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
