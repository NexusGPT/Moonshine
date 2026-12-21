// node check-crm-write.mjs   Headless check of the "Add to CRM" side panel, W1, W3, W4, W5 and W7 of the brief.
// The route /api/v3/crm/write is answered by this check (page.route): no request reaches a server route, no request leaves
// localhost (each is aborted and counted). Every address carries nostore=1. Every person and value is invented.
// Prints OK/BAD per step, then "RESULT: <n> of <m> steps OK"; exit 1 when one is BAD.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 200000);
const b = await chromium.launch({ headless: true });
let ok = 0,
  all = 0;
const say = (pass, label, x) => {
  all++;
  if (pass) ok++;
  console.log((pass ? "OK  " : "BAD ") + label + (x === undefined ? "" : " " + JSON.stringify(x)));
};

/* the invented people */
const NEWP = {
  id: "chk-new-1",
  name: "Maren Dewulf",
  headline: "Contract Manager",
  location: "Mechelen, Flanders, Belgium",
  email: "maren.dewulf@example.com",
  linkedin: "https://www.linkedin.com/in/sample-chk",
  availability: "In 1 to 3 months",
  mobility: "Belgium, up to 60 km",
  years: 14,
  skills: ["Contract management", "Claims", "Change orders", "FIDIC", "Supplier negotiation", "Risk register"],
  training: ["Advanced negotiation, 2023"],
  languages: [
    { name: "Dutch", level: "native" },
    { name: "French", level: "full professional" },
    { name: "English", level: "full professional" }
  ],
  education: ["Master in civil engineering", "postgraduate in contract law"],
  expertise: ["Contracts", "Claims"],
  industries: ["Energy", "Infrastructure"],
  tools: ["SAP", "Primavera", "MS Project"],
  positions: [
    { title: "Contract Manager", company: "Northvale Grid", location: "Antwerp, Belgium", from: 2021, to: "now" },
    { title: "Claims Engineer", company: "Kestrel Works", location: "Ghent, Belgium", from: 2016, to: 2021 },
    { title: "Junior Project Engineer", company: "Veldmark Build", location: "Brussels, Belgium", from: 2012, to: 2016 }
  ]
};
const INCRM = {
  id: "chk-in-1",
  name: "Ines Claes",
  headline: "Claims Engineer",
  location: "Ghent, Flanders, Belgium",
  bo: { id: "candidate:31877", state: { label: "Sourced" } }
};
const DNCP = {
  id: "chk-dnc-1",
  name: "Pieter Goossens",
  headline: "Project Controller",
  location: "Leuven, Flanders, Belgium",
  bo: { id: "candidate:29640", state: { label: "Do not contact" } }
};
const NEED = "Contract & Claims Manager";

/* one page with the route answered by this check: get = the GET answer, post = a list of [status, body, delayMs] used in turn */
async function page({
  get = { mode: "sample", enabled: true, reason: null },
  post = [],
  vp = { width: 1440, height: 900 }
} = {}) {
  const pg = await b.newPage({ viewport: vp });
  pg.setDefaultTimeout(5000);
  const seen = { get: 0, post: [], outside: [] },
    errs = [];
  pg.on("pageerror", e => errs.push(String(e.message).slice(0, 200)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      seen.outside.push(r.request().url());
      return r.abort();
    }
  );
  await pg.route(
    u => new URL(u).pathname === "/api/v3/crm/write",
    async r => {
      const q = r.request();
      if (q.method() === "GET") {
        seen.get++;
        return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(get) });
      }
      let body = null;
      try {
        body = JSON.parse(q.postData() || "null");
      } catch {
        body = "unreadable";
      }
      seen.post.push(body);
      const [st, ans, wait] = post[Math.min(seen.post.length - 1, post.length - 1)] || [
        200,
        { available: false, reason: "Writing to the CRM is switched off on this server" },
        0
      ];
      if (wait) await new Promise(res => setTimeout(res, wait));
      return r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(ans) });
    }
  );
  await pg.goto(BASE + "?view=o01-person&p=0&nostore=1", { waitUntil: "load" });
  await pg.waitForTimeout(900);
  return { pg, seen, errs };
}
const panel = pg =>
  pg.evaluate(() => {
    const p = document.querySelector("[data-bw-panel]");
    return p
      ? {
          kind: p.getAttribute("data-bw-kind"),
          phase: p.getAttribute("data-bw-phase"),
          text: p.innerText.replace(/\s+/g, " ").trim()
        }
      : null;
  });
