// The client page's tabs Teams, Contacts, Notes and Files (lane client-tabs-records, journey R48 step 2). APP_BASE sets the app address.
// node drive-client-records.mjs           walks the four tabs on the invented client at 1440x900 and 1280x800 (sample mode, nostore=1), then proves the saving
//                                         the way drive-need-doc.mjs does (the store routes faked in this process, a reload, the bytes read back from their pieces)
// BREAK=1 node drive-client-records.mjs   proves the test can fail: it asks for a wrong count of teams, of contacts and a refusal limit of 7 MB
// CAPS=<dir> node drive-client-records.mjs also writes the captures of the four tabs at both sizes into <dir> (built-s6 to built-s9, the drawing's numbers)
// MUTATE=<name> node drive-client-records.mjs   serves a broken copy of client-tabs-records.ts to the browser (the file on disk is never changed) to prove the checks go red:
//   limit (a 7 MB limit), addwrites ("Add" writes a note), owncopy (the "decides" mark kept in a private copy), noweightguard (weights shown for a team with no need),
//   nosave (a new note is not saved), netcall (a tab makes a call when it is drawn)
// Invented clients only. The record of "Northvale Grid" (teams, contacts, needs, proposals, notes) is answered by this process
// (fixtures/drive-client-records-northvale.mjs): through the page's sample copy in sample mode, on the copy routes in real mode.
// No outside address is called: the store routes are answered by this process.
import "./lib/env.mjs";
import { record, inSample } from "./fixtures/drive-client-records-northvale.mjs";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const APP_BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  REPO = path.resolve(HERE, "../..");
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const BREAK = process.env.BREAK === "1",
  CAPS = process.env.CAPS || "";
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 420000);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "clrec-"));
const SMALL = path.join(TMP, "frame-agreement.txt");
fs.writeFileSync(SMALL, "Frame agreement 2027, invented text.\n".repeat(20));
const MID = path.join(TMP, "rate-card.bin");
fs.writeFileSync(MID, crypto.randomBytes(1400000));
const SIX = path.join(TMP, "six-megabytes.bin");
fs.writeFileSync(SIX, Buffer.alloc(6 * 1024 * 1024, 7));
const sha = f => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const b = await chromium.launch({ headless: true });
const errs = [],
  reqs = [];
let bad = 0,
  n = 0;
const load = () => os.loadavg()[0].toFixed(1);
const SCOPE = "clrec" + (Date.now() % 100000),
  store = new Map(),
  puts = [],
  gets = [],
  REC = record("sample");
async function newPage(opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...opts }),
    pg = await ctx.newPage();
  await ctx.addInitScript(inSample, REC);
  pg.setDefaultTimeout(3000);
  pg.on("pageerror", e => errs.push("PAGEERROR " + String(e).slice(0, 200)));
  pg.on("console", m => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text()))
      errs.push("CONSOLE " + m.text().slice(0, 200));
  });
  pg.on("request", r => reqs.push(r.method() + " " + new globalThis.URL(r.url()).pathname));
  await mutate(pg);
  await pg.route(
    u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new globalThis.URL(u).pathname),
    r => r.abort()
  );
  return pg;
}
const MUT = {
  limit: [["MAXB = 5 * 1024 * 1024", "MAXB = 7 * 1024 * 1024"]],
  addwrites: [
    [
      "n.hidden = false;",
      'n.hidden = false; c.doc().notes.push({ id: "zz", who: "x", at: "2026-01-01", text: "t" }); c.saveDoc();'
    ]
  ],
  owncopy: [
    [
      "const d = c.doc(), id = el.dataset.cl2rDecide;",
      "const d = (window.__own = window.__own || { decides: {} }), id = el.dataset.cl2rDecide;"
    ]
  ],
  noweightguard: [
    [
      "teamCard(c, t, by.get(norm(t.name)), noWhen)",
      "teamCard(c, t, by.get(norm(t.name)) || [...by.values()][0], noWhen)"
    ]
  ],
  nosave: [["S.compose = false; c.saveDoc(); c.redraw();", "S.compose = false; c.redraw();"]],
  netcall: [["function teamsHtml(c) {", 'function teamsHtml(c) { fetch("/api/v3/ping").catch(() => {});']]
};
async function mutate(p) {
  const m = process.env.MUTATE;
  if (!m) return;
  if (!MUT[m]) {
    console.log("unknown MUTATE " + m);
    process.exit(2);
  }
  await p.route("**/client-tabs-records.ts*", async r => {
    const res = await r.fetch();
    let body = await res.text();
    for (const [a, c] of MUT[m]) {
      if (!body.includes(a)) {
        console.log("MUTATE: text not found: " + a.slice(0, 50));
        process.exit(2);
      }
      body = body.replace(a, c);
    }
    r.fulfill({ response: res, body });
  });
}
let pg = await newPage();
async function step(name, act, check) {
  n++;
  try {
    await act();
    await pg.waitForTimeout(280);
    const r = await check();
    const ok = r === true;
    if (!ok) bad++;
    console.log(
      (ok ? "OK  " : "BAD ") + String(n).padStart(3) + " " + name + (ok ? "" : " -> " + JSON.stringify(r).slice(0, 500))
    );
  } catch (e) {
    bad++;
    console.log("BAD " + String(n).padStart(3) + " " + name + " -> " + String(e).slice(0, 240).replace(/\n/g, " "));
  }
}
const U = q => APP_BASE + "?" + q + "&nostore=1&nopdl=1&chrome=0";
const US = q => APP_BASE + "?" + q + "&store=" + SCOPE + "&nopdl=1&chrome=0";
const CL = "Northvale%20Grid";
const settle = p =>
  p.waitForFunction(
    () => {
      const s = document.querySelector("#view .scr.v-o01-client");
      return !!s && !s.querySelector(".o01cl2-load");
    },
    null,
    { timeout: 5000 }
  );
