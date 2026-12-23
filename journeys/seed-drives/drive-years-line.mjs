// "this is shit and not working". Rules proven here, at 1440x900 and 1280x800, real mode, every route answered in the page, invented data only:
// Y1/Y2 every control changes the range and the others follow: the two boxes typed in, the four steppers, both handles by mouse and by arrow keys;
// the lower value never passes the upper. Y3 no range: the two boxes empty and "Add a range", no slider; a range: "from [5] to [15] years",
// the slider on its own track of a fixed width, a "Clear" button; the note on its own line under the controls; nothing overlaps.
// Y4 no range stores no range: the need's first search carries no years. Y5 is a code finding (the search screen draws its own range: screen.ts).
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
const APP_BASE = process.env.APP_BASE || "http://localhost:5283/app/ui/index.html";
const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/newneed-keywords.json", import.meta.url), "utf8"));
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const OUT = process.env.YR_OUT || "",
  SIZES = (process.env.YR_SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number));
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600)));
};
const shot = async (p, name) => {
  if (!OUT) return;
  await p.evaluate(() => {
    const r = document.querySelector('[data-s-row="years"]');
    if (r) r.scrollIntoView({ block: "center" });
  });
  await p.waitForTimeout(250);
  await p.screenshot({ path: path.join(OUT, name + ".png") });
};
const READ = years => ({
  title: null,
  criteria: [{ name: "Invented crane licence", type: "hard", weight: 3, assess: "Stated in the need" }],
  search: { ...FX.search, years }
});
async function open([w, h], st) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(5000);
  const errs = [];
  st.store = st.store || {};
  p.on("pageerror", x => errs.push(String(x.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    r => {
      const q = r.request(),
        pa = new URL(q.url()).pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm") return J(200, { mode: "real", available: true, reason: null });
      if (pa === "/api/v3/copy/clients")
        return J(200, {
          mode: "real",
          available: true,
          total: 1,
          offset: 0,
          limit: 50,
          clients: [
            {
              id: "company:1",
              crmNumber: "1",
              name: "Invented Fennimoor Ltd",
              state: { code: 1, label: "Prospect" },
              town: "Ghent",
              sector: null,
              domain: null,
              owner: null,
              contacts: 0,
              needs: 0,
              openNeeds: 0,
              proposals: 0,
              lastContact: null,
              removedAt: null,
              lastContactType: null,
              sent: 0,
              accepted: 0,
              placedNow: 0,
              relationship: null,
              logo: null
            }
          ]
        });
      if (pa === "/api/v3/copy/requests")
        return J(200, { mode: "real", available: true, total: 0, offset: 0, limit: 20, tookMs: 1, requests: [] });
      if (pa.startsWith("/api/v3/crm/")) return J(200, { mode: "real", available: false, reason: "not in this test" });
      if (pa === "/api/v3/ai/read-need") return J(200, READ(st.years));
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
          return J(200, { ok: true, at: "t" + Object.keys(st.store).length });
        }
        return key in st.store
          ? J(200, { value: st.store[key], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document under this key" } });
      }
      return J(503, { error: { code: "unavailable", message: "the service is not reached in this test" } });
    }
  );
  await p.goto(APP_BASE + "?view=o01-newneed&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1500);
  const c = await p.locator(".o01nn-cl[data-s-client]").count();
  if (c) await p.click(".o01nn-cl[data-s-client] >> nth=0");
  else await p.click("[data-s-pool]");
  await p.waitForTimeout(300);
  await p.click("[data-s-next]");
  await p.waitForTimeout(450);
  if (await p.locator('[data-s-tab="paste"]').count()) {
    await p.click('[data-s-tab="paste"]');
    await p.waitForTimeout(250);
  }
  await p.fill("[data-s-title]", "Invented HR systems lead");
  await p.fill("[data-s-jd]", FX.jd);
  await p.waitForTimeout(300);
  await p.click("[data-s-next]");
  await p.waitForTimeout(1800);
  await p.click('[data-s-smore][aria-expanded="false"]').catch(() => {});
  await p.waitForTimeout(600);
  await p
    .locator('[data-s-row="years"]')
    .scrollIntoViewIfNeeded()
    .catch(() => {});
  await p.waitForTimeout(200);
  p.errs = errs;
  return p;
}
/* the line as drawn: values (an input's value or a text), controls, rectangles of its parts, overlaps */
const line = p =>
  p.evaluate(() => {
    const r = document.querySelector('[data-s-row="years"]');
    if (!r) return null;
    const v = r.querySelector(".v"),
      val = s => {
        const e = r.querySelector(s);
        return e ? Number(e.value != null && e.tagName === "INPUT" ? e.value : e.textContent) : null;
      };
    const box = e => {
      const q = e.getBoundingClientRect();
      return {
        x: Math.round(q.left),
        y: Math.round(q.top),
        r: Math.round(q.right),
        b: Math.round(q.bottom),
        w: Math.round(q.width)
      };
    };
    const parts = [
      ...v.querySelectorAll(
        ".o01nn-st, .o01nn-ys, .o01nn-trk, .o01nn-ysl, [data-s-yclr], [data-s-yset], .o01nn-yany, .o01nn-nonejd, .o01nn-q, .o01nn-ynote"
      )
    ]
      .filter(e => e.getClientRects().length)
      .map(e => ({ k: e.className || e.tagName, ...box(e) }));
    const over = [];
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++) {
        const a = parts[i],
          c = parts[j];
        if (a.x < c.r - 1 && c.x < a.r - 1 && a.y < c.b - 1 && c.y < a.b - 1) over.push(a.k + " x " + c.k);
      }
    const hs = [...r.querySelectorAll("[data-s-yh], .o01nn-trk i")],
      hb = hs.map(h => {
        if (h.tagName !== "INPUT") return box(h);
        const q = h.getBoundingClientRect(),
          f = (Number(h.value) - Number(h.min)) / (Number(h.max) - Number(h.min)),
          cx = q.left + 8 + (q.width - 16) * f,
          cy = q.top + q.height / 2;
        return { x: Math.round(cx - 8), y: Math.round(cy - 8), r: Math.round(cx + 8), b: Math.round(cy + 8), w: 16 };
      }) /* a native range input: its thumb, 16 px, from its value */,
      tr = r.querySelector(".o01nn-ysl, .o01nn-trk"),
      note = r.querySelector(".o01nn-ynote, .o01nn-nonejd, .o01nn-q"),
      ctl = r.querySelector(".o01nn-yctl, .o01nn-rng");
    const textNodes = [...v.querySelectorAll(".o01nn-nonejd, .o01nn-q, .o01nn-ynote")].filter(
      e => e.getClientRects().length
    );
    const hitText = hb.some(h =>
      textNodes.some(t => {
        const q = t.getBoundingClientRect();
        return h.x < q.right && q.left < h.r && h.y < q.bottom && q.top < h.b;
      })
    );
    return {
      min: val("[data-s-ymin]"),
      max: val("[data-s-ymax]"),
      inputs: r.querySelectorAll("input[data-s-ymin], input[data-s-ymax]").length,
      handles: hs.length,
      focusable: hs.filter(h => h.tabIndex >= 0).length,
      text: v.innerText.replace(/\s+/g, " ").trim(),
      any: !!r.querySelector(".o01nn-yany"),
      set: !!r.querySelector("[data-s-yset]"),
      clear: !!r.querySelector("[data-s-yclr]"),
      slider: !!tr,
      trackW: tr ? box(tr).w : null,
      noteBelow: note && ctl ? note.getBoundingClientRect().top >= ctl.getBoundingClientRect().bottom - 1 : null,
      over,
      hitText,
      hb
    };
  });
const drag = async (p, i, dx) => {
  const L = await line(p);
  const h = L && L.hb[i];
  if (!h) return false;
  const cx = (h.x + h.r) / 2,
    cy = (h.y + h.b) / 2;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + dx / 2, cy, { steps: 4 });
  await p.mouse.move(cx + dx, cy, { steps: 4 });
  await p.mouse.up();
  await p.waitForTimeout(350);
  return true;
};
const key = async (p, i, k) => {
  const ok = await p.evaluate(i => {
    const h = [...document.querySelectorAll('[data-s-row="years"] [data-s-yh], [data-s-row="years"] .o01nn-trk i')][i];
    if (!h) return false;
    h.focus();
    return document.activeElement === h;
  }, i);
  if (ok) {
    await p.keyboard.press(k);
    await p.waitForTimeout(350);
  }
  return ok;
};
const typeIn = async (p, which, v) => {
  const s = `[data-s-row="years"] input[data-s-y${which}]`;
  if (!(await p.locator(s).count())) return false;
  await p.fill(s, String(v));
  await p.press(s, "Enter");
  await p.waitForTimeout(400);
  return true;
};
const step = async (p, sel) => {
  const ok = await p.locator(`[data-s-row="years"] [data-s-yr="${sel}"]`).count();
  if (ok) {
    await p.click(`[data-s-row="years"] [data-s-yr="${sel}"]`);
    await p.waitForTimeout(350);
  }
  return !!ok;
};
const toRange = async p => {
  const L = await line(p);
  if (L && L.set) {
    await p.click('[data-s-row="years"] [data-s-yset]');
    await p.waitForTimeout(500);
  }
};
for (const sz of SIZES) {
  const W = sz[0];
  /* a range from the job text (5 to 15): every control */
  try {
    const st = { years: { min: 5, max: 15, from: "At least 5 years" } },
      p = await open(sz, st);
    const L0 = await line(p);
    await shot(p, `years-range-${W}`);
    say(
      !!L0 && L0.min === 5 && L0.max === 15,
      `Y2 at ${W}: the line shows the range of the job text, 5 to 15`,
      L0 && { min: L0.min, max: L0.max, text: L0.text }
    );
    say(
      !!L0 &&
        /\bfrom\b/i.test(L0.text) &&
        /\bto\b/.test(L0.text) &&
        /years/.test(L0.text) &&
        L0.inputs === 2 &&
        L0.slider &&
        L0.clear,
      `Y3 at ${W}: with a range, "from [5] to [15] years" as two boxes, the slider, a Clear button`,
      L0 && { text: L0.text, inputs: L0.inputs, slider: L0.slider, clear: L0.clear }
    );
    say(
      !!L0 && L0.over.length === 0 && !L0.hitText && L0.noteBelow === true && L0.trackW === 168,
      `Y3 at ${W}: nothing overlaps, no handle on a text, the note on its own line under the controls, the slider on a track of a fixed 168 px`,
      L0 && { over: L0.over, hitText: L0.hitText, noteBelow: L0.noteBelow, trackW: L0.trackW }
    );
    let t = await typeIn(p, "min", 7),
      L = await line(p);
    say(t && L.min === 7 && L.max === 15, `Y2 at ${W}: typing 7 in the first box sets the lower value`, {
      typed: t,
      min: L.min,
      max: L.max
    });
    t = await typeIn(p, "max", 12);
    L = await line(p);
    say(t && L.min === 7 && L.max === 12, `Y2 at ${W}: typing 12 in the second box sets the upper value`, {
      typed: t,
      min: L.min,
      max: L.max
    });
    t = await typeIn(p, "min", 20);
    L = await line(p);
    say(t && L.min <= L.max && L.max === 12, `Y2 at ${W}: typing 20 in the first box never passes the upper value`, {
      typed: t,
      min: L.min,
      max: L.max
    });
    const b0 = await line(p);
    let s = await step(p, "min|-1");
    L = await line(p);
    say(s && L.min === b0.min - 1, `Y2 at ${W}: the lower minus lowers it by one`, { before: b0.min, after: L.min });
    s = await step(p, "min|1");
    L = await line(p);
    say(s && L.min === b0.min, `Y2 at ${W}: the lower plus raises it by one`, { after: L.min });
    s = await step(p, "max|1");
    L = await line(p);
    say(s && L.max === b0.max + 1, `Y2 at ${W}: the upper plus raises it by one`, { before: b0.max, after: L.max });
    s = await step(p, "max|-1");
    L = await line(p);
    say(s && L.max === b0.max, `Y2 at ${W}: the upper minus lowers it by one`, { after: L.max });
    const b1 = await line(p);
    let d = await drag(p, 0, -40);
    L = await line(p);
    say(
      d && L.min < b1.min && L.max === b1.max,
      `Y2 at ${W}: the left handle dragged by mouse lowers the lower value; the boxes follow`,
      { before: [b1.min, b1.max], after: [L.min, L.max] }
    );
    const b2 = await line(p);
    d = await drag(p, 1, 40);
    L = await line(p);
    say(
      d && L.max > b2.max && L.min === b2.min,
      `Y2 at ${W}: the right handle dragged by mouse raises the upper value; the boxes follow`,
      { before: [b2.min, b2.max], after: [L.min, L.max] }
    );
    const b3 = await line(p);
    let k = await key(p, 0, "ArrowRight");
    L = await line(p);
    say(k && L.min === b3.min + 1, `Y2 at ${W}: the left handle takes the arrow keys`, {
      focused: k,
      before: b3.min,
      after: L.min
    });
    const b4 = await line(p);
    k = await key(p, 1, "ArrowLeft");
    L = await line(p);
    say(k && L.max === b4.max - 1, `Y2 at ${W}: the right handle takes the arrow keys`, {
      focused: k,
      before: b4.max,
      after: L.max
    });
    const b5 = await line(p);
    d = await drag(p, 0, 400);
    L = await line(p);
    say(
      d && b5.min < b5.max && L.min === L.max && L.max === b5.max,
      `Y2 at ${W}: the left handle dragged past the right one stops at the upper value`,
      { before: [b5.min, b5.max], after: [L.min, L.max] }
    );
    say(p.errs.length === 0, `Y2 at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `Y2 at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 220));
  }
  /* no range in the job text: empty boxes; Add a range, Clear; Create stores no range */
  try {
    const st = { years: null },
      p = await open(sz, st);
    const L0 = await line(p);
    await shot(p, `years-any-${W}`);
    say(
      !!L0 &&
        L0.set &&
        /Add a range/.test(L0.text) &&
        L0.inputs === 2 &&
        !L0.min &&
        !L0.max &&
        !L0.slider &&
        !L0.clear &&
        L0.handles === 0 &&
        !/\b30\b/.test(L0.text),
      `Y3 at ${W}: no range: the two boxes empty and "Add a range"; no slider, no Clear, no 0 to 30`,
      L0 && { text: L0.text, any: L0.any, set: L0.set, inputs: L0.inputs, slider: L0.slider }
    );
    await toRange(p);
    const L1 = await line(p);
    await shot(p, `years-set-${W}`);
    say(
      !!L1 && L1.inputs === 2 && L1.slider && L1.clear && L1.over.length === 0 && L1.noteBelow === true,
      `Y3 at ${W}: "Set a range" opens the boxes and the slider, nothing overlaps`,
      L1 && { text: L1.text, over: L1.over, noteBelow: L1.noteBelow }
    );
    await p.click('[data-s-row="years"] [data-s-yclr]', { timeout: 1500 }).catch(() => {});
    await p.waitForTimeout(500);
    const L2 = await line(p);
    say(
      !!L2 && L2.set && !L2.clear && !L2.slider && !L2.min && !L2.max,
      `Y3 at ${W}: "Clear" goes back to no range (empty boxes, "Add a range")`,
      L2 && { text: L2.text }
    );
    for (let i = 0; i < 6 && !(st.store["x.searches"] && (st.store["x.searches"].d || []).length); i++) {
      await p.click("[data-s-next]", { timeout: 2000 }).catch(() => {});
      await p.waitForTimeout(900);
    } /* criteria, calibration, schedule, first search: the need and its search are stored on the way */
    const d = (st.store["x.searches"] && st.store["x.searches"].d) || [],
      it = d[d.length - 1] || {};
    say(
      !!it.name && !(it.fields && it.fields.years) && !(it.search && it.search.years),
      `Y4 at ${W}: no range stores no range: the need's first search carries no years`,
      {
        name: it.name,
        fieldsYears: it.fields && it.fields.years,
        searchYears: it.search && it.search.years,
        stored: Object.keys(st.store),
        step: await p.evaluate(() => (document.querySelector("#view .scr .o01nn") || {}).dataset?.step)
      }
    );
    say(p.errs.length === 0, `Y3, Y4 at ${W}: no page error`, p.errs);
    await p.close();
  } catch (e) {
    say(false, `Y3, Y4 at ${W}: ran to its end`, String(e).split("\n")[0].slice(0, 220));
  }
  /* the widths of the slider track: the same at both sizes (fixed width) */
}
await b.close();
clearTimeout(kill);
console.log(`RESULT: ${n - bad} of ${n} steps OK; ${bad} bad`);
process.exit(bad ? 1 : 0);
