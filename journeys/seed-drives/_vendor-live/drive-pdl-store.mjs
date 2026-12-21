// node drive-pdl-store.mjs   People Data Labs records in the store (T1, T2) and the judge request (T3). Invented people only.
// T1 (nostore=1): one real search answer of 5 records the size of the vendor's example is applied with window.moonshine.O01PDL.apply, then the stored
//    search is copied 40 times inside the shared document of searches, as 40 searches would store it. Measured: the shared document under
//    200 KB, and no document over 1 MB.
// T2 and T3 need the store on: the page is opened with nopdl=1 and the state routes are answered by this test from its own memory
//    (GET /api/v3/state and PUT /api/v3/state/<key>), so nothing reaches the database. The judge route is answered by this
//    test too, and the body the page sends is kept. Every request that leaves localhost is aborted and counted.
// every text replaced by an invented text of the same length, mapped by the route's own mapPerson.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.APP_BASE || "http://localhost:5173/app/ui/index.html";
const pw = await import("@playwright/test");
const b = await (pw.default || pw).chromium.launch({ headless: true });
const kill = setTimeout(() => {
  console.log("HARD TIMEOUT");
  process.exit(3);
}, 200000);
const { mapPerson } = await import(pathToFileURL(path.join(here, "../../server/app/routes/v3/people-search.mjs")).href);
const EX = process.env.APP_PDL_EXAMPLE || path.join(here, "../../../runs/night/lanes/w4/pdl/example-record.md");
const exText = fs.readFileSync(EX, "utf8");
const example = JSON.parse(
  exText
    .slice(exText.indexOf("```json"))
    .replace(/^```json[^\n]*\n/, "")
    .split("\n```")[0]
);
let n = 0;
const invent = v =>
  typeof v === "string"
    ? (`inv${(n++).toString(36)}` + "q".repeat(Math.max(0, v.length))).slice(0, Math.max(v.length, 4))
    : Array.isArray(v)
      ? v.map(invent)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, invent(x)]))
        : v;
const BIRTH = "1979-03-14",
  GENDER = "female";
const records = Array.from({ length: 5 }, (_, i) => ({
  ...invent(example),
  id: "inv-rec-" + i,
  full_name: "invented person " + i,
  first_name: "invented",
  last_name: "person " + i,
  job_title: "contract manager",
  work_email: `person${i}@invented-works.test`,
  personal_emails: [`p${i}.home@invented-mail.test`],
  recommended_personal_email: `p${i}.home@invented-mail.test`,
  mobile_phone: `+44 7700 900003 0${i}`,
  phone_numbers: [`+44 7700 900003 0${i}`],
  profiles: [{ network: "github", url: `github.com/invented-${i}`, username: `invented-${i}` }],
  sex: i === 0 ? GENDER : null,
  birth_date: i === 0 ? BIRTH : null,
  birth_year: i === 0 ? 1979 : null,
  experience: [
    {
      title: { name: "contract manager" },
      company: { name: "invented works" },
      start_date: "2012",
      end_date: null,
      summary: "Led contract and claim work on a metro line."
    },
    ...invent(example.experience || [])
  ]
}));
const people = records.map(r => mapPerson(r));
const exampleBytes = Buffer.byteLength(JSON.stringify(example)),
  recBytes = Buffer.byteLength(JSON.stringify(records[1]));
let bad = 0;
const say = (ok, l, x) => {
  if (!ok) bad++;
  console.log((ok ? "OK  " : "BAD ") + l + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500)));
};
say(
  Math.abs(recBytes - exampleBytes) / exampleBytes < 0.15,
  "the invented records have the size of the vendor's example",
  { example: exampleBytes, invented: recBytes }
);

