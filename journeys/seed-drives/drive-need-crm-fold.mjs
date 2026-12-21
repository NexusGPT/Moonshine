// The side card of a need folds the fields the CRM holds no value for into ONE quiet line per reason after its last line
// ("Not in the CRM: Reference, Start, End, Answer due, Expertise"); a filled field keeps its line; a "Not set" field keeps its line;
// each label of an editable field opens the same editor as its line did; no value of the card is cut; the CRM line's tag is one short word.
// Sample mode (nostore=1), 1440x900 and 1280x800, invented sample data only. A request to a host that is not localhost is aborted and counted;
// a write to the store is counted and must stay 0. Last lines: "RESULT all <n> checks OK" or "RESULT <k> of <n> checks BAD", then "exit=<code>".
import "./lib/env.mjs";
const BASE = process.env.APP_BASE;
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  console.log("exit=3");
  process.exit(3);
}, 280000);
const b = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || undefined
}); /* CHROMIUM_PATH: a browser already on this machine */
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(2) +
      " " +
      l +
      (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 700))
  );
};
/* the sample need's empty fields, in the card's order */
const EMPTY = ["Reference", "Start", "End", "Answer due", "Expertise"];
const NONE = /^(Not in the CRM|Not read|Not set)$/;
const card = p =>
  p.evaluate(() => {
    const c = document.querySelector('[data-tp="brief"] [data-s-client]');
    if (!c) return null;
    const cutOf = el => !!el && el.scrollWidth > el.clientWidth + 0.5;
    const rows = [...c.querySelectorAll(".o01nt-pr")].map(r => {
      const k = r.querySelector(".k"),
        v = r.querySelector(".v"),
        t = r.querySelector(".o01nc-t");
      return {
        k: k ? k.innerText.trim() : "",
        v: v ? v.innerText.replace(/\s+/g, " ").trim() : "",
        cut: [k, v, t]
          .filter(Boolean)
          .filter(cutOf)
          .map(e => e.className),
        wait: !!r.querySelector(".o01nt-sk")
      };
    });
    const fold = [...c.querySelectorAll(".o01nc-fold")].map(f => ({
      text: f.innerText.replace(/\s+/g, " ").trim(),
      cut: cutOf(f),
      ws: getComputedStyle(f).whiteSpace
    }));
    const tr = c.querySelector('[data-s-cl="crm"]'),
      tg = tr && tr.querySelector(".o01nsrc"),
      kl = tr && tr.querySelector(".k");
    const tag = tg
      ? {
          text: tg.innerText.trim(),
          tip: tg.getAttribute("data-tip"),
          name: tg.getAttribute("aria-label"),
          icon: !!tg.querySelector("svg,.ic,i"),
          dy: Math.round(Math.abs(tg.getBoundingClientRect().top - kl.getBoundingClientRect().top)),
          rowH: Math.round(tr.getBoundingClientRect().height),
          cut: tg.scrollWidth > tg.clientWidth + 0.5
        }
      : null;
    return { rows, fold, tag, text: c.innerText, crm: (c.innerText.match(/Not in the CRM/g) || []).length };
  });
const tagOk = (t, word, full) =>
  !!t && t.text === word && t.tip === full && t.name === full && t.icon && t.dy <= 6 && t.rowH <= 32 && !t.cut;