const openP = (pg, person, opts) =>
  pg.evaluate(([p, o]) => !!(window.moonshine.AppCrmWrite && window.moonshine.AppCrmWrite.open(p, o)), [person, opts]);
const settle = pg => pg.waitForTimeout(350);
const pz = async pg => (await panel(pg)) || { kind: null, phase: null, text: "" };
/* a click, hover or fill that, when its target is missing, is recorded as missing (the step that needs it then reads BAD) */
async function tap(pg, a, b, c) {
  try {
    if (a === "hover") await pg.hover(b, { timeout: 2000 });
    else if (a === "fill") await pg.fill(b, c, { timeout: 2000 });
    else await pg.click(a, { timeout: 2000, ...(b || {}) });
    return true;
  } catch (e) {
    console.log("MISSING " + (a === "hover" || a === "fill" ? b : a));
    return false;
  }
}

/* ---- W1: own files, loaded by index.html; opens by the API and by data-crm-write; never by itself ---- */
{
  const ix = fs.readFileSync(path.join(APP, "public/app/ui/index.html"), "utf8");
  const files = ["public/app/ui/crm-write.js", "public/app/ui/lane-crm-write.css"].map(f =>
    fs.existsSync(path.join(APP, f))
  );
  say(
    files.every(Boolean) &&
      /<script src="(\.\/)?crm-write\.js"><\/script>/.test(ix) &&
      /<link rel="stylesheet" href="(\.\/)?lane-crm-write\.css">/.test(ix),
    "W1 the two files exist and index.html loads both",
    { files, js: /crm-write\.js/.test(ix), css: /lane-crm-write\.css/.test(ix) }
  );
  const { pg, seen, errs } = await page();
  await pg.waitForTimeout(1200);
  const at = await pg.evaluate(() => ({
    panel: !!document.querySelector("[data-bw-panel]"),
    api: typeof (window.moonshine.AppCrmWrite && window.moonshine.AppCrmWrite.open)
  }));
  say(at.api === "function", "W1 window.moonshine.AppCrmWrite.open is a function", at);
  say(
    !at.panel && seen.get === 0 && seen.post.length === 0,
    "W1 never opens by itself: no panel, 0 GET, 0 POST after load",
    { panel: at.panel, get: seen.get, post: seen.post.length }
  );
  const o = await openP(pg, NEWP, { need: NEED });
  await settle(pg);
  const p1 = await pz(pg);
  say(
    o && p1 && p1.kind === "candidate" && seen.post.length === 0,
    "W1 opens through AppCrmWrite.open(person), sends no POST",
    { o, p1: p1 && p1.kind, post: seen.post.length }
  );
  await tap(pg, "[data-bw-panel] [data-bw-close]");
  await settle(pg);
  const closed = await panel(pg);
  await pg.evaluate(() => {
    const x = document.createElement("button");
    x.className = "btn";
    x.setAttribute("data-crm-write", "candidate");
    x.setAttribute("data-crm-person", "0");
    x.id = "chk-trigger";
    x.textContent = "Add to CRM";
    x.style.cssText = "position:fixed;left:300px;top:10px;z-index:70";
    document.body.appendChild(x);
  });
  await tap(pg, "#chk-trigger");
  await settle(pg);
  const p2 = await pz(pg);
  const nm = await pg.evaluate(
    () => window.moonshine.APP && window.moonshine.APP.P[0] && window.moonshine.APP.P[0].name
  );
  say(
    closed === null && p2 && p2.kind === "candidate" && p2.text.includes(String(nm).split(" ")[0]),
    "W1 a click on an element with data-crm-write opens the panel for that person",
    { closed, p2: p2 && p2.kind, person: nm }
  );
  say(seen.outside.length === 0 && errs.length === 0, "W1 no request leaves localhost, no page error", {
    outside: seen.outside.slice(0, 3),
    errs: errs.slice(0, 3)
  });
  await pg.close();
}

