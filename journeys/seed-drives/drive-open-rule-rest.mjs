// of data.ts (X.needOpen, X.openNeeds, X.needClosed).
// In each mode and size: read the figures; close one need that holds people, a thread and a sequence (in the page's data, as the Needs page stores it:
// n.state = "closed", n.closed = { outcome, label, note, day, at, by, was }); reload; read again: every NOW figure is the figure without that need, every
// HISTORY place shows the text, no picker offers it; reopen it (state back to "was", closed removed); reload: every figure is back.
// Sample mode: the sample's open need (place 0) holds the sample people, the sample threads and the sequence s1.
// Real mode: no thread, no sequence and no need figure on Team exist in real mode (the screens draw none); this test seeds three invented needs, closes
// "Invented Need Alpha" and checks what real mode draws: the header of Team, the empty Inbox and Sequences, and the list of clients (its copy routes
// answered here with one invented client line).
// Every /api route is answered by this test from memory; a request to a host that is not localhost is aborted. Every address carries nopdl=1.
// APP_BASE (sample mode) and APP_REAL (real mode). OUT=<folder> writes the pictures. SIZES, MODES narrow a run.
import "./lib/env.mjs";
import fs from "node:fs";
import path from "node:path";
const SAMPLE = process.env.APP_BASE || "http://localhost:5265/app/ui/index.html",
  REALB = process.env.APP_REAL || "http://localhost:5266/app/ui/index.html";