for (const [w, h] of [
  [1440, 900],
  [1280, 800]
]) {
  const Z = `${w}x${h}`,
    p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(5000);
  const errs = [],
    outside = [],
    writes = [];
  p.on("pageerror", e => errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      outside.push(r.request().url());
      r.abort();
    }
  );
  p.on("request", q => {
    if (q.method() !== "GET" && new URL(q.url()).pathname.startsWith("/api/v3/state"))
      writes.push(q.method() + " " + new URL(q.url()).pathname);
  });
  await p.goto(BASE + "?view=o01-need&nostore=1&nopdl=1", { waitUntil: "load" });
  try {
    await p.waitForSelector('[data-tp="brief"] [data-s-client] .o01nt-props', { timeout: 15000 });
  } catch (e) {
    console.log(`note ${Z}: the card did not show in 15 s`);
  }
  await p.waitForTimeout(600);
  let c = await card(p);
  console.log(`card ${Z} ` + JSON.stringify(c && { rows: c.rows, fold: c.fold, tag: c.tag }));
  const line = "Not in the CRM: " + EMPTY.join(", ");
  say(!!c && c.crm === 1, `${Z} the words "Not in the CRM" appear once in the side card`, c && c.crm);
  say(
    !!c && c.fold.length === 1 && c.fold[0].text === line,
    `${Z} the folded line reads exactly "${line}"`,
    c && c.fold
  );
  say(
    !!c && c.rows.length > 0 && c.rows.every(r => !EMPTY.includes(r.k) && !NONE.test(r.v) && (r.v || r.wait)),
    `${Z} every line left on the card is a filled field with its value`,
    c && c.rows.map(r => [r.k, r.v])
  );
  say(
    !!c && tagOk(c.tag, "Synced", "Synced from the CRM"),
    `${Z} the CRM line reads "CRM" then the tag "Synced" on the same line; tip and accessible name "Synced from the CRM"`,
    c && c.tag
  );
  say(
    !!c && c.rows.every(r => !r.cut.length) && c.fold.every(f => !f.cut && f.ws === "normal"),
    `${Z} no text of the card is cut; the folded line wraps`,
    c && { rows: c.rows.filter(r => r.cut.length), fold: c.fold }
  );
  let ed = null;
  try {
    const lab = p.locator('[data-tp="brief"] [data-s-client] .o01nc-fold [data-s-ced="start"]');
    const tip = await lab.getAttribute("aria-label", { timeout: 2500 });
    await lab.click({ timeout: 2500 });
    await p.waitForTimeout(400);
    const open = await p.evaluate(() => {
      const i = document.querySelector('[data-tp="brief"] [data-s-client] [data-s-cl="start"] .v input[type="date"]');
      return { input: !!i, focused: !!i && document.activeElement === i };
    });
    await p.keyboard.press("Escape");
    await p.waitForTimeout(400);
    const after = await p.evaluate(() => {
      const o = window.moonshine.O01X.open;
      return {
        input: !!document.querySelector('[data-tp="brief"] [data-s-client] input'),
        edits: o.edits || null,
        startRow: !!document.querySelector('[data-tp="brief"] [data-s-client] [data-s-cl="start"]')
      };
    });
    const c2 = await card(p);
    ed = { tip, open, after, fold: c2 && c2.fold.map(f => f.text) };
  } catch (e) {
    ed = { error: String(e.message).split("\n")[0] };
  }
  say(
    !!ed && ed.tip === "Edit start" && ed.open && ed.open.input && ed.open.focused,
    `${Z} a click on "Start" in the folded line opens the Start editor`,
    ed
  );
  say(
    !!ed &&
      ed.after &&
      !ed.after.input &&
      !ed.after.startRow &&
      !(ed.after.edits && "start" in ed.after.edits) &&
      ed.fold &&
      ed.fold[0] === line &&
      writes.length === 0,
    `${Z} Escape closes it with nothing saved: Start is folded again`,
    { ed, writes }
  );
  const own = await p.evaluate(() => {
    const X = window.moonshine.O01X,
      i = X.needs.findIndex(x => x.i !== 0 && !x.boId);
    if (i < 0) return null;
    X.open = X.needs[i];
    X.ui.open = i;
    window.moonshine.APP.go("o01-need");
    return { need: X.needs[i].need };
  });
  await p.waitForTimeout(1200);
  c = await card(p);
  const notSet = c ? c.rows.filter(r => r.v === "Not set").map(r => r.k) : [];
  say(
    !!own &&
      !!c &&
      c.fold.length === 0 &&
      c.crm === 0 &&
      ["Start", "End", "Answer due", "Expertise"].every(k => notSet.includes(k)),
    `${Z} a need not from the CRM keeps one "Not set" line per empty field and has no folded line`,
    { own, notSet, fold: c && c.fold }
  );
  say(
    !!own && !!c && tagOk(c.tag, "Moonshine only", "Made in Moonshine"),
    `${Z} on a need made in Moonshine the tag reads "Moonshine only"; tip and accessible name "Made in Moonshine"`,
    c && c.tag
  );
  say(
    errs.length === 0 && outside.length === 0 && writes.length === 0,
    `${Z} no page error, no outside call, nothing written to the store`,
    { errs, outside: outside.slice(0, 3), writes }
  );
  await p.close();
}
clearTimeout(kill);
await b.close();
const code = bad ? 1 : 0;
console.log(bad ? `RESULT ${bad} of ${n} checks BAD` : `RESULT all ${n} checks OK`);
console.log(`exit=${code}`);
process.exit(code);