const goTab = (p, t) =>
  p
    .evaluate(t => document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"]`).click(), t)
    .then(() => p.waitForTimeout(200));
const open = async (p, url, tab) => {
  await p.goto(url, { waitUntil: "load", timeout: 20000 });
  await settle(p).catch(() => {});
  if (tab) await goTab(p, tab);
  await p.waitForTimeout(250);
};
const rec = p => p.evaluate(async () => window.moonshine.O01COPY.client({ name: "Northvale Grid" }));
const vis = (p, sel) =>
  p.locator(sel).evaluateAll(
    es =>
      es.filter(e => {
        const r = e.getBoundingClientRect(),
          cs = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && cs.visibility !== "hidden";
      }).length
  );
const txt = (p, sel) =>
  p
    .locator(sel)
    .evaluateAll(es =>
      es.filter(e => e.getBoundingClientRect().width > 0).map(e => e.textContent.replace(/\s+/g, " ").trim())
    );
const panelTxt = p => p.evaluate(() => document.querySelector("#view .o01cl2-panel.on").innerText.replace(/\s+/g, " "));
const plural = (k, w, ws) => `${k} ${k === 1 ? w : ws || w + "s"}`;
const LAYOUT = p =>
  p.evaluate(() => {
    const out = { cut: [], sideways: document.documentElement.scrollWidth > innerWidth + 1, overlap: [] },
      pan = document.querySelector("#view .o01cl2-panel.on");
    pan.querySelectorAll("*").forEach(e => {
      const cs = getComputedStyle(e);
      if (cs.visibility === "hidden" || !e.clientWidth) return;
      if (
        (cs.overflowX === "hidden" || cs.overflowX === "clip") &&
        e.scrollWidth > e.clientWidth + 1 &&
        cs.textOverflow !== "ellipsis" &&
        cs.webkitLineClamp === "none" &&
        e.textContent.trim()
      )
        out.cut.push((e.className || e.tagName).toString().slice(0, 40));
    });
    const parts = [...pan.querySelectorAll(":scope > *, :scope > * > [data-cl2r-team]")].filter(
        e => e.getBoundingClientRect().height > 0
      ),
      rs = parts.map(e => e.getBoundingClientRect());
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i],
          c = rs[j];
        if (
          a.left < c.right - 1 &&
          c.left < a.right - 1 &&
          a.top < c.bottom - 1 &&
          c.top < a.bottom - 1 &&
          !parts[i].contains(parts[j]) &&
          !parts[j].contains(parts[i])
        )
          out.overlap.push([parts[i].className.slice(0, 30), parts[j].className.slice(0, 30)]);
      }
    const R = pan.getBoundingClientRect(),
      M = document.querySelector(".o01cl2-mid").getBoundingClientRect();
    out.inside = R.left >= M.left - 1 && R.right <= M.right + 1;
    return (!out.cut.length && !out.sideways && !out.overlap.length && out.inside) || out;
  });
const docOf = p =>
  p.evaluate(() => {
    const d = window.moonshine.O01CLIENT.ctx().doc();
    return JSON.parse(JSON.stringify(d));
  });
const fakeStore = async p => {
  await p.route("**/api/v3/**", async r => {
    const req = r.request(),
      u = new globalThis.URL(req.url()),
      pth = u.pathname.replace(/^.*\/api\/(app\/)?v3\//, ""),
      m = req.method();
    const json = (o, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o) });
    if (pth === "boot" && m === "GET") return r.fulfill({ status: 404, body: "" });
    if (pth === "state" && m === "GET") {
      const skip = (u.searchParams.get("skip") || "").split(",").filter(Boolean),
        docs = {},
        at = {};
      for (const [k, v] of store) {
        if (skip.some(x => k.startsWith(x))) continue;
        docs[k] = v.value;
        at[k] = v.at;
      }
      return json({ docs, at, me: { userId: "u-lena", email: "lena@example.test" } });
    }
    if (pth.startsWith("state/") && m === "GET") {
      const k = decodeURIComponent(pth.slice(6));
      gets.push(k);
      return store.has(k)
        ? json({ value: store.get(k).value, at: store.get(k).at })
        : r.fulfill({ status: 404, body: "" });
    }
    if (pth.startsWith("state/") && m === "PUT") {
      const k = decodeURIComponent(pth.slice(6)),
        body = JSON.parse(req.postData() || "{}");
      puts.push(k);
      const at = String(Date.now());
      store.set(k, { value: body.value, at });
      return json({ ok: true, at });
    }
    if (pth === "crm") return json({ mode: "sample", available: false, reason: "test: sample mode" });
    if (/^copy\/client(\/proposals|\/activity)?$/.test(pth) && m === "GET") {
      const held = u.searchParams.get("id") === REC.client.id || u.searchParams.get("name") === REC.client.name,
        k = pth.split("/")[2] || "";
      return !held
        ? json({ mode: "real", available: false, reason: "The copy does not hold this record" })
        : json(k ? { ...REC[k], mode: "real", available: true } : { ...REC, mode: "real" });
    }
    return json({ available: false, mode: "sample" });
  });
};

// the tab file must not listen on the document (the frame's rule: listeners go on the tab's root)
const SRC = fs.readFileSync(path.join(REPO, "public/app/ui/client-tabs-records.ts"), "utf8");
n++;
{
  const hits = SRC.match(/\b(document|window|document\.body)\.addEventListener/g) || [];
  const ok = SRC.length > 400 && !hits.length;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(3) +
      " the tab file is built and attaches no listener on document or window -> " +
      JSON.stringify({ size: SRC.length, hits })
  );
}