const OUT = process.env.OUT || "";
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES || "1440x900,1280x800").split(",").map(s => s.split("x").map(Number)),
  MODES = (process.env.MODES || "sample,real").split(",");
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 560000);
const b = await chromium.launch({ headless: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK  " : "BAD ") +
      String(n).padStart(3) +
      " " +
      l +
      (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600))
  );
};
const BASEN = {
  clientTeam: "Invented team",
  closes: "11 December",
  col: "",
  contacted: 2,
  domain: "",
  found: 9,
  g: 0,
  interview: 1,
  kept: 4,
  last_run: "today 07:00",
  mine: true,
  new: 0,
  own: [],
  replied: 1,
  state: "running",
  submitted: 0,
  team: "",
  tone: "soft",
  week: 0,
  started: true
};
const MINE = [
  { need: "Invented Need Alpha", client: "Invented Client One" },
  { need: "Invented Need Beta", client: "Invented Client One" },
  { need: "Invented Need Gamma", client: "Invented Client Two" }
];
const LINE = {
  id: "cl-inv-1",
  name: "Invented Client One",
  relationship: "client",
  owner: { name: "Invented Owner" },
  openNeeds: 0,
  placedNow: 0,
  town: "Brussels",
  sector: "Invented sector"
};
async function world(mode, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(6000);
  const W = { p, mode, base: mode === "real" ? REALB : SAMPLE, errs: [], outside: [], other: [], db: {} };
  /* sample mode: the store of this test starts with the documents the run's app holds (its sample need, people, threads and sequences), read once */
  if (mode === "sample") {
    const r = await p.request.get(new URL(W.base).origin + "/api/v3/state");
    if (r.ok()) W.db = JSON.parse(JSON.stringify((await r.json()).docs || {}));
  }
  p.on("pageerror", e => W.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      W.outside.push(new URL(r.request().url()).hostname);
      r.abort();
    }
  );
  await p.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        U = new URL(q.url()),
        pa = U.pathname,
        J = (c, v) => r.fulfill({ status: c, contentType: "application/json", body: JSON.stringify(v) });
      if (pa === "/api/v3/crm")
        return mode === "real"
          ? J(200, { mode: "real", available: false, reason: "no CRM in this test" })
          : J(404, { error: { code: "not-found", message: "sample mode in this test" } });
      if (/crm/i.test(pa)) return J(503, { error: { code: "unavailable", message: "no CRM in this test" } });
      if (pa === "/api/v3/boot")
        return J(404, { error: { code: "not-found", message: "the store of this test answers on the state route" } });
      if (pa === "/api/v3/state" && q.method() === "GET") {
        const skip = (U.searchParams.get("skip") || "").split(",").filter(Boolean),
          ks = Object.keys(W.db).filter(k => !skip.some(x => k.startsWith(x)));
        return J(200, {
          docs: Object.fromEntries(ks.map(k => [k, W.db[k]])),
          at: Object.fromEntries(ks.map(k => [k, "t0"])),
          me: { userId: "u-test", email: "person3@example.test" }
        });
      }
      if (pa.startsWith("/api/v3/state/")) {
        const k = decodeURIComponent(pa.slice("/api/v3/state/".length));
        if (q.method() === "PUT") {
          try {
            W.db[k] = JSON.parse(q.postData() || "{}").value;
          } catch (e) {
            /* not JSON */
          }
          return J(200, { ok: true, key: k, at: "t1" });
        }
        return W.db[k]
          ? J(200, { key: k, value: W.db[k], at: "t0" })
          : J(404, { error: { code: "not-found", message: "no document" } });
      }
      if (mode === "real" && pa === "/api/v3/copy")
        return J(200, {
          mode: "real",
          available: true,
          crm: "wired",
          syncedAt: new Date(Date.now() - 7200000).toISOString(),
          run: null,
          lastFailed: null,
          counts: {},
          logos: {}
        });
      if (mode === "real" && pa === "/api/v3/copy/clients")
        return J(200, { mode: "real", available: true, total: 1, offset: 0, limit: 50, clients: [LINE] });
      if (mode === "real" && pa === "/api/v3/copy/client")
        return J(200, {
          mode: "real",
          available: true,
          client: { id: LINE.id, name: LINE.name },
          needs: [],
          contacts: [],
          activity: { rows: [], total: 0 }
        });
      if (pa === "/api/v3/copy/requests") return J(200, { mode, available: true, requests: [], total: 0 });
      /* sample mode: the other reads go to the run's app (its team, rules and copy, read only); a write never leaves the page */
      if (mode === "sample" && (q.method() === "GET" || /^\/api\/v3\/copy\/(clients|people)$/.test(pa)))
        return r.continue();
      W.other.push(q.method() + " " + pa);
      return J(404, { error: { code: "not-found", message: "not answered in this test" } });
    }
  );
  await p.goto(W.base + "?view=o01-home&nopdl=1&chrome=0", { waitUntil: "load" });
  await p.waitForTimeout(1200);
  if (mode === "real")
    await p.evaluate(
      async ns => {
        const X = window.moonshine.O01X;
        ns.forEach(x => X.needs.push({ ...x, i: X.needs.length }));
        X.save("needs");
        if (window.moonshine.AppStore && window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
      },
      MINE.map((x, j) => ({ ...BASEN, ...x, own: j ? [] : [{ n: "Invented Owner" }] }))
    );
  return W;
}
const go = async (W, view, st) => {
  await W.p.goto(W.base + `?view=${view}&nopdl=1&chrome=0` + (st ? `&state=${st}` : ""), { waitUntil: "load" });
  await W.p.waitForTimeout(1300);
};
const shot = async (W, f) => {
  if (OUT)
    await W.p.screenshot({
      path: path.join(OUT, `${W.mode}-${W.p.viewportSize().width}x${W.p.viewportSize().height}-${f}.png`)
    });
};
const flush = p =>
  p.evaluate(async () => {
    if (window.moonshine.AppStore && window.moonshine.AppStore.flush) await window.moonshine.AppStore.flush();
  });
const today = p =>
  p.evaluate(() => {
    const d = new Date(),
      M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return {
      short: `${d.getDate()} ${M[d.getMonth()]}`,
      iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    };
  });
/* the close and the reopen, as the Needs page stores them (screen-need.ts closeNeeds / reopenNeeds) */
const closeIt = (p, at, iso) =>
  p.evaluate(
    ([at, iso]) => {
      const X = window.moonshine.O01X,
        n = X.needs[at];
      n.closed = {
        outcome: "us",
        label: "Filled by us",
        note: "",
        day: iso,
        at: new Date().toISOString(),
        by: "Test",
        was: n.state || "running"
      };
      n.state = "closed";
      X.save("needs");
    },
    [at, iso]
  );