/* ---- W3 and W4 and W5: the eleven states, the ticks, the request contract ---- */
{
  const { pg, seen, errs } = await page({ post: [[200, { written: true, crmId: 48213 }, 900]] });
  say((await panel(pg)) === null, "W3 at rest: no panel on the person page");
  await openP(pg, NEWP, { need: NEED });
  await settle(pg);
  let p = await pz(pg);
  say(
    p && p.kind === "candidate" && p.phase === "review" && /22 fields will be written/.test(p.text),
    "W3 new candidate: the review, 22 fields will be written",
    p && p.text.slice(0, 120)
  );
  const own = await pg.evaluate(() => window.moonshine.APP && window.moonshine.APP.H && window.moonshine.APP.H.member);
  say(
    p && p.text.includes(`Owner in the CRM: you (${own})`),
    "W4 the owner line reads 'Owner in the CRM: you' with the signed-in person (sample: the kit's member)",
    { own }
  );
  /* W4: Choose fields shows a tick per field */
  await tap(pg, "[data-bw-choose]");
  await settle(pg);
  const ticks = await pg.evaluate(() =>
    [...document.querySelectorAll("[data-bw-panel] [data-bw-tick]")]
      .filter(t => t.offsetParent !== null)
      .map(t => t.getAttribute("data-bw-tick"))
  );
  say(ticks.length === 22 && new Set(ticks).size === 22, "W4 Choose fields shows one tick per field: 22", {
    n: ticks.length
  });
  /* W7: a redraw does not animate the panel again and keeps the scroll */
  await pg.waitForTimeout(400);
  await tap(pg, "[data-bw-panel] [data-bw-tick='training']");
  await pg.waitForTimeout(60);
  const r7 = await pg.evaluate(() => {
    const pn = document.querySelector("[data-bw-panel]");
    if (!pn) return { anims: -1 };
    return {
      anims: pn.getAnimations().filter(a => a.playState === "running").length,
      enter: pn.classList.contains("bwp-enter")
    };
  });
  say(r7.anims === 0 && !r7.enter, "W7 a redraw (a tick clicked) does not animate the panel again", r7);
  p = await pz(pg);
  say(
    /21 fields will be written/.test(p.text),
    "W4 the count line follows: 21 fields after one tick off",
    p.text.match(/\d+ fields will be written/)?.[0]
  );
  /* W3: a field left out (the email, by its own Leave out) */
  await tap(pg, "[data-bw-panel] [data-f='email'] .bwp-keep[data-bw-leave]");
  await settle(pg);
  const lo = await pg.evaluate(() => {
    const r = document.querySelector("[data-bw-panel] [data-f='email']");
    if (!r) return { out: false, text: "" };
    return { out: r.classList.contains("out"), text: r.innerText.replace(/\s+/g, " ") };
  });
  p = await pz(pg);
  say(
    lo.out && /Left out/.test(lo.text) && /20 fields will be written/.test(p.text),
    "W3 a field left out: the email shows 'Left out', 20 fields",
    lo
  );
  /* W3: a field being changed */
  await tap(pg, "hover", "[data-bw-panel] [data-f='avail']");
  await tap(pg, "[data-bw-panel] [data-f='avail'] [data-bw-change]");
  await settle(pg);
  const ed = await pg.evaluate(() => {
    const i = document.querySelector("[data-bw-panel] [data-f='avail'] [data-bw-input]");
    return i ? { tag: i.tagName, focused: document.activeElement === i } : null;
  });
  say(ed && ed.focused, "W3 a field being changed: its input shows and has the focus", ed);
  await tap(pg, "fill", "[data-bw-panel] [data-f='avail'] [data-bw-input]", "From 2 February");
  await pg.keyboard.press("Enter");
  await settle(pg);
  say(seen.post.length === 0, "W5 no POST before the click on Write to CRM (after open, ticks, leave out, change)", {
    post: seen.post.length
  });
  /* W5: one click, one POST; W3: writing, then written */
  await tap(pg, "[data-bw-panel] [data-bw-write]");
  await pg.waitForTimeout(150);
  p = await pz(pg);
  const wr = await pg.evaluate(() => {
    const w = document.querySelector("[data-bw-panel] [data-bw-write]");
    return { disabled: w && w.disabled, text: w && w.innerText.trim() };
  });
  say(
    p.phase === "writing" && wr.disabled && /Writing to the CRM/.test(wr.text),
    "W3 writing: the button is locked and reads 'Writing to the CRM'",
    { phase: p.phase, wr }
  );
  await tap(pg, "[data-bw-panel] [data-bw-write]", { force: true }).catch(() => null);
  await pg.waitForTimeout(1200);
  p = await pz(pg);
  say(seen.post.length === 1, "W5 exactly one POST for one click (a second click while writing sends none)", {
    post: seen.post.length
  });
  const body = seen.post[0] || {};
  say(
    JSON.stringify(Object.keys(body).sort()) === JSON.stringify(["fields", "kind", "leftOut", "person"]) &&
      body.kind === "candidate" &&
      body.person &&
      body.person.id === "chk-new-1",
    "W5 the body is { kind: candidate, person, fields, leftOut }",
    Object.keys(body)
  );
  const fk = Object.keys(body.fields || {});
  say(
    !fk.includes("training") &&
      !fk.includes("email") &&
      (body.leftOut || []).includes("training") &&
      (body.leftOut || []).includes("email") &&
      fk.length === 20,
    "W4 the fields left out (training, email) are not in fields, are in leftOut; 20 fields sent",
    { n: fk.length, leftOut: body.leftOut }
  );
  say(
    body.fields && body.fields.avail === "From 2 February",
    "W3 the changed value is the one sent",
    body.fields && body.fields.avail
  );
  say(
    p.phase === "written" &&
      /Written to the CRM/.test(p.text) &&
      /candidate 48213/.test(p.text) &&
      /20 fields written/.test(p.text),
    "W3 written: 'Written to the CRM', candidate 48213, 20 fields",
    p.text.slice(0, 160)
  );
  say(errs.length === 0 && seen.outside.length === 0, "W3 no page error, no request leaves localhost", {
    errs: errs.slice(0, 3),
    outside: seen.outside.slice(0, 2)
  });
  await pg.close();
}
{
  /* W4: the email is sent by default */
  const { pg, seen } = await page({ post: [[200, { written: true, crmId: 1 }, 0]] });
  await openP(pg, NEWP, { need: NEED });
  await settle(pg);
  await tap(pg, "[data-bw-panel] [data-bw-write]");
  await pg.waitForTimeout(500);
  const bd = seen.post[0] || {};
  say(
    bd.fields &&
      bd.fields.email === "maren.dewulf@example.com" &&
      (bd.leftOut || []).length === 0 &&
      Object.keys(bd.fields).length === 22,
    "W4 the email is sent by default; nothing left out: 22 fields",
    { email: bd.fields && bd.fields.email, n: bd.fields && Object.keys(bd.fields).length }
  );
  await pg.close();
}
{
  /* W3 refused (422 with CRM's reason): shown as refused, never as written; the field named is marked */
  const { pg, seen } = await page({
    post: [
      [
        422,
        {
          error: { code: "refused", message: "This email address is already used by candidate 31877.", field: "email" }
        },
        0
      ]
    ]
  });
  await openP(pg, NEWP, { need: NEED });
  await settle(pg);
  await tap(pg, "[data-bw-panel] [data-bw-write]");
  await pg.waitForTimeout(500);
  const p = await pz(pg),
    bad = await pg.evaluate(() => !!document.querySelector("[data-bw-panel] [data-f='email'].bad"));
  say(
    p.phase === "refused" &&
      /The CRM refused the write/.test(p.text) &&
      p.text.includes("This email address is already used by candidate 31877.") &&
      /Try again/.test(p.text) &&
      !/Written to the CRM/.test(p.text) &&
      bad,
    "W5 422: refused with the CRM's reason, the email marked, Try again, not shown as written",
    { phase: p.phase, bad }
  );
  say(seen.post.length === 1, "W5 one POST for the one click", seen.post.length);
  await pg.close();
}
{
  /* W5 409: already in CRM, not shown as written */
  const { pg } = await page({ post: [[409, { exists: true, crmId: 31877 }, 0]] });
  await openP(pg, NEWP, { need: NEED });
  await settle(pg);
  await tap(pg, "[data-bw-panel] [data-bw-write]");
  await pg.waitForTimeout(500);
  const p = await pz(pg);
  say(
    p.phase === "exists" &&
      /Already in the CRM/.test(p.text) &&
      /candidate 31877/.test(p.text) &&
      /Nothing was written/.test(p.text) &&
      !/Written to the CRM/.test(p.text),
    "W5 409: 'Already in the CRM', candidate 31877, nothing written",
    p.text.slice(0, 140)
  );
  await pg.close();
}
{
  /* W5 { available: false, reason }: not written; W3 writing switched off (GET enabled false): said, and Write is locked */
  const { pg, seen } = await page({
    get: { mode: "sample", enabled: true, reason: null },
    post: [[200, { available: false, reason: "Writing to the CRM is switched off on this server" }, 0]]
  });
  await openP(pg, NEWP, { need: NEED });
  await settle(pg);
  await tap(pg, "[data-bw-panel] [data-bw-write]");
  await pg.waitForTimeout(500);
  const p = await pz(pg);
  say(
    p.phase === "off" &&
      /Not written/.test(p.text) &&
      /switched off on this server/.test(p.text) &&
      !/Written to the CRM/.test(p.text),
    "W5 { available: false }: 'Not written' with the reason, not shown as written",
    p.text.slice(0, 140)
  );
  await pg.close();
  const o = await page({
    get: { mode: "real", enabled: false, reason: "Writing to the CRM is switched off on this server" }
  });
  await o.pg.evaluate(() => {
    if (window.moonshine.AppStore)
      window.moonshine.AppStore.me = () => ({ userId: "u-1", email: "invented.recruiter@example.com" });
  });
  await openP(o.pg, NEWP, { need: NEED });
  await settle(o.pg);
  const q = await pz(o.pg),
    w = await o.pg.evaluate(() => ({
      dis: !!document.querySelector("[data-bw-panel] [data-bw-write]")?.disabled,
      off: !!document.querySelector("[data-bw-panel] [data-bw-off]"),
      smp: !!document.querySelector("[data-bw-panel] [data-bw-smp]")
    }));
  await tap(o.pg, "[data-bw-panel] [data-bw-write]", { force: true }).catch(() => null);
  await o.pg.waitForTimeout(300);
  say(
    w.off && w.dis && /Writing to the CRM is switched off on this server/.test(q.text) && o.seen.post.length === 0,
    "W3 writing switched off: the panel says so, Write is locked, a click sends no POST",
    { ...w, post: o.seen.post.length }
  );
  say(
    !w.smp &&
      q.text.includes("Owner in the CRM: you (invented.recruiter@example.com)") &&
      !/No match in the CRM/.test(q.text),
    "W4/W7 real mode: no sample mark, the owner is the signed-in person, no unchecked 'No match' claim",
    q.text.match(/Owner in the CRM: [^.]*/)?.[0]
  );
  await o.pg.close();
}
{
  /* W3 note, state change, Do not contact */
  const { pg, seen } = await page({ post: [[200, { written: true, crmId: 702118 }, 0]] });
  await openP(pg, INCRM, {
    kind: "note",
    need: "Contract & Claims Manager, request 4512",
    text: "Called about the grid role."
  });
  await settle(pg);
  let p = await pz(pg);
  say(
    p.kind === "note" && /Add a note in the CRM/.test(p.text) && /Ines Claes, candidate 31877/.test(p.text),
    "W3 note: 'Add a note in the CRM' to candidate 31877",
    p.text.slice(0, 120)
  );
  await tap(pg, "[data-bw-panel] [data-bw-write]");
  await pg.waitForTimeout(500);
  const nb = seen.post[0] || {};
  say(
    nb.kind === "note" && nb.fields && nb.fields.text === "Called about the grid role." && nb.fields.type === "Call",
    "W5 note body: kind note with type and text",
    { kind: nb.kind, f: nb.fields && Object.keys(nb.fields) }
  );
  await openP(pg, INCRM, { kind: "state" });
  await settle(pg);
  p = await pz(pg);
  say(
    p.kind === "state" &&
      /Change the state in the CRM/.test(p.text) &&
      /Sourced/.test(p.text) &&
      /1st Interview/.test(p.text),
    "W3 state change: 'Change the state in the CRM', Sourced to 1st Interview",
    p.text.slice(0, 160)
  );
  await openP(pg, DNCP, { kind: "candidate" });
  await settle(pg);
  p = await pz(pg);
  const draft = await pg.evaluate(() => ({
    draft: document.querySelectorAll("[data-bw-panel] [data-bw-draft], [data-bw-panel] [data-msg-draft]").length,
    ta: document.querySelectorAll("[data-bw-panel] textarea").length,
    dnc: document.querySelectorAll("[data-bw-panel] [data-bw-dnc]").length
  }));
  say(
    p.kind === "note" &&
      draft.dnc >= 1 &&
      draft.draft === 0 &&
      draft.ta === 0 &&
      /Do not contact/.test(p.text) &&
      !/message draft/i.test(p.text),
    "W3 Do not contact: a note only (asked as a candidate), the mark shown, no message draft",
    { kind: p.kind, ...draft }
  );
  await pg.close();
}

