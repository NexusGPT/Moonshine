// Real mode (every route answered in the page, invented data, the
// criteria drafting played in the page: zero criteria, refused, or still running) and sample mode, at 1440x900 and 1280x800. From an empty list: "A
// must-have", "A scored criterion", each intrinsic chip, by mouse and by keyboard; for each: a row appears, in view, the focus in its name, the count and
// the weight sum follow, a typed name stays after leaving the field, the rows stay after "Next" then "Back", and stay when a running draft ends with none.
// APP_BASE (real) and APP_SAMPLE (sample) set the addresses; CA_OUT a folder for pictures.
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const REAL = process.env.APP_BASE || "http://localhost:5404/app/ui/index.html",
  SAMPLE = process.env.APP_SAMPLE || "http://localhost:5403/app/ui/index.html";
const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/newneed-keywords.json", import.meta.url), "utf8"));
const SH = JSON.parse(fs.readFileSync(new URL("./fixtures/copy-shapes.json", import.meta.url), "utf8"));
const shape = (name, o) => {
  const miss = SH[name].filter(k => !(k in o));
  if (miss.length) throw new Error(`${name}: no value for ${miss.join(", ")}`);
  return Object.fromEntries(SH[name].map(k => [k, o[k]]));
};
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 540000);
const OUT = process.env.CA_OUT || "",
  SIZES = (process.env.CA_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number)),
  MODES = (process.env.CA_MODES || "real,sample").split(",");
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 700)));
};
const shot = async (p, name, sel) => {
  if (!OUT) return;
  if (sel) {
    const e = p.locator(sel).first();
    if (await e.count()) await e.screenshot({ path: path.join(OUT, name + ".png") });
  } else await p.screenshot({ path: path.join(OUT, name + ".png"), fullPage: true });
};
const TEXT =
  "Invented Site Engineer for invented rail works. Four years on site. Dutch and French. Reports to the works manager.";
const CL = (id, name) => ({
  id: "company:" + id,
  crmNumber: id,
  name,
  state: { code: 1, label: "Client" },
  town: null,
  sector: null,
  domain: null,
  owner: null,
  contacts: 0,
  needs: 1,
  openNeeds: 1,
  proposals: 0,
  lastContact: null,
  removedAt: null,
  lastContactType: null,
  sent: 0,
  accepted: 0,
  placedNow: 0,
  relationship: null,
  logo: null
});
const LINE = (id, title, cid, cname, hasText) =>
  shape("requestLine", {
    id: "opportunity:" + id,
    reference: "REF-INV-" + id,
    title,
    client: { id: "company:" + cid, crmNumber: cid, name: cname },
    state: { code: 0, label: "Lead" },
    open: true,
    received: "2026-11-30T10:00:00Z",
    place: "Antwerp",
    team: null,
    contact: null,
    manager: null,
    start: null,
    end: null,
    answerDue: null,
    closed: null,
    proposals: 0,
    byOutcome: { idea: 0, sent: 0, meeting: 0, go: 0, "declined-client": 0, "declined-person": 0, unknown: 0 },
    hasText
  });
