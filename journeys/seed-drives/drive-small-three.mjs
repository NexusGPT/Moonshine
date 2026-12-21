// APP_BASE: the sample front. Every address carries nostore=1&nopdl=1. SHOTS=<folder> writes one picture per page and size.
// S1 Searches of a need: the figure card "Next run" shows the search's name whole, under the figure; the four figure cards keep one height.
// S2 Team: every "sample" mark is the Connections pill (class o01cn-smp), small letters, never capitals in a box; the card and the column head
//    "Sends this week" keep their mark.
// S3 Connections, My accounts: in each of the four cards the block "Last check ... Next" with its squares sits directly over the buttons;
//    the four rows of buttons stay on one line; the paid people search block stays in the LinkedIn search card.
// One line per step: OK or BAD plus what is on screen. Last line: RESULT.
import "./lib/env.mjs";
import path from "node:path";
const SAMPLE = process.env.APP_BASE || "http://localhost:5605/app/ui/index.html";
const SHOTS = process.env.SHOTS || "",
  SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 240000);
const b = await chromium.launch({ headless: true });
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600)));
};
for (const [w, h] of SIZES) {
  const pg = await b.newPage({ viewport: { width: w, height: h } }),
    errs = [];
  pg.setDefaultTimeout(5000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  const go = async v => {
    await pg.goto(SAMPLE + `?view=${v}&chrome=0&nostore=1&nopdl=1`, { waitUntil: "load" });
    await pg.waitForTimeout(1200);
  };
  const shot = async n => {
    if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, `${n}-${w}.png`) });
  };

  /* S1 */
  await go("o01-searches");
  const s1 = await pg.evaluate(() => {
    const cards = [...document.querySelectorAll(".o01sr-kp")],
      nr = cards.find(c => /Next run/.test((c.querySelector(".tx small") || {}).textContent || ""));
    if (!nr) return { found: false, n: cards.length };
    const em = nr.querySelector(".rt em"),
      fig = nr.querySelector(".tx b"),
      names = [...document.querySelectorAll(".o01sr-nmr > b")].map(x => x.textContent.trim());
    const re = em.getBoundingClientRect(),
      rf = fig.getBoundingClientRect(),
      hs = cards.map(c => Math.round(c.getBoundingClientRect().height));
    return {
      found: true,
      text: em.textContent,
      isRowName: names.includes(em.textContent.trim()),
      names,
      cut: em.scrollWidth > em.clientWidth + 1 || em.scrollHeight > em.clientHeight + 1,
      under: re.top >= rf.bottom - 1,
      emLeft: Math.round(re.left),
      figLeft: Math.round(rf.left),
      heights: hs,
      lines: Math.round(re.height / parseFloat(getComputedStyle(em).lineHeight || "15"))
    };
  });
  say(
    s1.found && !s1.cut && s1.isRowName && s1.under,
    `S1 ${w}: Searches, the card "Next run" shows the search's name whole ("${s1.text}") under the figure`,
    s1
  );
  say(
    s1.found && Math.max(...s1.heights) - Math.min(...s1.heights) <= 1,
    `S1 ${w}: Searches, the four figure cards keep one height (${(s1.heights || []).join(", ")})`,
    s1
  );
  await shot("s1-searches");

  /* S2 */
  await go("o01-team");
  const s2 = await pg.evaluate(() => {
    const marks = [...document.querySelectorAll("#view em, #view span")].filter(
      e => e.children.length === 0 && /^\s*sample\s*$/i.test(e.textContent)
    );
    const ref = document.createElement("span");
    ref.className = "o01cn-smp";
    ref.textContent = "sample";
    document.body.appendChild(ref);
    const R = getComputedStyle(ref),
      keys = [
        "textTransform",
        "fontSize",
        "fontWeight",
        "height",
        "borderRadius",
        "backgroundColor",
        "color",
        "boxShadow",
        "borderTopStyle",
        "fontStyle"
      ];
    const want = Object.fromEntries(keys.map(k => [k, R[k]]));
    const each = marks.map(m => {
      const c = getComputedStyle(m);
      return {
        cls: m.className,
        shown: m.getBoundingClientRect().width > 0 ? (m.innerText || "").trim() : "",
        diff: keys.filter(k => c[k] !== want[k]).map(k => k + ":" + c[k])
      };
    });
    ref.remove();
    const tile = [...document.querySelectorAll(".o01tm-k")].find(k => /Sends this week/.test(k.textContent)),
      head = [...document.querySelectorAll(".o01tm-th span")].find(s => /Sends this week/.test(s.textContent));
    const has = el =>
      !!(
        el &&
        [...el.querySelectorAll("em, span")].some(e => e.children.length === 0 && /^\s*sample\s*$/i.test(e.textContent))
      );
    return { n: marks.length, each, tileMark: has(tile), headMark: has(head) };
  });
  say(
    s2.n >= 2 && s2.each.every(m => m.diff.length === 0 && m.shown === "sample"),
    `S2 ${w}: Team, every sample mark (${s2.n}) is the Connections pill "sample" in small letters`,
    s2.each
  );
  say(
    s2.tileMark && s2.headMark,
    `S2 ${w}: Team, the card and the column head "Sends this week" keep their sample mark`,
    { tile: s2.tileMark, head: s2.headMark }
  );
  await shot("s2-team");

  /* S3 */
  await go("o01-connections");
  const s3 = await pg.evaluate(() =>
    [...document.querySelectorAll(".o01cc-card")].map(c => {
      const f = c.querySelector(":scope > footer"),
        chk = c.querySelector(":scope > .o01cn-chk"),
        kids = [...c.children].filter(k => k !== f);
      const last = kids[kids.length - 1],
        gap = parseFloat(getComputedStyle(c).rowGap) || 0;
      const chkBlockBottom = chk
        ? Math.max(...kids.slice(kids.indexOf(chk)).map(k => k.getBoundingClientRect().bottom))
        : null;
      return {
        card: c.dataset.ccCard,
        hasChk: !!chk,
        lastIsChkBlock: !!chk && kids.indexOf(chk) >= kids.length - 2,
        space: chk ? Math.round(f.getBoundingClientRect().top - chkBlockBottom - gap) : null,
        footTop: Math.round(f.getBoundingClientRect().top),
        ps: !!c.querySelector("[data-cc-ps]"),
        lastCls: last && last.className
      };
    })
  );
  say(
    s3.length === 4 && s3.every(c => c.hasChk && c.space !== null && c.space <= 1),
    `S3 ${w}: Connections, in each of the 4 cards the block "Last check" sits directly over the buttons (room left: ${s3.map(c => c.space).join(", ")} px)`,
    s3
  );
  say(
    s3.length === 4 && new Set(s3.map(c => c.footTop)).size === 1,
    `S3 ${w}: Connections, the buttons of the 4 cards stay on one line (tops ${s3.map(c => c.footTop).join(", ")})`,
    s3
  );
  say(
    s3.filter(c => c.ps).length === 1 && (s3.find(c => c.ps) || {}).card === "search",
    `S3 ${w}: Connections, the paid people search block stays in the LinkedIn search card`,
    s3
  );
  await shot("s3-connections");
  say(errs.length === 0, `${w}: no page error`, errs.slice(0, 3));
  await pg.close();
}
console.log("RESULT " + (bad ? bad + " steps BAD" : "all steps OK"));
clearTimeout(kill);
await b.close();
process.exit(bad ? 1 : 0);
