// APP_BASE sets the app address.
// node drive-criteria.mjs   Clicks through the Criteria screen of the Moonshine version like a user and prints one line per step: OK or BAD plus what is on screen.
// Rewritten 4 Dec for design 16 (the list shows name, description and weight; a click opens the popup, the popup is the formula). Same coverage: weights, add a criterion, a points line, a must-have pass line, confirm.
// BREAK=1 runs it with one check broken on purpose, to prove a check can fail.
import "./lib/env.mjs";
import path from "node:path";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html"; // v3 port: the app address
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 115000);
const b = await chromium.launch({ headless: true });
const pg = await b.newPage({ viewport: { width: 1440, height: 800 } });
{
  const __goto = pg.goto.bind(pg);
  pg.goto = async (u, o) => {
    const x = new globalThis.URL(u);
    x.searchParams.set("nostore", "1");
    const r = await __goto(x.toString(), o);
    if (!globalThis.__shown) {
      globalThis.__shown = 1;
      console.log(
        "ADDRESS " +
          x.toString() +
          " store-off=" +
          (await pg.evaluate(() => !!(window.moonshine.AppStore && window.moonshine.AppStore.off)))
      );
    }
    return r;
  };
} // v3 port: every address opened carries nostore=1
pg.setDefaultTimeout(5000);
const errs = [];
pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
pg.on("console", m => {
  if (m.type() === "error") errs.push(m.text().slice(0, 200));
});
let bad = 0;
const BREAK = process.env.BREAK === "1";
const caretEnd = sel =>
  pg.evaluate(q => {
    const f = document.querySelector(q);
    f.focus();
    const r = document.createRange(),
      x = getSelection();
    r.selectNodeContents(f);
    r.collapse(false);
    x.removeAllRanges();
    x.addRange(r);
  }, sel);
const scr = () => pg.evaluate(() => (document.querySelector("#view .scr") || {}).className || "none");
const cnt = sel => pg.locator(sel).count();
const nums = async sel => (await pg.locator(sel).allInnerTexts()).map(x => x.trim()).join(",");
async function step(name, act, check) {
  try {
    await act();
    await pg.waitForTimeout(300);
    const r = await check();
    const ok = r === true;
    if (!ok) bad++;
    console.log((ok ? "OK  " : "BAD ") + name + (ok ? "" : " -> " + JSON.stringify(r)));
  } catch (e) {
    bad++;
    console.log("BAD " + name + " -> " + String(e).slice(0, 160));
  }
}
await pg.goto(APP_BASE + "?view=o01-criteria&chrome=0", { waitUntil: "load" });
await pg.waitForTimeout(900);

const openEd = async id => {
  if (!(await pg.locator(`[data-detail="${id}"]`).count())) {
    await pg.click(`[data-cr-row="${id}"]`);
    await pg.waitForTimeout(200);
  }
  await pg.click(`[data-cr-edit="${id}"]`);
  await pg.waitForTimeout(250);
};
const POP = "[data-cr-win]",
  WTS = async () => (await pg.locator(".o01yc .o01wl b").allInnerTexts()).map(x => parseInt(x, 10));
const leftEdges = () =>
  pg.evaluate(() =>
    [...document.querySelectorAll("#view .o01cr-g16, #view .o01cr-g16 *")]
      .filter(el => {
        const cs = getComputedStyle(el),
          lw = parseFloat(cs.borderLeftWidth) || 0,
          others = Math.max(
            parseFloat(cs.borderTopWidth) || 0,
            parseFloat(cs.borderRightWidth) || 0,
            parseFloat(cs.borderBottomWidth) || 0
          );
        const thick = cs.borderLeftStyle !== "none" && lw >= 2 && lw > others;
        const inset =
          /inset/.test(cs.boxShadow) &&
          cs.boxShadow.split(/,(?![^(]*\))/).some(
            s =>
              /inset/.test(s) &&
              (parseFloat(
                s
                  .replace(/rgba?\([^)]*\)/g, "")
                  .trim()
                  .replace("inset", "")
                  .trim()
                  .split(/\s+/)[0]
              ) || 0) > 0
          );
        return thick || inset;
      })
      .map(el => el.tagName.toLowerCase() + "." + [...el.classList].join("."))
  );