for (const [W, H] of [
  [1440, 900],
  [1280, 800]
]) {
  console.log(`--- ${W}x${H}, load average ${load()}`);
  await pg.setViewportSize({ width: W, height: H });
  await open(pg, U("view=o01-client&client=" + CL), "teams");
  const R = await rec(pg);
  /* ================= Teams ================= */
  const TEAMS = BREAK ? R.teams.length + 1 : R.teams.length;
  await step(
    `${W} Teams: one card per team of the answer (${R.teams.map(t => t.name).join(", ")}), none for a team the answer does not hold`,
    async () => {},
    async () => {
      const names = await pg.locator("[data-cl2r-team]").evaluateAll(es => es.map(e => e.dataset.cl2rTeam));
      return (
        (names.length === TEAMS && JSON.stringify(names) === JSON.stringify(R.teams.map(t => t.name))) || { names }
      );
    }
  );
  await step(
    `${W} Teams: each card lists the contacts of its team and its numbers (needs, open, proposed, accepted)`,
    async () => {},
    async () => {
      const out = [];
      for (const t of R.teams) {
        const card = pg.locator(`[data-cl2r-team="${t.name}"]`),
          tx = (await card.innerText()).replace(/\s+/g, " "),
          cs = R.contacts.filter(c => !c.removedAt && (c.department || "No team stated") === t.name);
        const miss = cs.filter(c => !tx.includes(c.name)).map(c => c.name);
        const nums = [
          plural(t.needs, "need"),
          `${t.openNeeds} open`,
          `${t.proposals} proposed`,
          `${t.byOutcome.go || 0} accepted`
        ].filter(s => !tx.includes(s));
        if (miss.length || nums.length) out.push({ team: t.name, miss, nums, tx: tx.slice(0, 200) });
      }
      return !out.length || out;
    }
  );
  await step(
    `${W} Teams: a team with a need in Moonshine names it and shows its criteria with weights that add up to 100; a team with no need in Moonshine shows no weight`,
    async () => {},
    async () => {
      const info = await pg.evaluate(() => {
        const c = window.moonshine.O01CLIENT.ctx();
        return { app: c.needs.map(x => ({ need: x.need, team: x.clientTeam })), teams: c.rec.teams.map(t => t.name) };
      });
      const out = {};
      let shown = 0;
      for (const t of info.teams) {
        const card = pg.locator(`[data-cl2r-team="${t}"]`),
          w = await card.locator("[data-cl2r-w]").evaluateAll(es => es.map(e => +e.dataset.cl2rW)),
          pct = await card.locator("text=/\\d+%/").count(),
          nm = await card.locator("[data-cl2r-wneed]").evaluateAll(es => es.map(e => e.textContent.trim()));
        const has = info.app.some(a => a.team && a.team.toLowerCase() === t.toLowerCase());
        if (!has && (w.length || pct)) out[t] = { weightForTeamWithNoNeed: w, pct };
        if (has && !nm.length) out[t] = { needNotNamed: true };
        if (w.length) {
          shown++;
          const sum = w.reduce((a, x) => a + x, 0);
          if (Math.abs(sum - 100) > 2) out[t] = { sum, w };
          if (!nm.some(x => info.app.some(a => x.includes(a.need)))) out[t] = { named: nm };
        }
      }
      return (!Object.keys(out).length && shown >= 1) || { out, shown, info };
    }
  );
  await step(
    `${W} Teams: the weights of "What this team values" run from the highest to the lowest (the name breaks a tie)`,
    async () => {},
    async () => {
      const out = await pg
          .locator("[data-cl2r-team]")
          .evaluateAll(es =>
            es.map(e =>
              [...e.querySelectorAll("[data-cl2r-w]")].map(x => [+x.dataset.cl2rW, x.querySelector("span").textContent])
            )
          ),
        bad2 = out.filter(l =>
          l.some((x, i) => i && (l[i - 1][0] < x[0] || (l[i - 1][0] === x[0] && l[i - 1][1] > x[1])))
        );
      return (out.some(l => l.length > 1) && !bad2.length) || { out };
    }
  );
  await step(
    `${W} Teams: "They say no when" lists the reasons clients gave to refuse this team's people, from the copy's proposals; the card that compares two teams is left out`,
    async () => {},
    async () => {
      const tx = await panelTxt(pg),
        g = R.proposals.rows
          .filter(p => p.outcome.class === "declined-client" && p.need.team === "Team North" && p.reason)
          .map(p => p.reason),
        chips = await pg
          .locator('[data-cl2r-team="Team North"] [data-cl2r-no]')
          .evaluateAll(es => es.map(e => e.dataset.cl2rNo));
      const want = [...new Set(g)].sort();
      return (
        (JSON.stringify([...chips].sort()) === JSON.stringify(want) &&
          want.length > 0 &&
          !/How the two teams differ/i.test(tx)) || { chips, want }
      );
    }
  );
  await step(
    `${W} Teams: "New need" on a team opens New need with this client AND that team picked`,
    async () => {},
    async () => {
      await pg.locator('[data-cl2r-team="Team North"] [data-cl2r-teamneed]').click();
      await pg.waitForTimeout(500);
      const v = await pg.evaluate(
          () => ((document.querySelector("#view .scr") || {}).className.match(/v-(\S+)/) || [])[1]
        ),
        on = await txt(pg, '.o01nn-cl.on[data-s-client="Northvale Grid"]');
      const tm = await pg.locator('.o01nn-tm.on[data-s-team="Team North"]').count();
      await open(pg, U("view=o01-client&client=" + CL), "teams");
      return (v === "o01-newneed" && on.length >= 1 && tm === 1) || { v, on, tm };
    }
  );
  await step(
    `${W} Teams: no part overlaps, no text is cut without a mark, the page does not scroll sideways, the tab stays inside the middle column`,
    async () => {},
    async () => LAYOUT(pg)
  );
  if (CAPS) await pg.screenshot({ path: path.join(CAPS, `built-s6-${W}.png`) });

  /* ================= Contacts ================= */
  await goTab(pg, "contacts");
  const CONT = R.contacts.filter(c => !c.removedAt);
  await step(
    `${W} Contacts: the table shows person, role, team and last contact for each of the ${CONT.length} contacts`,
    async () => {},
    async () => {
      const rows = await pg
          .locator("[data-cl2r-crow]")
          .evaluateAll(es => es.map(e => ({ id: e.dataset.cl2rCrow, t: e.textContent.replace(/\s+/g, " ") }))),
        head = await txt(pg, ".o01cl2r-th span"),
        bad2 = [];
      CONT.forEach(c => {
        const r = rows.find(x => x.id === c.id);
        if (!r) return bad2.push(["missing", c.name]);
        if (
          !r.t.includes(c.name) ||
          !r.t.includes(c.role) ||
          !r.t.includes(c.department || "No team stated") ||
          !(c.lastContact ? /\d{1,2} [A-Z][a-z]{2}/.test(r.t) : r.t.includes("never"))
        )
          bad2.push(["cells", c.name, r.t]);
      });
      return (
        (rows.length === (BREAK ? CONT.length + 1 : CONT.length) &&
          !bad2.length &&
          /Person/.test(head.join()) &&
          /Last contact/.test(head.join()) &&
          (W < 1440 || (/Role/.test(head.join()) && /Team/.test(head.join())))) || { rows: rows.length, bad2, head }
      );
    }
  );
  await step(
    `${W} Contacts: chips All, Decides and one per team carry the right numbers, and a team chip keeps only that team`,
    async () => {},
    async () => {
      const chips = await pg
          .locator("[data-cl2r-cchip]")
          .evaluateAll(es => es.map(e => [e.dataset.cl2rCchip, e.textContent.replace(/\s+/g, " ").trim()])),
        teams = [...new Set(CONT.map(c => c.department || "No team stated"))];
      const ok1 =
        chips.some(c => c[0] === "all" && c[1].endsWith(String(CONT.length))) &&
        chips.some(c => c[0] === "decides" && /0$/.test(c[1])) &&
        teams.every(t =>
          chips.some(
            c =>
              c[1].startsWith(t) &&
              c[1].endsWith(String(CONT.filter(x => (x.department || "No team stated") === t).length))
          )
        );
      await pg.locator('[data-cl2r-cchip="team:Team North"]').click();
      await pg.waitForTimeout(150);
      const rows = await pg
        .locator("[data-cl2r-crow]")
        .evaluateAll(es => es.filter(e => e.getBoundingClientRect().height > 0).map(e => e.textContent));
      await pg.locator('[data-cl2r-cchip="all"]').click();
      await pg.waitForTimeout(150);
      return (
        (ok1 &&
          rows.length === CONT.filter(c => c.department === "Team North").length &&
          rows.every(r => /Team North/.test(r))) || { chips, rows: rows.length }
      );
    }
  );
  await step(
    `${W} Contacts: the "decides" mark is set with one click, shows on the line, the Decides chip and the frame's right card, and one more click takes it away (one document, no copy)`,
    async () => {},
    async () => {
      const id = CONT[2].id,
        sel = `[data-cl2r-decide="${id}"]`,
        d0 = await docOf(pg);
      await pg.locator(sel).click();
      await pg.waitForTimeout(350);
      const d1 = await docOf(pg),
        line = await pg.locator(`[data-cl2r-crow="${id}"] .o01cl2-dec`).count(),
        right = await pg.locator('[data-cl2-card="contacts"] .o01cl2-dec').count(),
        chip = (await pg.locator('[data-cl2r-cchip="decides"]').innerText()).replace(/\s+/g, " ");
      const focus = await pg.evaluate(() => document.activeElement && document.activeElement.dataset.cl2rDecide);
      await pg.locator(sel).click();
      await pg.waitForTimeout(350);
      const d2 = await docOf(pg),
        line2 = await pg.locator(`[data-cl2r-crow="${id}"] .o01cl2-dec`).count();
      return (
        (!d0.decides[id] &&
          d1.decides[id] === true &&
          line === 1 &&
          right === 1 &&
          /1$/.test(chip) &&
          focus === id &&
          !d2.decides[id] &&
          line2 === 0) || { d0: d0.decides, d1: d1.decides, line, right, chip, focus, d2: d2.decides }
      );
    }
  );
  await step(
    `${W} Contacts: "Add" says that writing to CRM is not on yet and writes nothing (no call, the document is the same)`,
    async () => {},
    async () => {
      const d0 = JSON.stringify(await docOf(pg)),
        r0 = reqs.length;
      await pg.locator("[data-cl2r-add]").click();
      await pg.waitForTimeout(300);
      const say = (await txt(pg, "[data-cl2r-addnote]")).join(" "),
        d1 = JSON.stringify(await docOf(pg)),
        net = reqs.slice(r0).filter(x => !/^GET data:/.test(x));
      return (
        (/Writing to the CRM is not on yet/.test(say) && d0 === d1 && !net.length) || { say, same: d0 === d1, net }
      );
    }
  );
  await step(
    `${W} Contacts: at 1440 no name of the table is cut (the text of every name cell fits its box)`,
    async () => {},
    async () =>
      pg.evaluate(w => {
        if (w < 1440) return true;
        const cut = [...document.querySelectorAll("[data-cl2r-crow] .o01cl2-who b")]
          .filter(e => e.scrollWidth > e.clientWidth + 1)
          .map(e => e.textContent);
        return !cut.length || { cut };
      }, W)
  );
  await step(
    `${W} Contacts: the Find button sits on the last row of the chips, at the right, never alone on a row`,
    async () => {},
    async () =>
      pg.evaluate(() => {
        const chips = [...document.querySelectorAll("[data-cl2r-cchip]")].map(e => e.getBoundingClientRect()),
          f = document.querySelector("[data-cl2r-cfind]").getBoundingClientRect(),
          last = chips[chips.length - 1];
        return (
          (Math.abs(f.top - last.top) <= 3 && f.left >= last.right - 1) || {
            f: [f.left, f.top],
            last: [last.left, last.top, last.right]
          }
        );
      })
  );
  await step(
    `${W} Contacts: Find narrows the table without a call`,
    async () => {},
    async () => {
      const r0 = reqs.length;
      await pg.locator("[data-cl2r-cfind]").click();
      await pg.fill("[data-cl2r-cq]", "mirabeth");
      await pg.waitForTimeout(250);
      const k = await vis(pg, "[data-cl2r-crow]");
      await pg.fill("[data-cl2r-cq]", "");
      await pg.waitForTimeout(150);
      const k2 = await vis(pg, "[data-cl2r-crow]");
      return (
        (k === 1 && k2 === CONT.length && reqs.slice(r0).filter(x => !/^GET data:/.test(x)).length === 0) || { k, k2 }
      );
    }
  );
  await step(
    `${W} Contacts: no part overlaps, no text is cut without a mark, the page does not scroll sideways`,
    async () => {},
    async () => LAYOUT(pg)
  );
  if (CAPS) {
    await pg
      .locator("[data-cl2r-cfind]")
      .click()
      .catch(() => {});
    await pg.keyboard.press("Escape");
    await pg.screenshot({ path: path.join(CAPS, `built-s7-${W}.png`) });
  }

  /* ================= Notes ================= */
  await goTab(pg, "notes");
  const BN = R.activity.rows.filter(a => a.type && a.type.label === "Note");
  await step(
    `${W} Notes: CRM's notes (${BN.length} of type Note) show as cards, each signed with who and when, and say they come from CRM`,
    async () => {},
    async () => {
      const cards = await pg
          .locator('[data-cl2r-note="crm"]')
          .evaluateAll(es => es.map(e => e.textContent.replace(/\s+/g, " "))),
        miss = BN.filter(a => !cards.some(t => t.includes(a.by.name) && t.includes(a.text.slice(0, 20)))).map(
          a => a.id
        );
      const cnt = await pg.locator('.o01cl2-menu [data-cl2-tab="notes"] .n').innerText();
      return (
        (cards.length === (BREAK ? BN.length + 1 : BN.length) &&
          !miss.length &&
          cards.every(t => /CRM/.test(t) && /\d{4}|Today|Yesterday/.test(t)) &&
          +cnt === BN.length) || { cards: cards.length, miss, cnt, want: BN.length }
      );
    }
  );
  await step(
    `${W} Notes: "New note" opens a form, Save stays off while the text is empty, Escape drops it`,
    async () => {},
    async () => {
      await pg.locator("[data-cl2r-newnote]").click();
      await pg.waitForTimeout(200);
      const dis = await pg.locator("[data-cl2r-nsave]").isDisabled();
      await pg.locator("[data-cl2r-ntext]").fill("   ");
      const dis2 = await pg.locator("[data-cl2r-nsave]").isDisabled();
      await pg.locator("[data-cl2r-ntext]").press("Escape");
      await pg.waitForTimeout(200);
      const gone = await vis(pg, "[data-cl2r-ntext]");
      return (dis && dis2 && gone === 0) || { dis, dis2, gone };
    }
  );
  await step(
    `${W} Notes: a new note is signed with the person and the time, marked "Kept in Moonshine", counted in the menu, and no call leaves the page`,
    async () => {},
    async () => {
      const r0 = reqs.length;
      await pg.locator("[data-cl2r-newnote]").click();
      await pg.waitForTimeout(150);
      await pg.locator("[data-cl2r-ntext]").fill("The frame agreement renews in January. Invented test note.");
      await pg.locator("[data-cl2r-nsave]").click();
      await pg.waitForTimeout(350);
      const cards = await pg
          .locator('[data-cl2r-note="app"]')
          .evaluateAll(es => es.map(e => e.textContent.replace(/\s+/g, " "))),
        cnt = await pg.locator('.o01cl2-menu [data-cl2-tab="notes"] .n').innerText(),
        d = await docOf(pg);
      const net = reqs.slice(r0).filter(x => !/^GET data:/.test(x));
      return (
        (cards.length === 1 &&
          /Invented test note/.test(cards[0]) &&
          /Lena/.test(cards[0]) &&
          /Today|\d{4}/.test(cards[0]) &&
          /Kept in Moonshine/.test(cards[0]) &&
          +cnt === BN.length + 1 &&
          d.notes.length === 1 &&
          !net.length) || { cards, cnt, notes: d.notes.length, net }
      );
    }
  );
  await step(
    `${W} Notes: a very long text is cut at 4,000 characters and the card stays inside the column; chips split CRM and Moonshine`,
    async () => {},
    async () => {
      await pg.locator("[data-cl2r-newnote]").click();
      await pg.waitForTimeout(150);
      await pg.locator("[data-cl2r-ntext]").fill("W".repeat(5200));
      await pg.locator("[data-cl2r-nsave]").click();
      await pg.waitForTimeout(350);
      const d = await docOf(pg),
        L = await LAYOUT(pg);
      const chips = await txt(pg, "[data-cl2r-nchip]");
      await pg.locator('[data-cl2r-nchip="app"]').click();
      await pg.waitForTimeout(150);
      const only = await vis(pg, '[data-cl2r-note="app"]'),
        no = await vis(pg, '[data-cl2r-note="crm"]');
      await pg.locator('[data-cl2r-nchip="all"]').click();
      return (
        (d.notes.length === 2 &&
          d.notes.every(x => x.text.length <= 4000) &&
          L === true &&
          only === 2 &&
          no === 0 &&
          chips.length === 3) || { len: d.notes.map(x => x.text.length), L, only, no, chips }
      );
    }
  );
  if (CAPS) await pg.screenshot({ path: path.join(CAPS, `built-s8-${W}.png`) });

  /* ================= Files ================= */
  await goTab(pg, "files");
  await step(
    `${W} Files: an empty list says so and offers the drop zone with the 5 MB limit; no viewer is promised`,
    async () => {},
    async () => {
      const t = await panelTxt(pg);
      return (
        (/Drop a file here/.test(t) &&
          /5 MB each/.test(t) &&
          /Upload/.test(t) &&
          (await pg.locator("[data-cl2r-file]").count()) === 0) ||
        t.slice(0, 200)
      );
    }
  );
  await step(
    `${W} Files: a file of 6 MB is refused in plain words and no file is added`,
    async () => {},
    async () => {
      await pg.locator("[data-cl2r-input]").setInputFiles(SIX);
      await pg.waitForTimeout(400);
      const t = (await txt(pg, "[data-cl2r-fnotice]")).join(" "),
        k = await pg.locator("[data-cl2r-file]").count(),
        d = await docOf(pg);
      const lim = BREAK ? /7 MB at most/ : /5 MB at most/;
      return (
        (/six-megabytes\.bin/.test(t) && /6\.0 MB/.test(t) && lim.test(t) && k === 0 && d.files.length === 0) || {
          t,
          k,
          files: d.files.length
        }
      );
    }
  );
  await step(
    `${W} Files: a small file is added with its name, size, who and when; the menu counts it; no call leaves the page`,
    async () => {},
    async () => {
      const r0 = reqs.length;
      await pg.locator("[data-cl2r-input]").setInputFiles(SMALL);
      await pg.waitForTimeout(500);
      const t = (await txt(pg, "[data-cl2r-file]")).join(" "),
        cnt = await pg.locator('.o01cl2-menu [data-cl2-tab="files"] .n').innerText(),
        net = reqs.slice(r0).filter(x => !/^GET data:/.test(x));
      return (
        (/frame-agreement\.txt/.test(t) &&
          /KB|B\b/.test(t) &&
          /Lena/.test(t) &&
          /Today|\d{4}/.test(t) &&
          +cnt === 1 &&
          !net.length) || { t, cnt, net }
      );
    }
  );
  await step(
    `${W} Files: Download gives back the same bytes; Remove takes the file out of the list and of the document`,
    async () => {},
    async () => {
      const [dl] = await Promise.all([pg.waitForEvent("download"), pg.locator("[data-cl2r-dl]").first().click()]),
        f = path.join(TMP, "back-" + W + ".txt");
      await dl.saveAs(f);
      const same = sha(f) === sha(SMALL) && dl.suggestedFilename() === "frame-agreement.txt";
      await pg.locator("[data-cl2r-rm]").first().click();
      await pg.waitForTimeout(350);
      const k = await pg.locator("[data-cl2r-file]").count(),
        d = await docOf(pg);
      return (same && k === 0 && d.files.length === 0) || { same, k, files: d.files.length };
    }
  );
  await step(
    `${W} Files: no part overlaps, no text is cut without a mark, the page does not scroll sideways`,
    async () => {},
    async () => {
      await pg.locator("[data-cl2r-input]").setInputFiles(SMALL);
      await pg.waitForTimeout(400);
      return LAYOUT(pg);
    }
  );
  if (CAPS) await pg.screenshot({ path: path.join(CAPS, `built-s9-${W}.png`) });

  /* ================= every tab switch is free ================= */
  await open(pg, U("view=o01-client&client=" + CL));
  await step(
    `${W}: switching between the four tabs and the Overview makes no network call (load ${load()})`,
    async () => {},
    async () => {
      const r0 = reqs.length,
        res = [];
      for (const t of ["teams", "contacts", "notes", "files", "overview", "files", "teams"]) {
        const r = await pg.evaluate(async t => {
          const btn = document.querySelector(`.o01cl2-menu [data-cl2-tab="${t}"]`);
          if (!btn)
            return {
              t,
              missing: true,
              url: location.search,
              view: (document.querySelector("#view") || {}).innerHTML.slice(0, 160)
            };
          const t0 = performance.now();
          btn.click();
          const sync = performance.now() - t0;
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          return {
            t,
            sync: Math.round(sync),
            paint: Math.round(performance.now() - t0),
            shown: document.querySelector("#view .o01cl2-panel.on").dataset.cl2Panel
          };
        }, t);
        res.push(r);
        await pg.waitForTimeout(60);
      }
      const net = reqs.slice(r0).filter(x => !/^GET data:/.test(x)),
        wide = res.filter(r => r.paint > 450),
        wrong = res.filter(r => r.shown !== r.t);
      if (res.some(r => r.missing)) return { missing: res.filter(r => r.missing).map(r => r.t) };
      console.log(
        "    first-draw and switch times: " +
          res.map(r => `${r.t} ${r.sync}/${r.paint} ms`).join(", ") +
          ` (load ${load()})`
      );
      return (!net.length && !wrong.length && (!wide.length || os.loadavg()[0] > 15)) || { net, wrong, wide };
    }
  );
}

