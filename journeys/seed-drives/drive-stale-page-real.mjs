// its real 409 and the page's real merge. REAL_BASE: the app served in front of the local server (frozen-serve.mjs <tree>/public <port> 4011 ...).
// Every document is read and written in a test scope of the store (?store=<scope>, store.js; ?scope= on the state route, server/app/routes/v3/
// state.mjs): the shared invented documents are never read or written. Played in the page (never reaching any server): every AI, people-search,
// PDL and Unipile route (503); a request to another host is aborted and counted. Invented needs only. Last line: "<ok>/<n> OK, <bad> BAD".
import "./lib/env.mjs";
import path from "node:path";
const REALB = process.env.REAL_BASE || "http://localhost:5468/app/ui/index.html",
  SCOPE = process.env.SCOPE || ("rc" + Date.now().toString(36)).slice(0, 20);
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 300000);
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
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 600))
  );
};
const bag = { errs: [], outside: [], played: [], c409: 0, puts: [] };
const BASEN = {
  clientTeam: "Invented team",
  closes: "11 December",
  col: "",
  contacted: 0,
  domain: "",
  found: 0,
  g: 0,
  interview: 0,
  kept: 0,
  last_run: "",
  mine: true,
  new: 0,
  own: [],
  replied: 0,
  state: "running",
  submitted: 0,
  team: "",
  tone: "soft",
  week: 0,
  started: true
};
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
async function page() {
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", e => bag.errs.push(String(e.message).slice(0, 200)));
  await p.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => {
      bag.outside.push(new URL(r.request().url()).hostname);
      r.abort();
    }
  );
  await p.route(
    u => /^\/api\/app\/v3\/(ai\/|people-search|pdl|unipile)/.test(new URL(u).pathname),
    r => {
      bag.played.push(r.request().method() + " " + new URL(r.request().url()).pathname);
      r.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "unavailable", message: "played in this test" } })
      });
    }
  );
  p.on("response", r => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/api/v3/state/") && r.request().method() === "PUT") {
      bag.puts.push(r.status());
      if (r.status() === 409) bag.c409++;
    }
  });
  return p;
}
const go = async (p, view) => {
  await p.goto(REALB + `?view=${view}&nopdl=1&chrome=0&store=${SCOPE}`, { waitUntil: "load" });
  await p.waitForTimeout(1500);
};
const flush = p => p.evaluate(() => window.moonshine.AppStore.flush());
const read = (p, key) =>
  p.evaluate(
    async ([k, s]) => {
      const r = await fetch(`/api/v3/state/${k}?scope=${s}`);
      return r.ok ? await r.json() : { status: r.status };
    },
    [key, SCOPE]
  );