async function open(query, db, opts = {}) {
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  pg.setDefaultTimeout(6000);
  const out = { outside: [], errs: [], puts: [], judge: [], starts: [], ones: [], putBodies: [], pg };
  pg.on("request", r => {
    const u = new URL(r.url());
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) out.outside.push(r.url());
  });
  pg.on("pageerror", e => out.errs.push(String(e.message).slice(0, 160)));
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  await pg.route(
    u => /^\/api\/app\/v3\/people-search(\/|$)/.test(new URL(u).pathname),
    r => r.abort()
  ); /* search-all: every people-search address refused (this file applies the answers itself) */
  if (db) {
    let ver = 0;
    await pg.route(
      u => new URL(u).pathname === "/api/v3/boot",
      r => r.fulfill({ status: 404, body: "" })
    );
    await pg.route(
      u => {
        const p = new URL(u).pathname;
        return p === "/api/v3/state" || p.startsWith("/api/v3/state/");
      },
      async r => {
        const p = new URL(r.request().url()).pathname;
        if (r.request().method() === "GET" && p === "/api/v3/state") {
          /* as state.mjs: ?skip=<prefix>[,<prefix>] leaves those keys out */
          const skip = (new URL(r.request().url()).searchParams.get("skip") || "").split(",").filter(Boolean);
          const keys = Object.keys(db).filter(k => !skip.some(x => k.startsWith(x)));
          const body = JSON.stringify({
            docs: Object.fromEntries(keys.map(k => [k, db[k]])),
            at: Object.fromEntries(keys.map(k => [k, "t0"])),
            me: { userId: "u-test", email: "member@example.test" }
          });
          out.starts.push({ url: r.request().url(), bytes: Buffer.byteLength(body), keys });
          return r.fulfill({ status: 200, contentType: "application/json", body });
        }
        if (r.request().method() === "GET") {
          /* one key, as state.mjs GET /state/:key */
          const key = decodeURIComponent(p.slice("/api/v3/state/".length));
          out.ones.push(key);
          if (opts.failOne)
            return r.fulfill({
              status: 503,
              contentType: "application/json",
              body: '{"error":{"code":"unavailable","message":"test"}}'
            });
          return db[key]
            ? r.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ key, value: db[key], at: "t0" })
              })
            : r.fulfill({
                status: 404,
                contentType: "application/json",
                body: '{"error":{"code":"not-found","message":"no document under this key"}}'
              });
        }
        if (r.request().method() === "PUT") {
          const key = decodeURIComponent(p.slice("/api/v3/state/".length));
          const body = JSON.parse(r.request().postData() || "{}");
          db[key] = body.value;
          out.puts.push({ key, bytes: Buffer.byteLength(JSON.stringify(body.value)) });
          out.putBodies.push({
            key,
            shape: Object.keys(body).sort().join(","),
            value: Object.keys(body.value || {})
              .sort()
              .join(",")
          });
          return r.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ ok: true, key, at: "t" + ++ver })
          });
        }
        return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
      }
    );
    await pg.route(
      u => new URL(u).pathname === "/api/v3/ai/judge",
      r => {
        out.judge.push(r.request().postData() || "");
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ available: true, stated: true, reading: 7 })
        });
      }
    );
  }
  await pg.route(
    u => {
      const p = new URL(u).pathname;
      return p.startsWith("/api/v3/ai/") && p !== "/api/v3/ai/judge";
    },
    r =>
      r.fulfill({
        status: 503,
        contentType: "application/json",
        body: '{"error":{"code":"unavailable","message":"test"}}'
      })
  );
  await pg.goto(query.startsWith("?") ? BASE + query : BASE + "?view=o01-searches&chrome=0&" + query, {
    waitUntil: "load"
  });
  await pg.waitForTimeout(1000);
  return out;
}
const runAndApply = async pg => {
  await pg.click("[data-c-run]");
  await pg.waitForTimeout(500);
  const ok = await pg.evaluate(
    f => window.moonshine.O01PDL.apply({ source: "people-data-labs", live: true, total: 5, cap: 5, people: f }),
    people
  );
  await pg.waitForTimeout(700);
  return ok;
};
async function profileOf(pg, name) {
  if (await pg.locator("[data-out-group]:not(.on)").count()) {
    await pg.click("[data-out-group]");
    await pg.waitForTimeout(300);
  }
  const row = pg.locator(`.o01tb.ppl [data-sr-person]:has-text("${name}") >> .who .t`);
  if (!(await row.count())) return { rows: await pg.locator(".o01tb.ppl [data-sr-person]").count(), found: false };
  await row.first().click();
  await pg.waitForTimeout(400);
  await pg.click("aside.o01sr-pp [data-sr-full]");
  await pg.waitForTimeout(500);
  const r = await pg.evaluate(() => {
    const bx = document.querySelector("[data-sr-fullbox]");
    if (!bx) return null;
    const c = bx.querySelector('[data-sec="contact"]');
    return {
      contact: c ? c.innerText : null,
      facts: [
        (bx.querySelector(".o01sr-fh .o01sr-facts") || {}).innerText || "",
        (bx.querySelector("[data-pdl-facts]") || { getAttribute: () => "" }).getAttribute("data-tip") || ""
      ]
        .join(" ")
        .trim() /* part F: the fact chips of drawing 28 profile, and the whole birth date in the tip of the gender chip */
    };
  });
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(300);
  return { found: true, ...r };
}
const shows = r =>
  !!r &&
  r.found &&
  !!r.contact &&
  r.contact.includes("person0@invented-works.test") &&
  r.contact.includes("+44 7700 900004") &&
  /Female/.test(r.facts) &&
  /14 March 1979/.test(r.facts);