{
  /* W7: at 1280x720 the 22 fields scroll inside the panel; a redraw (a tick, a leave out, Choose fields) keeps that scroll */
  const { pg } = await page({ vp: { width: 1280, height: 720 } });
  await openP(pg, NEWP, { need: NEED });
  await pg.waitForTimeout(600);
  await tap(pg, "[data-bw-choose]");
  await settle(pg);
  const want = await pg.evaluate(() => {
    const s = document.querySelector("[data-bw-panel] [data-bw-scroll]");
    if (!s) return -1;
    s.scrollTop = Math.min(160, s.scrollHeight - s.clientHeight);
    return s.scrollTop;
  });
  await pg.waitForTimeout(200);
  await tap(pg, "[data-bw-panel] [data-bw-tick='tools']");
  await pg.waitForTimeout(60);
  const t1 = await pg.evaluate(() => {
    const s = document.querySelector("[data-bw-panel] [data-bw-scroll]");
    return s ? s.scrollTop : -1;
  });
  await tap(pg, "[data-bw-choose]");
  await pg.waitForTimeout(60);
  const t2 = await pg.evaluate(() => {
    const pn = document.querySelector("[data-bw-panel]"),
      s = pn && pn.querySelector("[data-bw-scroll]");
    return s
      ? { top: s.scrollTop, anims: pn.getAnimations().filter(a => a.playState === "running").length }
      : { top: -1, anims: -1 };
  });
  say(
    want > 0 && t1 === want && t2.top === want && t2.anims === 0,
    "W7 1280x720: the body scrolls inside the panel and keeps its scroll through two redraws, no animation again",
    { want, t1, t2 }
  );
  await pg.close();
}