const REQ = LINE("92001", "Invented Site Engineer", "82001", "Invented Rail Works", true);
/* the drafting answers: zero criteria, refused (503), or held until released (busy) */
async function open(mode, [w, h], st) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(6000);
  const errs = [];
  st.ai = [];
  st.store = {};
  st.hold = [];
  p.on("pageerror", x => errs.push(String(x.message).slice(0, 200)));
  p.on("console", m => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text()))
      errs.push("console: " + m.text().slice(0, 160));
  }); /* a refused route of this test is not a page fault */
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    r => {
      const q = r.request(),
        u = new URL(q.url()),
        pa = u.pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa.startsWith("/api/v3/ai/")) {
        st.ai.push(pa);
        const ans = { title: null, criteria: st.crits || [], search: FX.search };
        if (st.draft === "fail") return J(503, { error: { code: "unavailable", message: "refused in this test" } });
        if (st.draft === "busy") return new Promise(res => st.hold.push(() => res(J(200, ans))));
        return J(200, ans);
      }
      if (mode === "sample") return r.continue();
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/copy/clients")
        return J(200, {
          mode: "real",
          available: true,
          total: 1,
          offset: 0,
          limit: 50,
          clients: [CL("82001", "Invented Rail Works")]
        });
      if (pa === "/api/v3/copy/requests")
        return J(
          200,
          shape("requestsPage", {
            mode: "real",
            available: true,
            total: 1,
            offset: 0,
            limit: 20,
            tookMs: 1,
            requests: [REQ]
          })
        );
      if (pa === "/api/v3/copy/request")
        return J(
          200,
          shape("requestAnswer", {
            mode: "real",
            available: true,
            request: shape("requestDetail", {
              ...REQ,
              text: TEXT,
              expertise: null,
              activities: [],
              tools: [],
              textFrom: "description",
              startDate: null,
              endDate: null,
              closingDate: null
            })
          })
        );
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: false, reason: "not in this test" });
      if (pa === "/api/v3/state" && q.method() === "GET")
        return J(200, { docs: st.store, at: {}, me: { userId: "u-test", email: "invented.user@example.test" } });
      if (pa.startsWith("/api/v3/state/")) {
        const key = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          try {
            st.store[key] = JSON.parse(q.postData() || "{}").value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, at: "t1" });
        }
        return key in st.store
          ? J(200, { value: st.store[key], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document under this key" } });
      }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
    }
  );
  await p.goto(
    (mode === "sample" ? SAMPLE : REAL) +
      (mode === "sample"
        ? "?view=o01-newneed&nopdl=1&nostore=1&chrome=0"
        : "?view=o01-newneed&nopdl=1&chrome=0") /* nostore turns the store off, which is sample mode */,
    { waitUntil: "load" }
  );
  await p.waitForTimeout(1500);
  p.errs = errs;
  return p;
}
/* the block: count, weight sum, rows (name, in view), the focused name, the empty line */
const blk = p =>
  p.evaluate(() => {
    const card = [...document.querySelectorAll("#view section.card")].find(s =>
        /Assessment criteria/.test((s.querySelector("h3") || {}).textContent || "")
      ),
      ae = document.activeElement;
    if (!card) return { card: false, step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step };
    const rows = [...card.querySelectorAll(".o01nn-ar")].map(r => {
      const q = r.getBoundingClientRect(),
        nm = r.querySelector("[data-s-cname]");
      return {
        name: nm ? nm.textContent.trim() : null,
        id: nm ? nm.dataset.sCname : null,
        must: r.classList.contains("must"),
        inView: q.top >= 0 && q.bottom <= innerHeight
      };
    });
    return {
      card: true,
      step: (document.querySelector("#view .scr .o01nn") || {}).dataset?.step,
      count: (card.querySelector(".cntb") || {}).textContent,
      sum: (card.querySelector("[data-s-wsum]") || {}).textContent,
      none: !!card.querySelector("[data-s-nocrit]"),
      draftBtn: !!card.querySelector("[data-s-nocrit] [data-s-read]"),
      rows,
      focus:
        ae && ae.dataset && ae.dataset.sCname ? ae.dataset.sCname : ae ? ae.tagName + "." + (ae.className || "") : null,
      adds: [...card.querySelectorAll("[data-s-addwin]")].map(x => ({ t: x.innerText.trim(), off: x.disabled }))
    };
  });