/* ---- T1 ---- */
{
  const o = await open("nostore=1&state=confirm");
  say((await runAndApply(o.pg)) === true, "T1 the answer of 5 records is applied");
  const m = await o.pg.evaluate(() => {
    const ST = window.moonshine.AppStore,
      X = window.moonshine.O01X,
      all = X.searches,
      it = all.find(s => s && Array.isArray(s.pdlPeople) && s.pdlPeople.length);
    if (!it) return { found: false };
    const copies = Array.from({ length: 39 }, () => JSON.parse(JSON.stringify(it)));
    all.push(...copies);
    const shared = new Blob([JSON.stringify(all)]).size;
    all.splice(all.length - copies.length, copies.length);
    const docs = ST.keys()
      .map(k => ({ k, bytes: new Blob([JSON.stringify(ST.get(k, null))]).size }))
      .sort((a, b) => b.bytes - a.bytes);
    return {
      found: true,
      sharedFor40: shared,
      itemBytes: new Blob([JSON.stringify(it)]).size,
      ownKey: it.pdlRawKey || null,
      largest: docs.slice(0, 3)
    };
  });
  say(
    m.found && m.sharedFor40 < 200 * 1024,
    "T1 after 40 searches of 5 records, the shared document of searches stays under 200 KB",
    m
  );
  say(
    m.found && m.largest.every(d => d.bytes < 1048576) && m.sharedFor40 < 1048576,
    "T1 no document passes 1 MB",
    m.largest
  );
  say(
    m.found && !!m.ownKey && m.largest.some(d => d.k === m.ownKey && d.bytes >= 5 * 0.85 * 11000),
    "T1 the whole records of the search are in their own document",
    { ownKey: m.ownKey, largest: m.largest }
  );
  say(o.outside.length === 0 && o.errs.length === 0, "T1 no request leaves localhost, no page error", {
    outside: o.outside.slice(0, 2),
    errs: o.errs.slice(0, 2)
  });
  await o.pg.close();
}