console.log(`--- the file viewer (load average ${load()})`);
{
  const { writeAll } = await import("./fixtures/need-doc-gen.mjs"),
    FD = path.join(TMP, "viewer-files");
  writeAll(FD);
  const F = n => path.join(FD, n),
    NAMES = ["tender-notes.pdf", "site-photo.png", "client-brief.txt", "salary-grid.xlsx", "call-recording.wav"];
  const vp = async (W, H, rm) => {
    const p = await newPage({ viewport: { width: W, height: H }, ...(rm ? { reducedMotion: "reduce" } : {}) });
    await open(p, U("view=o01-client&client=" + CL), "files");
    await p.locator("[data-cl2r-input]").setInputFiles(NAMES.map(F));
    await p.waitForTimeout(900);
    return p;
  };
  const rowOf = (p, name) => p.locator("[data-cl2r-file]").filter({ hasText: name });
  const st7 = p =>
    p.evaluate(() => {
      const g = document.querySelector(".o01cl2-grid"),
        v = document.querySelector(".o01cl2r-vslot .ned-v"),
        r = document.querySelector(".o01cl2-right"),
        mid = document.querySelector(".o01cl2-mid"),
        on = [...document.querySelectorAll("[data-cl2r-file].on")].map(x =>
          x.querySelector("b,strong,.t") ? x.innerText.split("\n")[0] : x.innerText.slice(0, 30)
        ),
        box = e => e && e.getBoundingClientRect();
      return {
        view: g.classList.contains("o01cl2r-view"),
        v: !!v,
        rightHidden: r ? getComputedStyle(r).display === "none" : true,
        on,
        rows: document.querySelectorAll("[data-cl2r-file]").length,
        rowsVis: [...document.querySelectorAll("[data-cl2r-file]")].filter(x => x.getBoundingClientRect().width > 0)
          .length,
        mid: box(mid) && { l: box(mid).left, r: box(mid).right },
        vr: v && { l: box(v).left, r: box(v).right, t: box(v).top, b: box(v).bottom },
        sw: document.documentElement.scrollWidth > innerWidth + 1,
        title: v ? (v.querySelector(".ned-vt b") || {}).innerText : ""
      };
    });
  for (const [W, H] of [
    [1440, 900],
    [1280, 800]
  ]) {
    pg = await vp(W, H);
    pg.setDefaultTimeout(5000);
    await step(
      `R7 ${W}: a click on a file opens the viewer beside the tab, the right column gives way, the list stays and the open file's line is marked`,
      async () => {
        await rowOf(pg, "tender-notes.pdf").click();
        await pg.waitForTimeout(500);
      },
      async () => {
        const r = await st7(pg);
        return (
          (r.view &&
            r.v &&
            r.rightHidden &&
            r.rowsVis === 5 &&
            r.on.length === 1 &&
            /tender-notes\.pdf/.test(r.on[0]) &&
            r.title === "tender-notes.pdf") ||
          r
        );
      }
    );
    await step(
      `R7 ${W}: the viewer and the tab do not overlap, nothing leaves the window, no sideways scroll`,
      async () => {},
      async () => {
        const r = await st7(pg);
        return (
          (r.mid.r <= r.vr.l + 1 &&
            r.vr.r <= W + 1 &&
            r.vr.b <= H + 1 &&
            r.vr.t >= 0 &&
            !r.sw &&
            r.mid.r - r.mid.l >= 300) ||
          r
        );
      }
    );
    await step(
      `R7 ${W}: next and previous walk the client's files and move the mark`,
      async () => {
        const fwd = await pg.evaluate(() => !document.querySelector(".ned-v [data-vn]").disabled);
        await pg.click(fwd ? ".ned-v [data-vn]" : ".ned-v [data-vp]");
        await pg.waitForTimeout(400);
        pg.__t1 = await st7(pg);
        await pg.click(fwd ? ".ned-v [data-vp]" : ".ned-v [data-vn]");
        await pg.waitForTimeout(400);
      },
      async () => {
        const a = pg.__t1,
          b2 = await st7(pg);
        return (
          (a.on.length === 1 &&
            a.title &&
            a.title !== "tender-notes.pdf" &&
            a.on[0].includes(a.title) &&
            b2.title === "tender-notes.pdf" &&
            /tender-notes\.pdf/.test(b2.on[0])) || { a, b2 }
        );
      }
    );
    await step(
      `R7 ${W}: expand opens the full window, darkened and blurred over the side bar and the top bar; Escape steps back: full window, then the viewer, then nothing`,
      async () => {
        await pg.click(".ned-v [data-vx]");
        await pg.waitForTimeout(600);
      },
      async () => {
        const f = await pg.evaluate(() => {
          const pop = document.querySelector(".ned-pop"),
            bd = pop ? getComputedStyle(pop, "::backdrop") : null,
            r = pop ? pop.getBoundingClientRect() : null;
          return {
            open: !!pop && pop.matches(":popover-open"),
            full: !!r && r.width === innerWidth && r.height === innerHeight && r.left === 0 && r.top === 0,
            blur: bd ? bd.backdropFilter : "",
            dark: bd ? bd.backgroundColor : ""
          };
        });
        await pg.keyboard.press("Escape");
        await pg.waitForTimeout(500);
        const e1 = await pg.evaluate(() => ({
          pop: !!document.querySelector(".ned-pop"),
          v: !!document.querySelector(".o01cl2r-vslot .ned-v"),
          view: document.querySelector(".o01cl2-grid").classList.contains("o01cl2r-view")
        }));
        await pg.keyboard.press("Escape");
        await pg.waitForTimeout(600);
        const e2 = await pg.evaluate(() => ({
          v: !!document.querySelector(".ned-v"),
          view: document.querySelector(".o01cl2-grid").classList.contains("o01cl2r-view"),
          right: getComputedStyle(document.querySelector(".o01cl2-right")).display !== "none",
          on: document.querySelectorAll("[data-cl2r-file].on").length
        }));
        const n0 = errs.length;
        await pg.keyboard.press("Escape");
        await pg.waitForTimeout(300);
        const e3 = await pg.evaluate(() => ({
          v: !!document.querySelector(".ned-v"),
          tab: !!document.querySelector("#view .o01cl2-panel.on")
        }));
        return (
          (f.open &&
            f.full &&
            /blur\(\d+px\)/.test(f.blur) &&
            /0\.5\)|\.5\)/.test(f.dark) &&
            !e1.pop &&
            e1.v &&
            e1.view &&
            !e2.v &&
            !e2.view &&
            e2.right &&
            e2.on === 0 &&
            !e3.v &&
            e3.tab &&
            errs.length === n0) || { f, e1, e2, e3 }
        );
      }
    );
    await pg.context().close();
  }
  pg = await vp(1440, 900);
  pg.setDefaultTimeout(5000);
  await step(
    "R7 download inside the viewer gives the file's own bytes",
    async () => {
      await rowOf(pg, "client-brief.txt").click();
      await pg.waitForTimeout(500);
    },
    async () => {
      const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 6000 }), pg.click(".ned-v [data-vd]")]),
        f = path.join(TMP, "dl-brief.txt");
      await dl.saveAs(f);
      return (
        (sha(f) === sha(F("client-brief.txt")) &&
          dl.suggestedFilename() === "client-brief.txt" &&
          /Brief from the firm/.test(await pg.locator(".ned-v").innerText())) || {
          same: sha(f) === sha(F("client-brief.txt")),
          name: dl.suggestedFilename()
        }
      );
    }
  );
  await step(
    "R7 a kind the viewer cannot show says so in plain words, with Download",
    async () => {
      await rowOf(pg, "salary-grid.xlsx").click();
      await pg.waitForTimeout(500);
    },
    async () => {
      const t = await pg.locator(".o01cl2r-vslot .ned-v").innerText();
      return (/Preview comes in a later version/.test(t) && /Download/.test(t) && /salary-grid\.xlsx/.test(t)) || t;
    }
  );
  await step(
    "R7 a PDF: zoom and find work beside the Files tab",
    async () => {
      await rowOf(pg, "tender-notes.pdf").click();
      await pg.waitForSelector(".ned-v .ned-page canvas", { timeout: 5000 });
    },
    async () => {
      const z0 = await pg.locator(".ned-v .ned-zv").innerText();
      await pg.click(".ned-v [data-zi]");
      await pg.waitForTimeout(300);
      const z1 = await pg.locator(".ned-v .ned-zv").innerText();
      await pg.fill(".ned-v [data-find]", "Tender");
      await pg.waitForTimeout(1200);
      const fc = await pg.locator(".ned-v [data-fc]").innerText();
      const pages = await pg.locator(".ned-v .ned-page").count();
      return (z0 !== z1 && /\d+ of \d+/.test(fc) && pages === 3) || { z0, z1, fc, pages };
    }
  );
  await step(
    "R7 a recording: the player plays and the speed button changes the rate",
    async () => {
      await rowOf(pg, "call-recording.wav").click();
      await pg.waitForSelector(".ned-v[data-ready]", { timeout: 5000 });
    },
    async () => {
      await pg.click('.ned-v [data-rate="2"]');
      await pg.click(".ned-v [data-play]");
      await pg.waitForTimeout(700);
      const r = await pg.evaluate(() => {
        const m = document.querySelector(".ned-v .ned-mv");
        return { rate: m.playbackRate, t: m.currentTime };
      });
      return (r.rate === 2 && r.t > 0.2) || r;
    }
  );
  await step(
    "R8-6 Download of a recording in the viewer saves the file under its own name and opens no page",
    async () => {
      await rowOf(pg, "call-recording.wav").click();
      await pg.waitForSelector(".ned-v[data-ready]", { timeout: 5000 });
    },
    async () => {
      const np = pg.context().pages().length,
        [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 6000 }), pg.click(".ned-v [data-vd]")]),
        f = path.join(TMP, "dl-rec.wav");
      await dl.saveAs(f);
      return (
        (dl.suggestedFilename() === "call-recording.wav" &&
          sha(f) === sha(F("call-recording.wav")) &&
          pg.context().pages().length === np) || { name: dl.suggestedFilename() }
      );
    }
  );
  await step(
    `R7 speed: a click on a file shows the viewer's frame in under 100 ms (load ${load()})`,
    async () => {
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(500);
    },
    async () => {
      const ms = await pg.evaluate(async () => {
        const r = [...document.querySelectorAll("[data-cl2r-file]")].find(x => /site-photo/.test(x.innerText)),
          t0 = performance.now();
        r.click();
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const v = document.querySelector(".o01cl2r-vslot .ned-v");
        return { ms: performance.now() - t0, v: !!v };
      });
      console.log(`    SPEED viewer frame ${ms.ms.toFixed(1)} ms (limit 100), load ${load()}`);
      return (ms.v && ms.ms < 100) || ms;
    }
  );
  await pg.context().close();
  pg = await vp(1440, 900, true);
  pg.setDefaultTimeout(5000);
  await step(
    "R7 reduced motion: the viewer opens with no animation",
    async () => {
      await rowOf(pg, "site-photo.png").click();
      await pg.waitForTimeout(400);
    },
    async () => {
      const r = await pg.evaluate(() => {
        const v = document.querySelector(".o01cl2r-vslot .ned-v");
        return {
          a: v ? getComputedStyle(v).animationName : "none?",
          d: v ? getComputedStyle(v).transitionDuration : ""
        };
      });
      return r.a === "none" || r.a === "" || r;
    }
  );
  await pg.context().close();
  const reqs7 = reqs.length;
  pg = await newPage();
  await open(pg, U("view=o01-client&client=" + CL), "files");
  await pg.locator("[data-cl2r-input]").setInputFiles([F("client-brief.txt")]);
  await pg.waitForTimeout(500);
  const r70 = reqs.length;
  await step(
    "R7 nostore=1: opening, walking and closing a file writes nothing and asks nothing",
    async () => {
      await rowOf(pg, "client-brief.txt").click();
      await pg.waitForTimeout(500);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(400);
    },
    async () => {
      const sent = reqs.slice(r70).filter(x => !/^GET data:/.test(x) && /^(PUT|POST|GET) \/api\//.test(x));
      return !sent.length || sent;
    }
  );
  await pg.context().close();
  pg = await newPage();
}
/* real mode: the bytes of a file are read through the store's own lazy keys, only when the file is opened */
{
  const { writeAll } = await import("./fixtures/need-doc-gen.mjs"),
    FD = path.join(TMP, "viewer-files");
  writeAll(FD);
  const p = await newPage();
  await fakeStore(p);
  p.setDefaultTimeout(5000);
  await open(p, US("view=o01-client&client=" + CL), "files");
  await p
    .locator("[data-cl2r-input]")
    .setInputFiles([path.join(FD, "client-brief.txt"), path.join(FD, "site-photo.png")]);
  await p.waitForTimeout(900);
  await p.evaluate(() => window.moonshine.AppStore.flush());
  await p.waitForTimeout(400);
  await p.reload({ waitUntil: "load", timeout: 20000 });
  await settle(p).catch(() => {});
  await p.waitForTimeout(400);
  await goTab(p, "files");
  await p.waitForTimeout(300);
  const g0 = gets.filter(k => k.startsWith("clientdoc-f.")).length;
  n++;
  {
    const ok0 = g0 === 0;
    if (!ok0) bad++;
    console.log(
      (ok0 ? "OK  " : "BAD ") +
        String(n).padStart(3) +
        " R7 real mode: after a reload no byte of any file has been read yet (" +
        g0 +
        " pieces)"
    );
  }
  const g1 = gets.length;
  await p.locator("[data-cl2r-file]").filter({ hasText: "client-brief.txt" }).click();
  await p.waitForTimeout(800);
  const piece = gets.slice(g1).filter(k => k.startsWith("clientdoc-f.")).length,
    t = await p
      .locator(".ned-v")
      .innerText()
      .catch(() => "");
  n++;
  {
    const ok1 = piece >= 1 && /Brief from the firm/.test(t);
    if (!ok1) bad++;
    console.log(
      (ok1 ? "OK  " : "BAD ") +
        String(n).padStart(3) +
        " R7 real mode: a click on a file reads its pieces then, and shows the text" +
        (ok1 ? "" : " -> " + JSON.stringify({ piece, t: t.slice(0, 80) }))
    );
  }
  await p.context().close();
  store.clear(); /* the saving section below starts from an empty store */
  pg = await newPage();
}
/* ================= saving: the store routes answered by this process, a reload, the bytes read back from their pieces ================= */
console.log(`--- saving (the store faked in this process), load average ${load()}`);
await pg.close();
pg = await newPage();
await fakeStore(pg);
await open(pg, US("view=o01-client&client=" + CL), "contacts");
const DEC = (await rec(pg)).contacts.filter(c => !c.removedAt)[1].id;
await step(
  "save: a mark 'decides', then a note, then two files (one of 1.4 MB, cut into pieces): each reaches the store by itself, before the next action",
  async () => {},
  async () => {
    const out = {},
      dd = () => {
        const v = (store.get("clientdoc.company-1184") || {}).value;
        return v && v.d;
      },
      flush = async () => {
        await pg.evaluate(() => window.moonshine.AppStore.flush());
        await pg.waitForTimeout(300);
      };
    await pg.locator(`[data-cl2r-decide="${DEC}"]`).click();
    await pg.waitForTimeout(300);
    await flush();
    out.mark = !!(dd() && dd().decides[DEC] === true);
    await goTab(pg, "notes");
    await pg.locator("[data-cl2r-newnote]").click();
    await pg.waitForTimeout(150);
    await pg.locator("[data-cl2r-ntitle]").fill("Call about the rate card");
    await pg
      .locator("[data-cl2r-ntext]")
      .fill("Saved note: the client accepts a higher rate for real claims experience.");
    await pg.locator("[data-cl2r-nsave]").click();
    await pg.waitForTimeout(300);
    await flush();
    out.note = !!(dd() && dd().notes.length === 1 && dd().notes[0].text.startsWith("Saved note") && dd().notes[0].who);
    await goTab(pg, "files");
    await pg.locator("[data-cl2r-input]").setInputFiles([SMALL, MID]);
    await pg.waitForTimeout(900);
    await flush();
    const pieces = [...store.keys()].filter(k => k.startsWith("clientdoc-f.company-1184.")).length,
      d = dd();
    out.files = !!(
      d &&
      d.files.length === 2 &&
      pieces >= 5 &&
      d.files.every(f => f.name && f.size && f.n >= 1 && f.by && f.at) &&
      JSON.stringify(d).length < 100000
    );
    out.pieces = pieces;
    return (out.mark && out.note && out.files) || out;
  }
);
const nPutsBefore = puts.length;
await step(
  "save: after a reload the mark, the note and both files are still there, with the person who wrote them",
  async () => {
    await pg.reload({ waitUntil: "load", timeout: 20000 });
    await settle(pg).catch(() => {});
    await pg.waitForTimeout(400);
  },
  async () => {
    await goTab(pg, "contacts");
    const mark = await pg.locator(`[data-cl2r-crow="${DEC}"] .o01cl2-dec`).count(),
      right = await pg.locator('[data-cl2-card="contacts"] .o01cl2-dec').count();
    await goTab(pg, "notes");
    const note = (await txt(pg, '[data-cl2r-note="app"]')).join(" ");
    await goTab(pg, "files");
    const files = (await txt(pg, "[data-cl2r-file]")).join(" ");
    return (
      (mark === 1 &&
        right === 1 &&
        /Saved note/.test(note) &&
        /Call about the rate card/.test(note) &&
        /Lena/.test(note) &&
        /frame-agreement\.txt/.test(files) &&
        /rate-card\.bin/.test(files) &&
        /1\.3 MB|1\.4 MB/.test(files)) || { mark, right, note, files }
    );
  }
);
await step(
  "save: after the reload the 1.4 MB file downloads with the same bytes, read from its saved pieces",
  async () => {},
  async () => {
    const g0 = gets.length,
      row = pg.locator("[data-cl2r-file]").filter({ hasText: "rate-card.bin" });
    const [dl] = await Promise.all([
        pg.waitForEvent("download", { timeout: 6000 }),
        row.locator("[data-cl2r-dl]").click()
      ]),
      f = path.join(TMP, "back-mid.bin");
    await dl.saveAs(f);
    const pieces = gets.slice(g0).filter(k => k.startsWith("clientdoc-f.")).length;
    return (sha(f) === sha(MID) && pieces >= 4) || { same: sha(f) === sha(MID), pieces };
  }
);
await step(
  "save: removing a file empties its pieces in the store; a reload with the mark taken away keeps that",
  async () => {
    await pg.locator("[data-cl2r-file]").filter({ hasText: "rate-card.bin" }).locator("[data-cl2r-rm]").click();
    await pg.waitForTimeout(300);
    await goTab(pg, "contacts");
    await pg.locator(`[data-cl2r-decide="${DEC}"]`).click();
    await pg.waitForTimeout(300);
    await pg.evaluate(() => window.moonshine.AppStore.flush());
    await pg.waitForTimeout(200);
    await pg.reload({ waitUntil: "load", timeout: 20000 });
    await settle(pg).catch(() => {});
    await pg.waitForTimeout(400);
    await goTab(pg, "files");
  },
  async () => {
    const files = (await txt(pg, "[data-cl2r-file]")).join(" ");
    await goTab(pg, "contacts");
    const mark = await pg.locator(`[data-cl2r-crow="${DEC}"] .o01cl2-dec`).count();
    const left = [...store.entries()].filter(([k, v]) => k.startsWith("clientdoc-f.") && v.value && v.value.d).length;
    return (
      (/frame-agreement\.txt/.test(files) && !/rate-card\.bin/.test(files) && mark === 0 && left <= 1) || {
        files,
        mark,
        left
      }
    );
  }
);
await step(
  "save: a page opened with nostore=1 writes nothing to the store (the frame's mark, a note and a file stay in memory)",
  async () => {},
  async () => {
    const p2 = await newPage();
    const before = puts.length;
    await fakeStore(p2);
    const r0 = reqs.length;
    await open(p2, U("view=o01-client&client=" + CL), "contacts");
    const id = (await rec(p2)).contacts[0].id;
    await p2.locator(`[data-cl2r-decide="${id}"]`).click();
    await p2.waitForTimeout(200);
    await goTab(p2, "notes");
    await p2.locator("[data-cl2r-newnote]").click();
    await p2.locator("[data-cl2r-ntext]").fill("Memory only.");
    await p2.locator("[data-cl2r-nsave]").click();
    await p2.waitForTimeout(200);
    await goTab(p2, "files");
    await p2.locator("[data-cl2r-input]").setInputFiles(SMALL);
    await p2.waitForTimeout(600);
    const n2 = await p2.locator("[data-cl2r-file]").count();
    await p2.context().close();
    const sent = reqs.slice(r0).filter(x => /^(PUT|POST) /.test(x));
    return (puts.length === before && !sent.length && n2 === 1) || { puts: puts.length - before, sent, n2 };
  }
);
await step(
  "0 page errors on the whole run",
  async () => {},
  async () => errs.length === 0 || errs.slice(0, 5)
);
console.log(`\n${n - bad} of ${n} steps OK, ${bad} BAD, ${errs.length} page errors, load average ${load()}`);
await b.close();
clearTimeout(kill);
process.exit(bad || errs.length ? 1 : 0);