await step(
  "Criteria lists 2 must-haves and 3 nice-to-haves: name, description and weight only",
  async () => {},
  async () => {
    const r = {
      scr: await scr(),
      must: await cnt('.o01cr-g16 tr.r[data-type="must"]'),
      nice: await cnt('.o01cr-g16 tr.r[data-type="nice"]'),
      gates: await cnt(".o01cr-g16 tr.r .gatew"),
      sliders: await cnt("#view [data-s-w]"),
      bars: await cnt("#view .o01yb"),
      editors: await cnt("#view .o01cr-g16 tr.r input, #view [data-s-edit]"),
      formula: await cnt("#view .o01cr-g16 .fml")
    };
    return (
      (r.scr.includes("v-o01-criteria") &&
        r.must === 2 &&
        r.nice === 3 &&
        r.gates === 2 &&
        r.sliders === 0 &&
        r.bars === 0 &&
        r.editors === 0 &&
        r.formula === 0) ||
      r
    );
  }
);
await step(
  "a click on Infrastructure unfolds a read-only detail: formula, points lines, score line, example and Edit; no input, no popup; a second click folds it",
  () => pg.click('[data-cr-row="c3"]'),
  async () => {
    const r = await pg.evaluate(() => {
      const t = document.querySelector('[data-detail="c3"]');
      return {
        detail: !!t,
        inputs: t ? t.querySelectorAll("input,textarea,select").length : -1,
        pop: !!document.querySelector("[data-cr-win]"),
        pts: t ? /points of A/.test(t.innerText) : false,
        score: t ? /score =/.test(t.innerText) : false,
        ex: t ? !!t.querySelector("[data-cr-ex]") : false,
        edit: t ? !!t.querySelector("[data-cr-edit]") : false
      };
    });
    await pg.click('[data-cr-row="c3"]');
    await pg.waitForTimeout(200);
    r.folded = (await cnt('[data-detail="c3"]')) === 0;
    return (r.detail && r.inputs === 0 && !r.pop && r.pts && r.score && r.ex && r.edit && r.folded) || r;
  }
);
await step(
  "Edit in the detail opens the popup: name, words, must or nice with weight, formula with an example, parts by hand, score, Save",
  () => openEd("c3"),
  async () => {
    const r = {
      name: await pg.locator(`${POP} [data-fid="name"]`).inputValue(),
      words: await cnt(`${POP} [data-fid="desc"]`),
      gen: await cnt(`${POP} [data-gen]`),
      ty: await cnt(`${POP} .g5-seg .tnice.on`),
      w: (await pg.locator(`${POP} [data-cr-w]`).innerText()).trim(),
      fml: await cnt(`${POP} .fml .f-r`),
      ex: await cnt(`${POP} [data-cr-ex]`),
      parts: await cnt(`${POP} [data-tab]`),
      pts: await cnt(`${POP} .g5-pts [data-cr-ro]`),
      save: await cnt(`${POP} [data-cr-save]`),
      people: await cnt(`${POP} table`)
    };
    return (
      (r.name === "Infrastructure projects" &&
        r.words === 1 &&
        r.gen === 1 &&
        r.ty === 1 &&
        r.w === "40" &&
        r.fml >= 2 &&
        r.ex === 1 &&
        r.parts === 2 &&
        r.pts === 1 &&
        r.save === 1 &&
        r.people === 0) ||
      r
    );
  }
);
await step(
  "the definition notes stay reachable, folded at the bottom of the popup",
  async () => {},
  async () => {
    const r = {
      notes: await cnt(`${POP} [data-cr-notes]`),
      open: await pg.locator(`${POP} [data-cr-notes]`).evaluate(d => d.open)
    };
    return (r.notes === 1 && r.open === false) || r;
  }
);
await step(
  "the points of the computed part show read-only: no number field, the line says them, the formula shows them",
  async () => {},
  async () => {
    const r = await pg.evaluate(() => {
      const w = document.querySelector("[data-cr-win]"),
        pts = w.querySelector(".g5-pts");
      return {
        fields: pts ? pts.querySelectorAll("input, select").length : -1,
        ro: ((pts && pts.querySelector("[data-cr-ro]")) || {}).textContent || "",
        fml: w.querySelector(".fml").innerText.replace(/\s+/g, " ")
      };
    });
    return (r.fields === 0 && /Moonshine counts it so: \d+ from/.test(r.ro) && /→/.test(r.fml)) || r;
  }
);
await step(
  "the Score tab shows its numbers read-only: the IF rules and the shares as text, no field",
  () => pg.click(`${POP} [data-tab="score"]`),
  async () => {
    const r = await pg.evaluate(() => {
      const p = document.querySelector('[data-cr-win] [data-pane="score"]');
      return {
        pane: !!p,
        fields: p ? p.querySelectorAll("input, select").length : -1,
        text: p ? p.innerText.replace(/\s+/g, " ").slice(0, 200) : ""
      };
    });
    await pg.click(`${POP} [data-tab="0"]`);
    return (r.pane && r.fields === 0) || r;
  }
);
await step(
  "a word is removed from the computed part and the formula follows",
  () => pg.click(`${POP} [data-a="kwx"][data-i="0"][data-j="0"][data-v="0"]`),
  async () => {
    const f = (await pg.locator(`${POP} .fml`).innerText()).replace(/\s+/g, " ");
    return !/\binfrastructure\b/.test(f) || f.slice(0, 160);
  }
);
await step(
  "weight plus 5 and Save: the list and the weights of the client team follow, the total stays 100",
  async () => {
    await pg.click(`${POP} [data-a="w"][data-v="5"]`);
    await pg.click(`${POP} [data-cr-save]`);
  },
  async () => {
    const w = await WTS(),
      r = {
        pop: await cnt(POP),
        w,
        rule: await pg.evaluate(() => {
          const R = window.moonshine.O01X.model.rules.c3.parts[0];
          return { s: R.steps.find(x => x.at === 2).s, has: R.groups[0].words.includes("infrastructure") };
        }),
        list: (await pg.locator('[data-cr-row="c3"] td.nr b').innerText()).trim()
      };
    return (
      (r.pop === 0 &&
        w[0] === (BREAK ? 40 : 45) &&
        w.reduce((a, x) => a + x, 0) === 100 &&
        r.rule.s === 5 &&
        !r.rule.has &&
        r.list === "45") ||
      r
    );
  }
);
await step(
  "a must-have pass line shows read-only: Passes at N years or more, no field; Save keeps it",
  async () => {
    await openEd("c2");
  },
  async () => {
    const r = await pg.evaluate(() => {
      const w = document.querySelector("[data-cr-win]"),
        pts = w.querySelector(".g5-pts");
      return {
        fields: pts ? pts.querySelectorAll("input, select").length : -1,
        ro: ((pts && pts.querySelector("[data-cr-ro]")) || {}).textContent || ""
      };
    });
    const min0 = await pg.evaluate(() =>
      window.moonshine.O01X.model.rules.c2 ? window.moonshine.O01X.model.rules.c2.parts[0].min : null
    );
    await pg.click(`${POP} [data-cr-save]`);
    await pg.waitForTimeout(250);
    const min = await pg.evaluate(() => window.moonshine.O01X.model.rules.c2.parts[0].min);
    return (
      (r.fields === 0 &&
        /Passes at \d+ years or more/.test(r.ro) &&
        (min0 == null || min === min0) &&
        (await cnt(POP)) === 0) || { ...r, min0, min }
    );
  }
);
await step(
  "Escape closes the popup",
  async () => {
    await openEd("c4");
    await pg.keyboard.press("Escape");
  },
  async () => (await cnt(POP)) === 0 || (await cnt(POP))
);
await step(
  "no box has a coloured left edge, on the list and in the popup",
  async () => {
    globalThis.__le = await leftEdges();
    await openEd("c3");
    await pg.waitForTimeout(250);
    globalThis.__le.push(...(await leftEdges()));
    await pg.keyboard.press("Escape");
  },
  async () => globalThis.__le.length === 0 || globalThis.__le.slice(0, 6)
);
const sc1 = await pg
  .locator("[data-s-score]")
  .innerText()
  .catch(() => "");