/* ---- T2: save, reload, open the full profile ---- */
const DB = {};
let firstPuts = [],
  again = "";
{
  const o = await open("nopdl=1&state=confirm", DB);
  await runAndApply(o.pg);
  await o.pg.evaluate(() => window.moonshine.AppStore.flush());
  await o.pg.waitForTimeout(600);
  firstPuts = o.puts.map(p => p.key);
  again = new URL(o.pg.url()).search; /* the page keeps the open search in its address: a reload opens it */
  say(o.puts.length > 0, "T2 the page saved its documents through the store (answered by the test)", [
    ...new Set(firstPuts)
  ]);
  const before = await profileOf(o.pg, "Invented Person 0");
  say(shows(before), "T2 before the reload the full profile shows Contact, gender and birth date", before);
  say(o.outside.length === 0 && o.errs.length === 0, "T2 first page: no request leaves localhost, no page error", {
    outside: o.outside.slice(0, 2),
    errs: o.errs.slice(0, 2)
  });
  await o.pg.close();
}
say(
  /[?&]s=\d+/.test(again) && /nopdl=1/.test(again),
  "T2 the address names the open search, so a reload shows it",
  again
);
{
  const o = await open(again, DB);
  const after = await profileOf(o.pg, "Invented Person 0");
  say(shows(after), "T2 after a reload the full profile still shows Contact, gender and birth date", after);
  const it = ((DB["x.searches"] || {}).d || []).find(s => s && s.pdlPeople);
  say(
    !!it && !it.pdlRaw && !!it.pdlRawKey && !!DB[it.pdlRawKey],
    "T2 the records were read from the search's own document, not from the shared one",
    it
      ? { pdlRaw: !!it.pdlRaw, key: it.pdlRawKey || null, own: !!(it.pdlRawKey && DB[it.pdlRawKey]) }
      : "no stored search"
  );
  say(o.outside.length === 0 && o.errs.length === 0, "T2 reloaded page: no request leaves localhost, no page error", {
    outside: o.outside.slice(0, 2),
    errs: o.errs.slice(0, 2)
  });
  await o.pg.close();
}
/* a search stored before this change: the records inside the shared document (pdlRaw), no own document */
{
  const OLD = JSON.parse(JSON.stringify(DB));
  const it = ((OLD["x.searches"] || {}).d || []).find(s => s && s.pdlPeople);
  if (it && it.pdlRawKey) {
    const own = OLD[it.pdlRawKey] && OLD[it.pdlRawKey].d;
    delete OLD[it.pdlRawKey];
    delete it.pdlRawKey;
    if (own) {
      it.pdlRaw = own.priv || own;
      if (Array.isArray(own.people)) it.pdlPeople = own.people;
    }
  }
  const o = await open(again, OLD);
  const r = await profileOf(o.pg, "Invented Person 0");
  say(
    shows(r),
    "T2 a search stored before this change (records inside the shared document) still opens with Contact, gender and birth date",
    r
  );
  say(o.errs.length === 0, "T2 old search: no page error", o.errs.slice(0, 2));
  await o.pg.evaluate(() => window.moonshine.AppStore.flush());
  await o.pg.waitForTimeout(400);
  const moved = ((OLD["x.searches"] || {}).d || []).find(s => s && s.pdlPeople);
  say(
    !!moved && !moved.pdlRaw && !!moved.pdlRawKey && !!OLD[moved.pdlRawKey],
    "T2 with the store on, the old search's records are moved to their own document once",
    moved ? { pdlRaw: !!moved.pdlRaw, key: moved.pdlRawKey || null } : "no stored search"
  );
  await o.pg.close();
}

/* ---- T3: the judge request ---- */
{
  const o = await open("nopdl=1&state=confirm", {});
  await runAndApply(o.pg);
  const setup = await o.pg.evaluate(() => {
    const X = window.moonshine.O01X,
      c = X.model.crit[0];
    X.model.rules[c.id] = {
      parts: [
        {
          kind: "read",
          key: "j1",
          on: true,
          ask: "Has the person led contract work on large projects?",
          levels: [
            { s: 2, t: "No sign of it" },
            { s: 8, t: "Led it on large projects" }
          ],
          secs: ["exp", "about"]
        }
      ]
    };
    return { crit: c.id, critOK: !!X.critOK(), people: window.moonshine.O01PDL.people().length };
  });
  await o.pg.evaluate(() => window.moonshine.O01X.judge(window.moonshine.O01PDL.people(), window.moonshine.O01X.open));
  await o.pg.waitForTimeout(1500);
  const bodies = o.judge;
  say(bodies.length > 0, "T3 the page sent the judge route at least one request for the people found", {
    bodies: bodies.length,
    setup
  });
  const hits = bodies.filter(
    t =>
      /sex|gender|birth/i.test(t) ||
      t.includes(BIRTH) ||
      t.includes("1979") ||
      /\bfemale\b/i.test(t) ||
      /14 March/.test(t)
  );
  say(
    bodies.length > 0 && hits.length === 0,
    "T3 no judge body holds the person's gender or birth date, under any name or as a value",
    { hits: hits.length, sample: (hits[0] || bodies[0] || "").slice(0, 300) }
  );
  say(o.outside.length === 0 && o.errs.length === 0, "T3 no request leaves localhost, no page error", {
    outside: o.outside.slice(0, 2),
    errs: o.errs.slice(0, 2)
  });
  await o.pg.close();
}