const reopenIt = (p, at) =>
  p.evaluate(at => {
    const X = window.moonshine.O01X,
      n = X.needs[at];
    n.state = (n.closed && n.closed.was) || "running";
    delete n.closed;
    X.save("needs");
  }, at);
async function blk(name, f) {
  try {
    await f();
  } catch (e) {
    say(false, name + ": the block stopped", String(e).split("\n")[0].slice(0, 220));
  }
}
const txt = (p, sel) =>
  p.evaluate(sel => [...document.querySelectorAll(sel)].map(e => e.innerText.replace(/\s+/g, " ").trim()), sel);

/* ---------- what each screen shows ---------- */
async function readTeam(W) {
  const p = W.p;
  await go(W, "o01-team");
  const r = await p.evaluate(() => {
    const h = document.querySelector("#view .o01tm-hd .tt small"),
      num = l => {
        const k = [...document.querySelectorAll("#view .o01tm-k")].find(
          x => (x.querySelector("small") || {}).innerText === l
        );
        return k ? +k.querySelector(".o01tm-kv b").innerText : null;
      };
    return {
      head: h ? h.innerText.replace(/\s+/g, " ").trim() : null,
      open: h && /(\d+) open needs?\b/.test(h.innerText) ? +/(\d+) open needs?\b/.exec(h.innerText)[1] : null,
      replies: num("Replies"),
      interviews: num("Interviews"),
      names: [...document.querySelectorAll("#view [data-tm-title]")].map(b => b.innerText.trim()),
      more: [...document.querySelectorAll("#view [data-tm-more]")].map(e => e.getAttribute("data-tip")).join("; ")
    };
  });
  if (W.mode === "sample") {
    await go(W, "o01-team", "invite");
    r.share = await txt(p, "#view [data-s-share], .o01tm-inv label.li b");
    r.share = await p.evaluate(() =>
      [...document.querySelectorAll(".o01tm-sh2 label.li b")].map(b => b.innerText.trim())
    );
  }
  return r;
}
async function readInbox(W) {
  const p = W.p;
  await go(W, "o01-inbox");
  const r = {
    empty: await p.evaluate(
      () => !!document.querySelector('#view [data-e29-empty="inbox"]') || !document.querySelector("#view .o01ib-r")
    )
  };
  if (r.empty) return r;
  await p.evaluate(() => {
    document.querySelectorAll("#view .o01ib-r").forEach(x => x);
  }); /* the list as drawn */
  r.lines = await p.evaluate(() =>
    [...document.querySelectorAll("#view .o01ib-fs")].map(f => ({
      nd: (f.querySelector(".nd") || {}).innerText || "",
      pill: (f.querySelector("[data-ib-closed]") || {}).innerText || null,
      cls: (f.querySelector("[data-ib-closed]") || { className: "" }).className
    }))
  );
  await p.click('#view [data-s-menu="need"]');
  await p.waitForTimeout(300);
  r.filter = await p.evaluate(() =>
    [...document.querySelectorAll("#view [data-s-need]")]
      .filter(b => b.dataset.sNeed !== "")
      .map(b => ({
        i: +b.dataset.sNeed,
        t: b.querySelector(".t b").innerText.trim(),
        s: (b.querySelector(".t small") || {}).innerText || "",
        c: +b.querySelector("em").innerText
      }))
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  await go(W, "o01-inbox", "newthread");
  r.ntPick = await p.evaluate(() => [...document.querySelectorAll("[data-s-ntneed]")].map(b => +b.dataset.sNtneed));
  await go(W, "o01-inbox", "application");
  const add = p.locator("#view [data-s-add]").first();
  /* the sample of the run names its threads otherwise: the first thread of the list that is not attached to a need yet (it offers "Add to a need");
     the rows are clicked in the state "application", where a thread opens with its profile (in the first state the profile stays closed) */
  if (!(await add.count())) {
    const rows = p.locator("#view .o01ib-r[data-s-th]");
    for (let i = 0, k = await rows.count(); i < k && !(await add.count()); i++) {
      await rows.nth(i).click();
      await p.waitForTimeout(300);
    }
  }
  if (await add.count()) {
    await add.click();
    await p.waitForTimeout(400);
    r.addPick = await p.evaluate(() => [...document.querySelectorAll("[data-s-pick]")].map(b => +b.dataset.sPick));
    r.addOn = await p.evaluate(() => {
      const b = document.querySelector("[data-s-addok]");
      return b ? { off: b.disabled, t: b.innerText.trim() } : null;
    });
  }
  return r;
}
async function readSeq(W) {
  const p = W.p;
  await go(W, "o01-sequences");
  const r = await p.evaluate(() => {
    const k = l => {
      const x = [...document.querySelectorAll("#view .o01sq-k")].find(
        e => (e.querySelector("small") || {}).innerText === l
      );
      return x ? { v: +x.querySelector("b").innerText, e: (x.querySelector("em") || {}).innerText || "" } : null;
    };
    return {
      empty: !!document.querySelector('#view [data-e29-empty="sequences"]'),
      people: k("People"),
      rows: [...document.querySelectorAll("#view [data-sq-row]")].map(x => ({
        id: x.dataset.sqRow,
        sub: x.querySelector(".o01sq-nm small").innerText.replace(/\s+/g, " ").trim(),
        pill: (x.querySelector("[data-sq-closed]") || {}).innerText || null
      }))
    };
  });
  if (r.empty) return r;
  const s1 = p.locator('#view [data-sq-row="s1"]');
  if (await s1.count()) {
    await s1.click();
    await p.waitForTimeout(400);
    r.addp = await p.evaluate(() => {
      const x = document.querySelector("aside.o01sq-pn [data-sq-addp]");
      return x ? x.disabled : null;
    });
  }
  await go(W, "o01-sequences", "new");
  r.pick = await p.evaluate(() =>
    [...document.querySelectorAll("[data-sq-needfor] option")].map(o => +o.value).filter(v => v >= 0)
  );
  return r;
}
async function readClients(W, client) {
  const p = W.p;
  await go(W, "o01-clients");
  await p.waitForTimeout(600);
  const q = p.locator("[data-t-q]").first();
  if (!(await q.count())) return { table: false };
  await q.fill(client);
  await p.waitForTimeout(500);
  const row = p.locator("[data-t-row]").first();
  if (!(await row.count())) return { table: true, row: false };
  await row.click();
  await p
    .waitForSelector('aside.o01cls-pn [data-cls-sec="needs"], aside.o01cls-pn [data-cls-nores]', { timeout: 8000 })
    .catch(() => {});
  await p.waitForTimeout(300);
  return p.evaluate(() => {
    const s = document.querySelector('aside.o01cls-pn [data-cls-sec="needs"] .cnt');
    return {
      table: true,
      row: true,
      cnt: s ? s.innerText.trim() : null,
      names: [...document.querySelectorAll("aside.o01cls-pn [data-cls-need] .t b")].map(b => b.innerText.trim())
    };
  });
}

/* the Teams tab of the client page (client-tabs-records.ts): each team card names the newest need of the team in Moonshine; a closed one carries its pill */
async function readRecords(W, client) {
  const p = W.p;
  await p.goto(W.base + `?view=o01-client&client=${encodeURIComponent(client)}&nopdl=1&chrome=0`, {
    waitUntil: "load"
  });
  await p
    .waitForFunction(
      () => {
        const s = document.querySelector("#view .scr.v-o01-client");
        return !!s && !s.querySelector(".o01cl2-load");
      },
      null,
      { timeout: 6000 }
    )
    .catch(() => {});
  const tab = p.locator('.o01cl2-menu [data-cl2-tab="teams"]');
  if (!(await tab.count())) return { tab: false };
  await tab.first().evaluate(e => e.click());
  await p.waitForTimeout(500);
  return p.evaluate(() => ({
    tab: true,
    cards: [...document.querySelectorAll("[data-cl2r-team]")].map(c => ({
      team: c.dataset.cl2rTeam,
      need: ((c.querySelector("[data-cl2r-wneed]") || {}).textContent || "").trim(),
      pill: (c.querySelector("[data-cl2r-closed]") || {}).textContent || null
    }))
  }));
}

for (const mode of MODES)
  for (const [w, h] of SIZES) {
    const Z = `${mode} ${w}x${h}`,
      W = await world(mode, w, h),
      p = W.p,
      D = await today(p);
    const T = await p.evaluate(m => {
      const X = window.moonshine.O01X,
        at = m === "real" ? X.needs.findIndex(x => x.need === "Invented Need Alpha") : 0,
        n = X.needs[at];
      return {
        at,
        need: n.need,
        client: n.client,
        isOpen: X.open === n,
        counts: window.moonshine.O01TEAM && window.moonshine.O01TEAM.counts ? window.moonshine.O01TEAM.counts(n) : null
      };
    }, mode);
    const TXT = `Filled by us · ${D.short}`;
    console.log(
      `INFO ${Z} the need closed by this test: place ${T.at}${T.isOpen ? " (the open need of the app)" : ""}; its figures [found, kept, contacted, replied, interviewed, submitted] = ${JSON.stringify(T.counts)}`
    );
    const A = {};
    A.team = await readTeam(W);
    A.inbox = await readInbox(W);
    A.seq = await readSeq(W);
    A.cli = await readClients(W, T.client);
    A.rec = mode === "sample" ? await readRecords(W, T.client) : null;
    console.log(
      `INFO ${Z} before: ${JSON.stringify({ team: { open: A.team.open, replies: A.team.replies, interviews: A.team.interviews, names: A.team.names.length, share: (A.team.share || []).length }, inbox: A.inbox.empty ? "empty" : { lines: A.inbox.lines.length, filter: A.inbox.filter.length }, seq: A.seq.empty ? "empty" : { people: A.seq.people, rows: A.seq.rows.length }, cli: A.cli })}`
    );
    await go(W, "o01-home");
    await closeIt(p, T.at, D.iso);
    await flush(p);
    const B = {};
    B.team = await readTeam(W);
    await go(W, "o01-team");
    await shot(W, "team");
    B.inbox = await readInbox(W);
    await go(W, "o01-inbox");
    await shot(W, "inbox");
    B.seq = await readSeq(W);
    await go(W, "o01-sequences");
    await shot(W, "sequences");
    B.cli = await readClients(W, T.client);
    await shot(W, "clients");
    B.rec = mode === "sample" ? await readRecords(W, T.client) : null;
    if (B.rec) await shot(W, "client-teams");
    const stored = await p.evaluate(at => window.moonshine.O01X.needs[at].state, T.at);
    say(stored === "closed", `${Z} the need is stored closed and stays closed after the reloads`, stored);
    /* R1 Team */
    await blk(`${Z} R1`, async () => {
      /* real mode: the signed-in Team screen is the full screen (head, figures, members), its members read from the server: its header counts the open needs */
      if (mode === "real") {
        say(
          A.team.open !== null && B.team.open === A.team.open - 1,
          `R1 ${Z} real mode: the header's "open needs" counts the open needs only: ${A.team.open} then ${B.team.open}`,
          { before: A.team.head, after: B.team.head }
        );
        return;
      }
      say(
        B.team.open === A.team.open - 1,
        `R1 ${Z} the header's "open needs" counts the open needs only: ${A.team.open} then ${B.team.open}`,
        { before: A.team.head, after: B.team.head }
      );
      const c = T.counts || [0, 0, 0, 0, 0, 0];
      say(
        B.team.replies === A.team.replies - c[3] && B.team.interviews === A.team.interviews - c[4],
        `R1 ${Z} the Replies and Interviews tiles leave the closed need out (${A.team.replies} - ${c[3]}, ${A.team.interviews} - ${c[4]})`,
        { before: [A.team.replies, A.team.interviews], after: [B.team.replies, B.team.interviews] }
      );
      say(
        A.team.names.concat(A.team.more).includes(T.need) &&
          !B.team.names.includes(T.need) &&
          !B.team.more.includes(T.need),
        `R1 ${Z} the Needs of each member list open needs only`,
        { before: A.team.names, after: B.team.names, more: B.team.more }
      );
      say(
        (A.team.share || []).includes(T.need) &&
          !(B.team.share || []).includes(T.need) &&
          B.team.share.length === A.team.share.length - 1,
        `R1 ${Z} PICKER: "Needs to share" of the invite offers open needs only`,
        { before: A.team.share, after: B.team.share }
      );
    });
    /* R2 Inbox */
    await blk(`${Z} R2`, async () => {
      if (mode === "real") {
        say(
          A.inbox.empty && B.inbox.empty,
          `R2 ${Z} real mode: the Inbox holds no thread (the screen draws its empty state), before and after`,
          { before: A.inbox.empty, after: B.inbox.empty }
        );
        return;
      }
      const mine = B.inbox.lines.filter(l => l.nd === T.need);
      say(
        mine.length > 0 &&
          mine.length === A.inbox.lines.filter(l => l.nd === T.need).length &&
          mine.every(l => l.pill === TXT && /\bpill t-ink\b/.test(l.cls)),
        `R2 ${Z} HISTORY: each thread of the closed need stays, its need's name followed by the pill "${TXT}"`,
        { threads: mine.length, first: mine[0] }
      );
      say(
        A.inbox.lines.every(l => !l.pill) && B.inbox.lines.filter(l => l.nd !== T.need).every(l => !l.pill),
        `${Z} R2 a thread of an open need has no pill`,
        B.inbox.lines.filter(l => l.nd !== T.need && l.pill).slice(0, 2)
      );
      const fa = A.inbox.filter,
        fb = B.inbox.filter,
        last = fb[fb.length - 1],
        same = fa
          .filter(x => x.i !== T.at)
          .every(x => {
            const y = fb.find(z => z.i === x.i);
            return y && y.c === x.c;
          });
      say(
        !!last &&
          last.i === T.at &&
          last.s === TXT &&
          last.c === fa.find(x => x.i === T.at).c &&
          fb.slice(0, -1).every(x => x.i !== T.at) &&
          same &&
          fb.length === fa.length,
        `R2 ${Z} NOW: the Need filter lists the open needs, then the closed need that still holds threads, last, with "${TXT}"; every other count is unchanged`,
        { before: fa.map(x => [x.i, x.c]), after: fb.map(x => [x.i, x.s, x.c]) }
      );
      say(
        A.inbox.ntPick.includes(T.at) &&
          !B.inbox.ntPick.includes(T.at) &&
          B.inbox.ntPick.length === A.inbox.ntPick.length - 1,
        `R2 ${Z} PICKER: "New thread" offers open needs only`,
        { before: A.inbox.ntPick, after: B.inbox.ntPick }
      );
      say(
        !!A.inbox.addPick &&
          A.inbox.addPick.includes(T.at) &&
          !!B.inbox.addPick &&
          !B.inbox.addPick.includes(T.at) &&
          B.inbox.addPick.length === A.inbox.addPick.length - 1 &&
          !(B.inbox.addOn && new RegExp(T.need).test(B.inbox.addOn.t)),
        `R2 ${Z} PICKER: "Add to a need" offers open needs only and does not pick the closed need`,
        { before: A.inbox.addPick, after: B.inbox.addPick, button: B.inbox.addOn }
      );
    });
    /* R3 Sequences */
    await blk(`${Z} R3`, async () => {
      if (mode === "real") {
        say(
          A.seq.empty && B.seq.empty,
          `R3 ${Z} real mode: no sequence exists (the screen draws its empty state), before and after`,
          { before: A.seq.empty, after: B.seq.empty }
        );
        return;
      }
      const r0 = A.seq.rows.find(x => x.id === "s1"),
        r1 = B.seq.rows.find(x => x.id === "s1");
      say(
        !!r1 && r1.pill === `Need closed · ${TXT}` && B.seq.rows.length === A.seq.rows.length && !(r0 && r0.pill),
        `R3 ${Z} HISTORY: the line of the sequence whose need is closed stays, with "Need closed · ${TXT}"`,
        { before: r0, after: r1 }
      );
      const s1p = await p.evaluate(() => {
        const s = (window.moonshine.O01SEQ.all() || []).find(x => x.id === "s1");
        return s ? { people: s.people, state: s.state } : null;
      });
      say(
        !!s1p &&
          B.seq.people.v === A.seq.people.v - (s1p.state === "active" ? s1p.people : 0) &&
          /in (\d+) sequences/.test(B.seq.people.e) &&
          +/in (\d+)/.exec(B.seq.people.e)[1] ===
            +/in (\d+)/.exec(A.seq.people.e)[1] - (s1p.state === "active" ? 1 : 0),
        `R3 ${Z} NOW: the People tile of running sequences leaves it out`,
        { before: A.seq.people, after: B.seq.people, s1: s1p }
      );
      say(
        A.seq.addp === false && B.seq.addp === true,
        `R3 ${Z} no control adds people to it: "Add people" is off on its panel`,
        { before: A.seq.addp, after: B.seq.addp }
      );
      say(
        A.seq.pick.includes(T.at) && !B.seq.pick.includes(T.at) && B.seq.pick.length === A.seq.pick.length - 1,
        `R3 ${Z} PICKER: "For the need" of a new sequence offers open needs only`,
        { before: A.seq.pick, after: B.seq.pick }
      );
    });
    /* R4 the list of clients */
    await blk(`${Z} R4`, async () => {
      say(
        !!A.cli.row &&
          A.cli.names.includes(T.need) &&
          !!B.cli.row &&
          !B.cli.names.includes(T.need) &&
          parseInt(B.cli.cnt) === parseInt(A.cli.cnt) - 1,
        `R4 ${Z} NOW: the open needs of the client in its panel are its open needs only (${A.cli.cnt} then ${B.cli.cnt})`,
        { before: A.cli, after: B.cli }
      );
    });
    await blk(`${Z} R4 records`, async () => {
      if (mode === "real") return;
      const c0 = (A.rec.cards || []).find(c => c.need === T.need),
        c1 = (B.rec.cards || []).find(c => c.need === T.need);
      if (!c0) {
        console.log(
          `INFO ${Z} R4 the Teams tab names no card whose newest need is the closed need: ${JSON.stringify(A.rec)}`
        );
        return;
      }
      say(
        !c0.pill && !!c1 && c1.pill === TXT,
        `R4 ${Z} HISTORY: on the client page's Teams tab, the newest need of the team keeps its name and the pill "${TXT}"`,
        { before: c0, after: c1 }
      );
    });
    /* the reopen: every figure is back */
    await go(W, "o01-home");
    await reopenIt(p, T.at);
    await flush(p);
    const C = {};
    C.team = await readTeam(W);
    C.inbox = await readInbox(W);
    C.seq = await readSeq(W);
    C.cli = await readClients(W, T.client);
    const pick = (x, k) => JSON.stringify(x[k]);
    say(
      pick(C.team, "open") === pick(A.team, "open") &&
        pick(C.team, "replies") === pick(A.team, "replies") &&
        pick(C.team, "interviews") === pick(A.team, "interviews") &&
        pick(C.team, "names") === pick(A.team, "names") &&
        pick(C.team, "share") === pick(A.team, "share"),
      `${Z} reopened: every figure of Team is back`,
      {
        before: [A.team.open, A.team.replies, A.team.interviews],
        back: [C.team.open, C.team.replies, C.team.interviews]
      }
    );
    say(
      JSON.stringify(C.inbox) === JSON.stringify(A.inbox),
      `${Z} reopened: every figure of the Inbox is back`,
      C.inbox.empty ? "empty" : { filter: C.inbox.filter.map(x => [x.i, x.c]) }
    );
    say(
      JSON.stringify(C.seq) === JSON.stringify(A.seq),
      `${Z} reopened: every figure of Sequences is back`,
      C.seq.empty ? "empty" : { people: C.seq.people }
    );
    say(JSON.stringify(C.cli) === JSON.stringify(A.cli), `${Z} reopened: the needs of the client are back`, C.cli);
    say(W.outside.length === 0, `${Z} no call outside`, W.outside);
    say(W.errs.length === 0, `${Z} no page error`, W.errs.slice(0, 3));
    if (W.other.length)
      console.log(`INFO ${Z} other /api routes answered 404 by the test: ${[...new Set(W.other)].join(", ")}`);
    await p.close();
  }
clearTimeout(kill);
await b.close();
console.log(bad ? `RESULT ${bad} of ${n} steps BAD` : `RESULT all ${n} steps OK`);
process.exit(bad ? 1 : 0);