const names = v => ((v && v.value && v.value.d) || []).map(x => x && x.need);
try {
  const A = await page();
  await go(A, "o01-home");
  const st0 = await A.evaluate(() => ({
    off: window.moonshine.AppStore.off,
    scope: window.moonshine.AppStore.scope,
    online: window.moonshine.AppStore.online(),
    real: !!(window.moonshine.O01X && window.moonshine.O01X.real),
    n: window.moonshine.O01X.needs.filter(Boolean).length
  }));
  say(
    !st0.off && st0.scope && st0.online && st0.n === 0,
    `setup: the page reads the test scope "${SCOPE}" of the real server (empty)`,
    st0
  );
  await A.evaluate(
    async ns => {
      const X = window.moonshine.O01X;
      ns.forEach(x => X.needs.push({ ...x, i: X.needs.length }));
      X.save("needs");
      X.searches.push({
        name: "Invented search of real need 1",
        src: "LinkedIn",
        ic: "search",
        sched: "Once",
        found: 0,
        fresh: 0,
        state: "Done",
        need: 0,
        at: "2026-12-08T09:00:00.000Z"
      });
      X.save("searches");
      X.ui.open = 2;
      X.save("ui");
      await window.moonshine.AppStore.flush();
    },
    [1, 2, 3].map(k => ({ ...BASEN, need: "Invented Real Need " + k, client: "Invented Client R" }))
  );
  await go(A, "o01-needs"); /* A reads the 3 needs back from the server */
  say(
    JSON.stringify(names(await read(A, "x.needs"))) ===
      JSON.stringify(["Invented Real Need 1", "Invented Real Need 2", "Invented Real Need 3"]) &&
      (await A.evaluate(() => window.moonshine.O01X.needs.filter(Boolean).length)) === 3,
    "page A read 3 needs from the real server"
  );
  const B = await page();
  await go(B, "o01-needs");
  const del = await B.evaluate(async s => {
    const g = await fetch(`/api/v3/state/x.needs?scope=${s}`),
      j = await g.json();
    const r = await fetch(`/api/v3/state/x.needs?scope=${s}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: { v: j.value.v, d: [] }, base: j.at, gen: window.moonshine.AppStore.gen })
    });
    return r.status;
  }, SCOPE);
  say(
    del === 200 && names(await read(B, "x.needs")).length === 0,
    "page B removed the 3 needs through the real state route",
    { del }
  );
  const c0 = bag.c409;
  await A.evaluate(async () => {
    const X = window.moonshine.O01X,
      i = X.needs.length;
    X.needs.push({
      ...JSON.parse(JSON.stringify(X.needs.find(Boolean))),
      ...(window.moonshine.AppStore.NID ? { [window.moonshine.AppStore.NID]: window.moonshine.AppStore.uid() } : {}),
      /* a new need gets its own uid, as O01NEEDTPL.blank gives it */ need: "Invented Real New Need",
      client: "Invented Client R",
      i
    });
    X.ui.open = i;
    X.save("needs");
    X.save("ui");
    await window.moonshine.AppStore.flush();
  });
  await A.waitForTimeout(1200);
  await flush(A);
  const s1 = names(await read(A, "x.needs")),
    sr = ((await read(A, "x.searches")).value || {}).d || [],
    open = await A.evaluate(() => {
      const X = window.moonshine.O01X;
      return { open: X.open && X.open.need, stored: X.needs.indexOf(X.open) > -1, place: X.ui.open };
    });
  say(bag.c409 > c0, "page A's save met the real server's 409", { c409: bag.c409 - c0, puts: bag.puts });
  say(JSON.stringify(s1) === JSON.stringify(["Invented Real New Need"]), "the real store holds the new need once", s1);
  say(
    open.stored && open.open === "Invented Real New Need" && open.place === 0,
    "A's open need is the stored new need at its place",
    open
  );
  const vs = sr.filter(s => s && /real need 1/.test(s.name));
  say(
    vs.length === 1 && vs[0].need === null,
    "the search of a vanished need names no need (need null) in the real store",
    vs
  );
  /* both sides add after the base's end: B reads the current list and adds z; A (whose copy is older) adds y */
  await go(B, "o01-needs");
  await B.evaluate(async () => {
    const X = window.moonshine.O01X;
    X.needs.push({
      ...JSON.parse(JSON.stringify(X.needs.find(Boolean))),
      ...(window.moonshine.AppStore.NID ? { [window.moonshine.AppStore.NID]: window.moonshine.AppStore.uid() } : {}),
      /* a new need gets its own uid, as O01NEEDTPL.blank gives it */ need: "Invented Real Need z",
      i: X.needs.length
    });
    X.save("needs");
    await window.moonshine.AppStore.flush();
  });
  const c1 = bag.c409;
  await A.evaluate(async () => {
    const X = window.moonshine.O01X;
    X.needs.push({
      ...JSON.parse(JSON.stringify(X.needs.find(Boolean))),
      ...(window.moonshine.AppStore.NID ? { [window.moonshine.AppStore.NID]: window.moonshine.AppStore.uid() } : {}),
      /* a new need gets its own uid, as O01NEEDTPL.blank gives it */ need: "Invented Real Need y",
      i: X.needs.length
    });
    X.save("needs");
    await window.moonshine.AppStore.flush();
  });
  await A.waitForTimeout(800);
  await flush(A);
  const s2 = names(await read(A, "x.needs"));
  say(
    bag.c409 > c1 &&
      JSON.stringify(s2) === JSON.stringify(["Invented Real New Need", "Invented Real Need z", "Invented Real Need y"]),
    "both added: the real store holds each added need once (new, z, y)",
    { s2, c409: bag.c409 - c1 }
  );
  await A.evaluate(async () => {
    window.moonshine.O01X.save("needs");
    await window.moonshine.AppStore.flush();
  });
  await B.evaluate(async () => {
    window.moonshine.O01X.save("needs");
    await window.moonshine.AppStore.flush();
  });
  const s3 = names(await read(A, "x.needs"));
  say(JSON.stringify(s3) === JSON.stringify(s2), "both pages save again: no growth", s3);
} catch (e) {
  say(false, "the run stopped", String(e).split("\n")[0].slice(0, 300));
}
say(bag.errs.length === 0, "no page error", bag.errs.slice(0, 3));
say(
  bag.outside.length === 0,
  `no request left the machine; played in the page: ${JSON.stringify([...new Set(bag.played)])}`,
  bag.outside.slice(0, 3)
);
console.log("scope " + SCOPE);
clearTimeout(kill);
await b.close();
console.log(`${n - bad}/${n} OK, ${bad} BAD`);
process.exit(bad ? 1 : 0);