const OWN = Object.keys(DB).filter(k => k.startsWith("x.people-raw."));
say(
  OWN.length === 1 && !!DB["x.searches"],
  "U the saved store of T2 holds one search document and the shared document",
  OWN
);
/* U1: 40 stored searches */
{
  const D40 = JSON.parse(JSON.stringify(DB)),
    it = D40["x.searches"].d.find(s => s && s.pdlRawKey),
    own = D40[it.pdlRawKey];
  for (let i = 0; i < 39; i++) {
    const c = JSON.parse(JSON.stringify(it));
    c.name = "Invented search " + i;
    c.pdlRawKey = "x.people-raw.u1copy" + i;
    c.pdlPeople.forEach(p => {
      p.rawKey = c.pdlRawKey;
    });
    D40["x.searches"].d.push(c);
    D40[c.pdlRawKey] = JSON.parse(JSON.stringify(own));
  }
  const allBytes = Buffer.byteLength(JSON.stringify({ docs: D40 }));
  const o = await open("nopdl=1&state=loaded", D40);
  await o.pg.waitForTimeout(400);
  const st = o.starts[0] || {};
  say(
    o.starts.length === 1 && !(st.keys || []).some(k => k.startsWith("x.people-raw.")) && o.ones.length === 0,
    "U1 at page start no x.pdlraw document is loaded",
    {
      starts: o.starts.length,
      pdlrawAtStart: (st.keys || []).filter(k => k.startsWith("x.people-raw.")).length,
      oneKeyAsks: o.ones.length
    }
  );
  say(st.bytes < 300 * 1024, "U1 with 40 stored searches the start load of the store stays under 300 KB", {
    startBytes: st.bytes,
    everythingBytes: allBytes,
    searches: D40["x.searches"].d.filter(s => s && s.pdlRawKey).length
  });
  say(o.errs.length === 0 && o.outside.length === 0, "U1 no page error, no request leaves localhost", {
    errs: o.errs.slice(0, 2),
    outside: o.outside.slice(0, 2)
  });
  await o.pg.close();
}
/* U2 and U3: reload with the search open */
{
  const D2 = JSON.parse(JSON.stringify(DB));
  /* other saved values of the app (invented), each under its own key, to show they load as before */
  /* keys no screen reads, so the page holds exactly what the store loaded (a screen that reads a key with another version keeps its seed) */
  Object.assign(D2, {
    "ui.u3check": { v: 1, d: { open: 0, note: "invented ui value" } },
    "x.u3weeks": { v: "1.1", d: { labels: ["1 Dec"], linkedin: [3], app: [1], recent: 2 } },
    "x.u3tasks": { v: "1.1", d: [{ t: "Invented task", due: "Today" }] }
  });
  const o = await open(again, D2);
  const st = o.starts[0] || {};
  const want = Object.keys(D2)
    .filter(k => !k.startsWith("x.people-raw."))
    .sort();
  say(
    o.starts.length === 1 && JSON.stringify([...(st.keys || [])].sort()) === JSON.stringify(want),
    "U3 at start the page asks once and gets every other document, same keys",
    { starts: o.starts.length, got: (st.keys || []).length, want: want.length }
  );
  /* each document as the page holds it (read with its own version, as the screens read it) against the stored value */
  const vers = Object.fromEntries(want.map(k => [k, D2[k] && D2[k].v])),
    stored = Object.fromEntries(want.map(k => [k, JSON.stringify(D2[k] && D2[k].d)]));
  const diff = await o.pg.evaluate(
    ([keys, vers, stored]) =>
      keys.filter(k => JSON.stringify(window.moonshine.AppStore.get(k, null, vers[k])) !== stored[k]),
    [want, vers, stored]
  );
  say(diff.length === 0, "U3 every other document is held by the page with its stored value", {
    differ: diff,
    keys: want.length
  });
  const asked0 = o.ones.length;
  const r1 = await profileOf(o.pg, "Invented Person 0");
  const asked1 = o.ones.length;
  /* the panel of the person is still open: open its full profile a second time */
  await o.pg.click("aside.o01sr-pp [data-sr-full]");
  await o.pg.waitForTimeout(500);
  const r2 = await o.pg.evaluate(() => {
    const bx = document.querySelector("[data-sr-fullbox]");
    if (!bx) return null;
    const c = bx.querySelector('[data-sec="contact"]');
    return {
      found: true,
      contact: c ? c.innerText : null,
      facts: [
        (bx.querySelector(".o01sr-fh .o01sr-facts") || {}).innerText || "",
        (bx.querySelector("[data-pdl-facts]") || { getAttribute: () => "" }).getAttribute("data-tip") || ""
      ]
        .join(" ")
        .trim() /* part F: the fact chips of drawing 28 profile, and the whole birth date in the tip of the gender chip */
    };
  });
  await o.pg.keyboard.press("Escape");
  await o.pg.waitForTimeout(300);
  const asked2 = o.ones.length;
  say(asked0 === 0, "U2 before a full profile opens, the search's document is not asked", { asked0 });
  say(
    asked1 === 1 && o.ones[0] === OWN[0] && shows(r1),
    "U2 opening the full profile asks the search's document once, then shows Contact, gender and birth date",
    { asked1, key: o.ones[0], r1 }
  );
  say(asked2 === 1 && shows(r2), "U2 a second open makes no request", { asked2 });
  await o.pg.evaluate(() => {
    window.moonshine.O01X.save("searches");
    return window.moonshine.AppStore.flush();
  });
  await o.pg.waitForTimeout(400);
  const pb = o.putBodies.filter(x => x.key === "x.searches");
  say(
    pb.length >= 1 && pb.every(x => x.shape === "base,value" && x.value === "d,v"),
    "U3 saving is unchanged: a PUT carries { value: { v, d }, base }",
    pb.slice(0, 2)
  );
  say(o.errs.length === 0 && o.outside.length === 0, "U2 no page error, no request leaves localhost", {
    errs: o.errs.slice(0, 2),
    outside: o.outside.slice(0, 2)
  });
  await o.pg.close();
}
/* U4: the search's document cannot be loaded */
{
  const D4 = JSON.parse(JSON.stringify(DB));
  const o = await open(again, D4, { failOne: true });
  const r = await (async () => {
    const row = o.pg.locator('.o01tb.ppl [data-sr-person]:has-text("Invented Person 0") >> .who .t');
    if (!(await row.count())) return { found: false };
    await row.first().click();
    await o.pg.waitForTimeout(400);
    await o.pg.click("aside.o01sr-pp [data-sr-full]");
    await o.pg.waitForTimeout(700);
    return o.pg.evaluate(() => {
      const bx = document.querySelector("[data-sr-fullbox]");
      if (!bx) return null;
      const q = bx.querySelector("[data-full-state]");
      return {
        found: true,
        state: q && q.dataset.fullState,
        line: q && q.innerText,
        contact: !!bx.querySelector('[data-sec="contact"]'),
        facts: [
          (bx.querySelector(".o01sr-fh .o01sr-facts") || {}).innerText || "",
          (bx.querySelector("[data-pdl-facts]") || { getAttribute: () => "" }).getAttribute("data-tip") || ""
        ]
          .join(" ")
          .trim() /* part F: the fact chips of drawing 28 profile, and the whole birth date in the tip of the gender chip */,
        name: (bx.querySelector("h2") || {}).innerText || "",
        text: bx.innerText
      };
    });
  })();
  say(
    !!r && r.found && r.state === "fail" && /could not be loaded/.test(r.line || ""),
    "U4 when the document cannot be loaded, one quiet line says so",
    r && { state: r.state, line: r.line }
  );
  say(
    !!r &&
      r.found &&
      r.name === "Invented Person 0" &&
      !r.contact &&
      !/Female|Born|1979/.test(r.facts) &&
      !/Female|1979/.test(r.text),
    "U4 the profile shows what the list holds and invents nothing (no Contact, no gender, no birth date)",
    r && { name: r.name, contact: r.contact, facts: r.facts }
  );
  say(o.ones.length === 1, "U4 the page asked for the document once on this open, not again and again", {
    asked: o.ones.length
  });
  say(o.errs.length === 0, "U4 no page error", o.errs.slice(0, 2));
  await o.pg.close();
}