/* ---- W7: no coloured or thicker left edge; sample mark; no em dash; no numbered 1, 2, 3 progression; no page scroll ---- */
for (const vp of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 }
]) {
  const { pg } = await page({ vp });
  for (const [who, o] of [
    [NEWP, { need: NEED }],
    [INCRM, { kind: "note", text: "Invented note." }],
    [DNCP, {}]
  ]) {
    await openP(pg, who, o);
    await settle(pg);
    await tap(pg, "[data-bw-choose]").catch(() => null);
    await settle(pg);
    const r = await pg.evaluate(() => {
      const pn = document.querySelector("[data-bw-panel]"),
        bad = [];
      if (!pn) return { bad: ["no panel"], smp: false, dash: false, steps: false, inView: false, hscroll: false };
      for (const el of [pn, ...pn.querySelectorAll("*")]) {
        const s = getComputedStyle(el),
          l = parseFloat(s.borderLeftWidth) || 0,
          o = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth].map(x => parseFloat(x) || 0);
        if (
          l > 0 &&
          (o.some(x => x !== l) || s.borderLeftColor !== s.borderRightColor || s.borderLeftColor !== s.borderTopColor)
        )
          bad.push(el.className || el.tagName);
        /* an inset shadow with a horizontal offset draws a side edge; the kit's top highlight (x offset 0) does not */
        for (const part of s.boxShadow === "none" ? [] : s.boxShadow.split(/,(?![^(]*\))/))
          if (/inset/.test(part)) {
            const nums = (part.replace(/rgba?\([^)]*\)/, "").match(/-?[\d.]+px/g) || []).map(parseFloat);
            if (nums[0]) bad.push("inset-x " + (el.className || el.tagName));
          }
      }
      const t = pn.innerText,
        rc = pn.getBoundingClientRect(),
        se = document.scrollingElement;
      return {
        bad,
        smp: !!pn.querySelector("[data-bw-smp]"),
        dash: /—/.test(t),
        steps: /(^|\s)(1|2|3)[.)]\s|step 1|step 2|①/i.test(t),
        inView: rc.top >= 0 && rc.bottom <= innerHeight && rc.right <= innerWidth,
        hscroll: se.scrollWidth > innerWidth
      };
    });
    say(
      r.bad.length === 0,
      `W7 ${vp.width}x${vp.height} ${who.id}: no box with a coloured or thicker left edge`,
      r.bad.slice(0, 4)
    );
    say(
      r.smp && !r.dash && !r.steps,
      `W7 ${vp.width}x${vp.height} ${who.id}: sample marked, no em dash, no numbered progression`,
      { smp: r.smp, dash: r.dash, steps: r.steps }
    );
    say(
      r.inView && !r.hscroll,
      `W2/W7 ${vp.width}x${vp.height} ${who.id}: the panel sits inside the window, no page scroll sideways`,
      { inView: r.inView, hscroll: r.hscroll }
    );
  }
  await pg.close();
}
{
  const src = [
    "public/app/ui/crm-write.js",
    "public/app/ui/lane-crm-write.css",
    "server/app/routes/v3/crm-write.mjs",
    "server/app/routes/v3/crm-write.test.mjs"
  ].map(f => {
    try {
      return fs.readFileSync(path.join(APP, f), "utf8");
    } catch {
      return null;
    }
  });
  say(
    src.every(s => s !== null) && src.every(s => !/—/.test(s)),
    "W7 no em dash in the four new files",
    src.map(s => (s === null ? "missing" : /—/.test(s) ? "dash" : "ok"))
  );
}

console.log(`RESULT: ${ok} of ${all} steps OK`);
clearTimeout(kill);
await b.close();
process.exit(ok === all ? 0 : 1);