await step(
  "the unsure setting is gone and the scores are those of the start",
  async () => {},
  async () => {
    const r = {
      neu: await cnt("#view [data-s-neu]"),
      cautious: /Cautious/.test(await pg.locator("#view").innerText()),
      sc: await pg.locator("[data-s-score]").innerText()
    };
    return (r.neu === 0 && !r.cautious && r.sc === sc1) || r;
  }
);

// calibration: kept as accepted
await step(
  "Calibrate opens two full profiles side by side",
  () => pg.click("[data-s-round]"),
  async () =>
    ((await cnt(".o01lp")) === 2 &&
      (await cnt('.o01lps section[data-sec="exp"]')) === 2 &&
      (await pg.locator(".o01yprog b").innerText()).includes("Choice 1 of 10")) || { profiles: await cnt(".o01lp") }
);
await step(
  "Moonshine values are hidden at the start, the switch shows them",
  async () => {
    if ((await cnt(".o01lpv")) !== 0) throw new Error("values shown at the start");
    await pg.click("[data-s-vals]");
  },
  async () => (await cnt(".o01lpv")) === 2 || (await cnt(".o01lpv"))
);
await step(
  "key A picks profile A and asks why",
  async () => {
    await pg.click("[data-s-vals]");
    await pg.keyboard.press("a");
  },
  async () => ((await cnt(".o01cwy")) === 1 && (await cnt(".o01lp.on")) === 1) || { why: await cnt(".o01cwy") }
);
const w1 = (await pg.locator(".o01wbar.cal strong").allInnerTexts()).join(",");
await step(
  "the next choice moves the weights, computed without AI",
  () => pg.click("[data-s-next]"),
  async () => {
    const w2 = (await pg.locator(".o01wbar.cal strong").allInnerTexts()).join(",");
    return (
      (w2 !== w1 &&
        (await pg.locator(".o01yprog b").innerText()).includes("Choice 2 of 10") &&
        (await cnt(".o01noai")) === 1) || { before: w1, after: w2 }
    );
  }
);
await step(
  "Stop returns to the criteria with the old weights",
  () => pg.click("[data-s-stop]"),
  async () => {
    const w = await WTS();
    return ((await cnt(".o01yg")) === 1 && w.join(",") === "45,23,32") || { main: await cnt(".o01yg"), w };
  }
);