{
  const o = await open("nostore=1&state=confirm");
  const crit = [
    { id: "titles", inc: ["Contract manager"], exc: ["Account manager"] },
    { id: "loc", inc: ["Belgium"], exc: ["Wallonia"] },
    { id: "years", inc: ["5 years or more"], range: [5, 30] },
    { id: "yrsco", inc: ["2 to 6 years"], range: [2, 6] },
    { id: "pastco", inc: ["Invented Rail"], exc: ["Invented Bank"] },
    { id: "school", inc: ["Invented University"], exc: [] },
    { id: "level", inc: ["Senior"], exc: ["Entry"] },
    { id: "csize", inc: ["51 to 200"], exc: [] },
    { id: "spot", inc: ["Open to work"], exc: [] },
    { id: "rules", inc: [], exc: ["Works at the client"] }
  ];
  const body = await o.pg.evaluate(c => window.moonshine.O01PDL.body(c), crit);
  const f = (body && body.criteria && body.criteria.fields) || null;
  say(
    !!f && ["titles", "loc", "years", "yrsco", "pastco", "school", "level", "csize", "spot"].every(id => f[id]),
    "V1 the body the page builds carries every field of the search",
    f && Object.keys(f)
  );
  say(
    !!f &&
      JSON.stringify(f.titles) ===
        JSON.stringify({ inc: ["Contract manager"], exc: ["Account manager"], range: null }) &&
      JSON.stringify(f.loc.exc) === JSON.stringify(["Wallonia"]) &&
      JSON.stringify(f.pastco.exc) === JSON.stringify(["Invented Bank"]),
    "V1 each field carries its included and left-out values",
    f && { titles: f.titles, loc: f.loc, pastco: f.pastco }
  );
  say(
    !!f && JSON.stringify(f.yrsco.range) === "[2,6]" && JSON.stringify(f.years.range) === "[5,null]",
    "V1 a range carries both ends; a range up to the top of its scale has an open top",
    f && { yrsco: f.yrsco.range, years: f.years.range }
  );
  say(
    !!f && !f.rules,
    "V1 the rules of contact are not sent as a search field (Moonshine applies them)",
    f && Object.keys(f)
  );
  say(
    !!body &&
      JSON.stringify(body.criteria.titles) === '["Contract manager"]' &&
      JSON.stringify(body.criteria.locations) === '["Belgium"]' &&
      body.criteria.yearsMin === 5 &&
      !("size" in body),
    "V1 the old keys of the body are still there",
    body && {
      titles: body.criteria.titles,
      locations: body.criteria.locations,
      yearsMin: body.criteria.yearsMin,
      size: body.size
    }
  );
  await o.pg.click("[data-c-run]");
  await o.pg.waitForTimeout(500);
  await o.pg.evaluate(
    f2 =>
      window.moonshine.O01PDL.apply({
        source: "people-data-labs",
        live: true,
        total: 5,
        cap: 5,
        people: f2,
        notSearched: [
          { id: "spot", label: "Spotlights" },
          { id: "emp", label: "Employment type" }
        ]
      }),
    people
  );
  await o.pg.waitForTimeout(700);
  const line = await o.pg.evaluate(() => [...document.querySelectorAll("[data-not-searched]")].map(e => e.innerText));
  say(
    line.length === 1 && line[0] === "Not used by this search: Spotlights, Employment type.",
    "V5 the search screen shows one quiet line naming the fields not searched",
    line
  );
  await o.pg.close();
}
{
  const o = await open("nostore=1&state=confirm");
  await o.pg.click("[data-c-run]");
  await o.pg.waitForTimeout(500);
  await o.pg.evaluate(
    f2 =>
      window.moonshine.O01PDL.apply({
        source: "people-data-labs",
        live: true,
        total: 5,
        cap: 5,
        people: f2,
        notSearched: []
      }),
    people
  );
  await o.pg.waitForTimeout(700);
  const n = await o.pg.locator("[data-not-searched]").count();
  say(n === 0, "V5 when every field was searched, no line is shown (nothing invented)", { lines: n });
  say(o.errs.length === 0, "V5 no page error", o.errs.slice(0, 2));
  await o.pg.close();
}

{
  const o = await open("nostore=1&state=confirm");
  await o.pg.click("[data-c-run]");
  await o.pg.waitForTimeout(500);
  await o.pg.evaluate(
    f2 =>
      window.moonshine.O01PDL.apply({
        source: "people-data-labs",
        live: true,
        total: 5,
        cap: 5,
        people: f2,
        notSearched: [
          { id: "func", label: "Function", values: ["General Business", "Other"] },
          { id: "spot", label: "Spotlights" }
        ]
      }),
    people
  );
  await o.pg.waitForTimeout(700);
  const line = await o.pg.evaluate(() => [...document.querySelectorAll("[data-not-searched]")].map(e => e.innerText));
  say(
    line.length === 1 && line[0] === "Not used by this search: Function (General Business, Other), Spotlights.",
    "W2 the quiet line names a function value the vendor has no role for",
    line
  );
  say(o.errs.length === 0, "W2 no page error", o.errs.slice(0, 2));
  await o.pg.close();
}

await b.close();
clearTimeout(kill);
console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all steps OK");
process.exit(bad ? 1 : 0);