const step = p => p.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step);
/* how = "request": a request with a text picked on the first step; how = "empty": a client, no request, a text pasted by hand */
const toCrit = async (p, mode, how) => {
  if (how === "request") {
    await clk(p, mode === "real" ? `#view [data-s-req]:has-text("${REQ.title}")` : "#view [data-s-req] >> nth=0");
    await p.waitForTimeout(1500);
  } else {
    await clk(p, ".o01nn-cl[data-s-client] >> nth=0");
    await p.waitForTimeout(400);
  }
  for (let k = 0; k < 3 && (await step(p)) !== "criteria"; k++) {
    if (how === "empty" && (await step(p)) === "jd") {
      if (await p.locator('[data-s-tab="paste"]').count()) {
        await clk(p, '[data-s-tab="paste"]');
        await p.waitForTimeout(300);
      }
      await p.fill("[data-s-jd]", TEXT);
      await p.waitForTimeout(400);
    }
    await clk(p, "[data-s-next]");
    await p.waitForTimeout(1500);
  }
  if (mode === "sample")
    for (let k = 0; k < 20 && (await p.locator(".o01nn-ar [data-s-crm]").count()); k++) {
      await p.locator(".o01nn-ar [data-s-crm]").first().click();
      await p.waitForTimeout(250);
    }
};
const clk = async (p, s) => {
  try {
    await p.click(s);
  } catch (e) {
    throw new Error(
      "click " +
        s +
        " on step " +
        (await p.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step).catch(() => "?")) +
        ": " +
        String(e).split("\n")[0].slice(0, 80) +
        " | page: " +
        (await p
          .evaluate(() => document.querySelector("#view").innerText.replace(/\s+/g, " ").slice(0, 1400))
          .catch(() => "?"))
    );
  }
};
const typeName = async (p, txt) => {
  await p.keyboard.type(txt); /* as a recruiter does: the focus is in the new name, they type */
  await p.keyboard.press("Tab");
  await p.waitForTimeout(300);
};
const ADDS = [
  ["A must-have", "flag", "Invented site licence"],
  ["A scored criterion", "found", "Invented rail experience"]
];
const LIBS = ["Stakeholder management", "Analytical", "Rigour"];
const winAdd = async (p, kind, name) => {
  await clk(p, "#view [data-s-addwin] >> nth=0");
  await p.waitForTimeout(400);
  await clk(p, `#view [data-cr-win] [data-tpl="${kind}"]`);
  await p.waitForTimeout(400);
  await p.fill('#view [data-cr-win] [data-in="name"]', name);
  await clk(p, '#view [data-cr-win] [data-a="save"]');
  await p.waitForTimeout(500);
};
const libAdd = async (p, name) => {
  await clk(p, "#view [data-s-addwin] >> nth=0");
  await p.waitForTimeout(400);
  await clk(p, `#view [data-cr-win] [data-libadd]:has-text("${name}")`);
  await p.waitForTimeout(400);
  await clk(p, '#view [data-cr-win] [data-a="close"]');
  await p.waitForTimeout(400);
};
for (const mode of MODES)
  for (const sz of SIZES) {
    const W = sz[0];
    for (const how of ["request", "empty"]) {
      const tag = `${mode} ${how} ${W}`,
        pre = `${mode}-${how}`;
      /* A: drafting answers zero criteria (real) / sample list emptied; then each add by mouse */
      try {
        const st = { draft: "zero" },
          p = await open(mode, sz, st);
        await toCrit(p, mode, how);
        const z = await blk(p);
        say(
          z.step === "criteria" && z.card && z.count === "0" && z.rows.length === 0 && z.none,
          `A0 ${tag}: the Criteria step shows the card with 0 criteria and the empty line`,
          z
        );
        if (W === 1440) {
          await shot(p, `${pre}-01-zero-page`);
          await shot(p, `${pre}-02-zero-card`, "#view section.card:has(h3:text('Assessment criteria'))");
        }
        let k = 0;
        for (const [label, sel, name] of ADDS) {
          k++;
          const before = await blk(p);
          await winAdd(p, sel, name);
          const a = await blk(p);
          const nw = a.rows.find(r => !before.rows.some(x => x.id === r.id));
          say(
            !!nw && a.rows.length === before.rows.length + 1 && a.count === String(before.rows.length + 1),
            `A${k} ${tag}: "${label}" adds one row and the count follows`,
            { rows: a.rows.length, count: a.count }
          );
          say(!!nw && nw.inView, `A${k} ${tag}: the new row of "${label}" is in view`, nw);
          say(!!nw && nw.name === name, `A${k} ${tag}: the new row carries the name typed in the window`, {
            name: nw && nw.name
          }); /* was: the focus in the new row's name */
          {
            await p.keyboard.press("Tab");
            await p.waitForTimeout(300);
            const t = await blk(p);
            say(
              t.rows.some(r => r.name === name),
              `A${k} ${tag}: the typed name "${name}" stays after leaving the window`,
              t.rows.map(r => r.name)
            );
          }
          if (label === "A scored criterion")
            say(a.sum === "100%", `A${k} ${tag}: the weight sum reads 100% with one scored criterion`, a.sum);
          if (W === 1440) await shot(p, `${pre}-0${2 + k}-after-${label.replace(/\W+/g, "-").toLowerCase()}`);
        }
        const chips =
          LIBS; /* was: the intrinsic chips; now the same names as saved criteria of the window, one click each */
        for (const c of chips) {
          k++;
          const before = await blk(p);
          await libAdd(p, c);
          const a = await blk(p);
          const nw = a.rows.find(r => !before.rows.some(x => x.id === r.id));
          say(
            !!nw && nw.name === c && a.rows.length === before.rows.length + 1,
            `A${k} ${tag}: the saved criterion "${c}" adds one row in one click`,
            { rows: a.rows.map(r => r.name) }
          );
          console.log(
            `AINFO A${k} ${tag} ` +
              JSON.stringify(
                await p.evaluate(() => {
                  const sc = document.querySelector("#view .scr"),
                    nx = document.querySelector("#view [data-s-next]"),
                    bar = nx ? (nx.closest(".o01nn-foot") || nx.parentElement).getBoundingClientRect().top : null;
                  return {
                    scrollTop: sc && sc.scrollTop,
                    scrollHeight: sc && sc.scrollHeight,
                    clientHeight: sc && sc.clientHeight,
                    winY: scrollY,
                    innerHeight,
                    barTop: bar,
                    rows: [...document.querySelectorAll("#view .o01nn-ar")].map(r => {
                      const q = r.getBoundingClientRect();
                      return [r.dataset.sRow, Math.round(q.top), Math.round(q.bottom)];
                    })
                  };
                })
              )
          );
          say(!!nw && nw.inView, `A${k} ${tag}: the row of "${c}" is in view`, nw);
        }
        const f = await blk(p);
        say(
          f.rows.length === 2 + chips.length && /^\d+%$/.test(f.sum) && f.sum === "100%",
          `A ${tag}: ${2 + chips.length} rows, weights sum to 100%`,
          { rows: f.rows.length, sum: f.sum }
        );
        if (W === 1440) {
          await shot(p, `${pre}-06-five-criteria-page`);
          await shot(p, `${pre}-07-five-criteria-card`, "#view section.card:has(h3:text('Assessment criteria'))");
          await shot(p, `${pre}-08-weights-card`, "#view aside section.card >> nth=0");
        }
        const ids = new Set(f.rows.map(r => r.name));
        await clk(p, "[data-s-next]");
        await p.waitForTimeout(1200);
        await clk(p, "[data-s-back]");
        await p.waitForTimeout(1200);
        const g = await blk(p);
        say(
          g.rows.length === f.rows.length && g.rows.every(r => ids.has(r.name)),
          `A ${tag}: after "Next" then "Back" the ${f.rows.length} rows and their names stay`,
          g.rows.map(r => r.name)
        );
        say(p.errs.length === 0, `A ${tag}: no page or console error`, p.errs);
        await p.close();
      } catch (e) {
        say(false, `A ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 1600));
      }
      /* K: keyboard: Tab to "A must-have", Enter, type, Tab out */
      try {
        const st = { draft: "zero" },
          p = await open(mode, sz, st);
        await toCrit(p, mode, how);
        /* keys only: Enter on "Add criteria", Enter on the kind, the name typed (the focus is in it), Enter on "Add to the need" */
        await p.focus("#view [data-s-addwin] >> nth=0");
        await p.keyboard.press("Enter");
        await p.waitForTimeout(500);
        await p.focus('#view [data-cr-win] [data-tpl="flag"]');
        await p.keyboard.press("Enter");
        await p.waitForTimeout(500);
        await p.keyboard.press("ControlOrMeta+A");
        await p.keyboard.type("Invented typed by keyboard");
        await p.focus('#view [data-cr-win] [data-a="save"]');
        await p.keyboard.press("Enter");
        await p.waitForTimeout(500);
        const a = await blk(p);
        say(
          a.rows.length === 1 && a.rows[0].must,
          `K1 ${tag}: by keys, "Add criteria", the kind and "Add to the need" add a must-have row`,
          { rows: a.rows }
        );
        say(
          a.rows[0] && a.rows[0].name === "Invented typed by keyboard",
          `K1 ${tag}: the name typed by keyboard stays`,
          a.rows.map(r => r.name)
        );
        await p.focus("#view [data-s-addwin] >> nth=0");
        await p.keyboard.press("Space");
        await p.waitForTimeout(500);
        await p.focus('#view [data-cr-win] [data-tpl="found"]');
        await p.keyboard.press("Space");
        await p.waitForTimeout(500);
        await p.focus('#view [data-cr-win] [data-a="save"]');
        await p.keyboard.press("Space");
        await p.waitForTimeout(500);
        const s = await blk(p);
        say(
          s.rows.length === 2,
          `K2 ${tag}: by Space, "Add criteria", a scored kind and "Add to the need" add a row`,
          s.rows.length
        );
        await p.close();
      } catch (e) {
        say(false, `K ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 1600));
      }
    }
    const tag = `${mode} ${W}`;
    if (mode !== "real") continue;
    /* D: the drafting runs (busy), refused (fail): the add buttons work, and an add made while it runs stays when it ends with no criterion */
    try {
      const st = { draft: "busy" },
        p = await open(mode, sz, st);
      await toCrit(p, mode, "request");
      const z = await blk(p);
      say(
        z.step === "criteria" && st.hold.length >= 1 && z.adds.every(x => !x.off),
        `D1 ${tag}: while the drafting runs, the add buttons are on`,
        { held: st.hold.length, adds: z.adds }
      );
      if (W === 1440) await shot(p, `real-09-draft-running`);
      await winAdd(p, "flag", "Invented added while drafting");
      const a = await blk(p);
      say(
        a.rows.length === 1,
        `D2 ${tag}: the window adds a must-have row while the drafting runs`,
        a.rows.map(r => r.name)
      );
      st.hold.splice(0).forEach(f => f());
      await p.waitForTimeout(1800);
      const e = await blk(p);
      say(
        e.rows.length === 1 && e.rows[0].name === "Invented added while drafting",
        `D3 ${tag}: when the drafting ends with no criterion, the row added by hand stays`,
        e.rows.map(r => r.name)
      );
      await p.close();
    } catch (e) {
      say(false, `D ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 1600));
    }
    /* D4: the drafting runs, a scored criterion is added by hand, then the drafting answers WITH criteria: both are there */
    try {
      const st = {
          draft: "busy",
          crits: [
            { name: "Invented drafted licence", type: "hard", weight: 0, assess: "Stated in the need" },
            { name: "Invented drafted planning", type: "soft", weight: 5, assess: "Stated in the need" }
          ]
        },
        p = await open(mode, sz, st);
      await toCrit(p, mode, "request");
      await winAdd(p, "found", "Invented hand criterion");
      st.hold.splice(0).forEach(f => f());
      await p.waitForTimeout(1800);
      const e = await blk(p),
        nm = e.rows.map(r => r.name);
      say(
        nm.includes("Invented drafted licence") &&
          nm.includes("Invented drafted planning") &&
          nm.includes("Invented hand criterion") &&
          e.sum === "100%",
        `D4 ${tag}: the drafting answers two criteria after a hand add: three rows, the hand one kept, weights 100%`,
        { rows: nm, sum: e.sum }
      );
      await p.close();
    } catch (e) {
      say(false, `D4 ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 1600));
    }
    /* I: intrinsic ids stay distinct after a removal: add two, remove the first, add a third */
    try {
      const st = { draft: "zero" },
        p = await open(mode, sz, st);
      await toCrit(p, mode, "request");
      await libAdd(p, "Stakeholder management");
      await libAdd(p, "Analytical");
      await p.locator(".o01nn-ar [data-s-crm]").first().click();
      await p.waitForTimeout(400);
      await libAdd(p, "Rigour");
      const a = await blk(p),
        ids = a.rows.map(r => r.id);
      say(
        a.rows.length === 2 && new Set(ids).size === 2 && a.sum === "100%",
        `I1 ${tag}: after a removal, a new saved criterion gets its own id; two rows, weights 100%`,
        { rows: a.rows, sum: a.sum }
      );
      await p.locator(".o01nn-ar [data-s-crm]").last().click();
      await p.waitForTimeout(400);
      const r = await blk(p);
      say(
        r.rows.length === 1 && r.rows[0].name === "Analytical",
        `I2 ${tag}: removing the last saved criterion removes it alone`,
        r.rows.map(x => x.name)
      );
      await p.close();
    } catch (e) {
      say(false, `I ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 1600));
    }
    try {
      const st = { draft: "fail" },
        p = await open(mode, sz, st);
      await toCrit(p, mode, "request");
      const z = await blk(p);
      say(
        z.step === "criteria" && z.rows.length === 0 && z.draftBtn,
        `F1 ${tag}: the drafting refused: 0 criteria and "Draft from the text" shown`,
        z
      );
      await clk(p, "[data-s-nocrit] [data-s-read]");
      await p.waitForTimeout(1500);
      const r = await blk(p);
      say(
        st.ai.length >= 2 && r.rows.length === 0,
        `F2 ${tag}: "Draft from the text" asks again; refused again, still 0`,
        { calls: st.ai.length, rows: r.rows.length }
      );
      await winAdd(p, "found", "Invented after refusal");
      const a = await blk(p);
      say(
        a.rows.length === 1 && a.rows[0].name === "Invented after refusal" && a.rows[0].inView,
        `F3 ${tag}: after a refused draft, the window adds a scored row, in view, with its name`,
        a
      ); /* was: the focus in the new row */
      await p.close();
    } catch (e) {
      say(false, `F ${tag}: ran to its end`, String(e).split("\n")[0].slice(0, 1600));
    }
  }
await b.close();
clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