// adding: the same popup flow
await step(
  "Add a criterion opens the picker: the words box with Write the formula, the saved criteria, the starting points",
  () => pg.click(".o01ya .addrow [data-cr-add]"),
  async () => {
    const r = {
      q: await cnt(`${POP} [data-fid="q"]`),
      write: await cnt(`${POP} [data-owntop]`),
      saved: await cnt(`${POP} [data-libadd]`),
      tpl: await cnt(`${POP} [data-tpl]`)
    };
    return (r.q === 1 && r.write === 1 && r.saved === 6 && r.tpl === 8) || r;
  }
);
await step(
  "Write the formula from a sentence: fixed rules write it, with the mark sample: written by fixed rules",
  async () => {
    await pg.fill(
      `${POP} [data-fid="q"]`,
      "Years in procurement or purchasing, internships do not count. More points when the person built the function."
    );
    await pg.click(`${POP} [data-owntop]`);
  },
  async () => {
    const r = {
      mark: (
        await pg
          .locator(`${POP} [data-cr-genmark]`)
          .innerText()
          .catch(() => "")
      ).trim(),
      parts: await cnt(`${POP} [data-tab]:not([data-tab="score"])`),
      name: await pg.locator(`${POP} [data-fid="name"]`).inputValue(),
      not: await cnt(`${POP} .neg.on`)
    };
    return (
      (r.mark === "sample: written by fixed rules" &&
        r.parts === 2 &&
        r.name === "Years in procurement or purchasing" &&
        r.not === 1) ||
      r
    );
  }
);
await step(
  "Add criterion puts it in the nice-to-haves with the sample mark, the weights total 100",
  () => pg.click(`${POP} [data-cr-save]`),
  async () => {
    const w = await WTS(),
      r = {
        pop: await cnt(POP),
        nice: await cnt('.o01cr-g16 tr.r[data-type="nice"]'),
        smp: await cnt('[data-cr-row="n1"] .o01cr-smp'),
        w,
        rule: await pg.evaluate(() => (window.moonshine.O01X.model.rules.n1 || { parts: [] }).parts.length)
      };
    return (r.pop === 0 && r.nice === 4 && r.smp === 1 && w.reduce((a, x) => a + x, 0) === 100 && r.rule === 2) || r;
  }
);
await step(
  "a template becomes a must-have: Seniority level, its pass line, added as a gate",
  async () => {
    await pg.click(".o01ya .addrow [data-cr-add]");
    await pg.click(`${POP} [data-tpl="level"]`);
  },
  async () => {
    const r = {
      must: await cnt(`${POP} .g5-seg .tmust.on`),
      pass: await cnt(`${POP} .g5-pts [data-cr-ro]`),
      field: await cnt(`${POP} .g5-pts select, ${POP} .g5-pts input`)
    };
    await pg.click(`${POP} [data-cr-save]`);
    await pg.waitForTimeout(250);
    r.musts = await cnt('.o01cr-g16 tr.r[data-type="must"]');
    return (r.must === 1 && r.pass === 1 && r.field === 0 && r.musts === 3) || r;
  }
);
await step(
  "the people table of the need gains the column of the new criterion",
  () => pg.click('.side .nav a[data-go="o01-need"]'),
  async () => {
    const r = await pg.evaluate(() => {
      const cells = [...document.querySelectorAll('.o01tr.th [data-t-rz^="c-"]')].map(x => x.parentElement);
      const txt = cells.map(x => x.textContent.trim());
      return { heads: cells.length, hasNew: txt.some(x => x.includes("Years in procurement")), txt };
    });
    return r.hasNew || r;
  }
);
await step(
  "a need with unconfirmed criteria: Criteria shows Confirm criteria",
  async () => {
    await pg.goto(APP_BASE + "?view=o01-criteria&chrome=0", { waitUntil: "load" });
    await pg.waitForTimeout(800);
    await pg.evaluate(() => {
      const X = window.moonshine.O01(window.moonshine.APP);
      X.open.critOK = null;
      window.moonshine.APP.redraw();
    });
  },
  async () => (await cnt("[data-cr-confirm]")) === 1 || { confirm: await cnt("[data-cr-confirm]") }
);
await step(
  "Confirm criteria: the button goes and the page says Confirmed on",
  () => pg.click("[data-cr-confirm]"),
  async () => {
    const r = {
      confirm: await cnt("[data-cr-confirm]"),
      said: (await pg.locator("#view").innerText()).includes("Confirmed on")
    };
    return (r.confirm === 0 && r.said) || r;
  }
);
await step(
  "the need page then shows rings again and no line to the criteria",
  () => pg.click('.side .nav a[data-go="o01-need"]'),
  async () => {
    const r = { scr: await scr(), rings: await cnt("#view .ring"), critline: await cnt("#view [data-critline]") };
    return (/v-o01-need(\s|$)/.test(r.scr) && r.rings > 0 && r.critline === 0) || r;
  }
);
console.log("ERRORS " + errs.length + (errs.length ? " " + JSON.stringify(errs.slice(0, 4)) : ""));
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad || errs.length ? 1 : 0);
