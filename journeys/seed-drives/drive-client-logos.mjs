// really important"; "performance is important").
// Real mode over the invented database (APP_BASE, default the front on port 5189, `real=1&nopdl=1`); the sample step on APP_SAMPLE (port 5200, nostore=1).
// The long list of L6 is 400 invented client lines answered here on the clients route.
// The two server answers are faked in the page, exactly as their contract says:
//   GET /api/v3/copy/logos/kept   { mode, available, kept: [[clientId, at, name], ...] }
//   GET /api/v3/copy/logo?client=<clientId>&v=<at>   a tiny true PNG (48x24), or 404 in the failing step
// Three invented needs are put into the start answer (x.needs) on the clients of the first three lines of the clients list: the first and the
// third have a kept picture, the second has none. Every save is answered here (nothing is written), every CRM read answers { available: false },
// and every address outside this Mac is refused.
// Steps (the brief's bar): L1 the clients list, the client page's header, the side bar's client lines, a need's header and its client card show the
// kept picture in the box of the letter tile; L2 a client with no kept picture keeps its letter and no picture is asked for it; L3 a failing picture
// gives the letter back, no page error; L4 the kept list is asked once per page load, after the first paint, never synchronously; L5 sample mode
// asks nothing and shows as before; L6 lazy and async pictures, the app's easing, still under reduced motion, a list of 1,624 lines asks only the
// pictures near the screen; L7 0 page errors at 1440x900 and 1280x800.
// OLD=1 serves the 67ca29f files (data.js, screen.css, screen-clients.js, shell.js) to the browser to prove the steps go red there.
// BREAK=sample serves a data.js that asks the kept list in sample mode too (L5 must go red); BREAK=error one whose picture code throws (L7 must go red).
// SHOTS=<dir> writes the pictures. Last line: "drive-client-logos: ALL OK (<n> checks)" or "drive-client-logos: <k> BAD of <n> checks".
import "./lib/env.mjs";
import path from "node:path";
import fs from "node:fs";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const BASE = process.env.APP_BASE || "http://localhost:5189/app/ui/index.html";
const SBASE = process.env.APP_SAMPLE || "http://localhost:5200/app/ui/index.html";
const ORIGIN = new URL(BASE).origin,
  SHOTS = process.env.SHOTS || "",
  OLD = process.env.OLD === "1";
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  REPO = path.resolve(HERE, "../..");
const pw = await import("playwright");
const { chromium } = pw.default || pw;
const kill = setTimeout(() => {
  console.log("drive-client-logos: HARD TIMEOUT");
  process.exit(3);
}, 280000);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let bad = 0,
  n = 0;
const say = (ok, l, x) => {
  n++;
  if (!ok) bad++;
  console.log(
    (ok ? "OK   " : "BAD  ") +
      String(n).padStart(3) +
      " " +
      l +
      (ok || x === undefined ? "" : " -> " + JSON.stringify(x).slice(0, 400))
  );
  return ok;
};

/* ---- a tiny true PNG: 48x24, a dark bar and a blue bar (a wide logo) ---- */
const CRC = Array.from({ length: 256 }, (_, k) => {
  let c = k;
  for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = b => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (t, d) => {
  const l = Buffer.alloc(4);
  l.writeUInt32BE(d.length);
  const td = Buffer.concat([Buffer.from(t), d]),
    c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([l, td, c]);
};
const PNG = (() => {
  const W = 48,
    H = 24,
    raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = y * (W * 4 + 1) + 1 + x * 4,
        blue = x >= 26;
      raw[o] = blue ? 0 : 20;
      raw[o + 1] = blue ? 120 : 24;
      raw[o + 2] = blue ? 215 : 30;
      raw[o + 3] = y > 3 && y < 20 ? 255 : 0;
    }
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(W, 0);
  ih.writeUInt32BE(H, 4);
  ih[8] = 8;
  ih[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ih),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
})();

const b = await chromium.launch({ headless: true });
/* ---- the invented clients of the real-mode database (read once, here, from a signed-in page: the copy routes ask for a session) ---- */
const ALL = await (async () => {
  const ctx = await b.newContext(),
    pg = await ctx.newPage();
  await pg.goto(ORIGIN + "/app/ui/index.html?view=o01-home&nopdl=1", { waitUntil: "load" });
  const all = await pg.evaluate(async () => {
    const out = [];
    for (let off = 0; ; off += 200) {
      const a = await (
        await fetch("/api/v3/copy/clients", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ offset: off, limit: 200 })
        })
      ).json();
      const c = (a && a.clients) || [];
      out.push(...c);
      if (c.length < 200 || out.length >= (a.total || 0)) return out;
    }
  });
  await ctx.close();
  return all;
})();
console.log(`${ALL.length} invented clients in the copy of ${ORIGIN}; OLD=${OLD ? 1 : 0}`);
const OLDF = {};
if (OLD)
  for (const f of ["data.js", "screen.css", "screen-clients.js", "shell.js"])
    OLDF[f] = execFileSync("git", ["-C", REPO, "show", "67ca29f:public/app/ui/" + f], {
      maxBuffer: 1 << 26
    }).toString();
const AT = "2026-12-06";

/* one page: the routes of the test, then the address. opt: kept (list of [id, at, name]), fail (the picture answers 404), needs, vp, reduced */
async function open(url, opt = {}) {
  const ctx = await b.newContext({
    viewport: opt.vp || { width: 1440, height: 900 },
    reducedMotion: opt.reduced ? "reduce" : "no-preference"
  });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  const R = { kept: [], logo: [], errs: [], sync: [] };
  pg.on("pageerror", e => R.errs.push(String(e.message).slice(0, 200)));
  await pg.addInitScript(() => {
    window.__sync = [];
    const o = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u, a) {
      if (a === false) window.__sync.push(String(u));
      return o.apply(this, arguments);
    };
  });
  await pg.route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname),
    r => r.abort()
  );
  if (OLD)
    await pg.route(
      u => {
        const m = /\/app\/app\/ui\/([a-z-]+\.(?:js|css))$/.exec(new URL(u).pathname);
        return !!m && m[1] in OLDF;
      },
      r => {
        const f = /([a-z-]+\.(?:js|css))$/.exec(new URL(r.request().url()).pathname)[1];
        return r.fulfill({
          status: 200,
          contentType: f.endsWith(".css") ? "text/css" : "application/javascript",
          body: OLDF[f]
        });
      }
    );
  const BRK = {
    sample: ['ON = MD.mode === "real" && !!ST && !ST.off', "ON = true"],
    error: ["const load = el => {", 'const load = el => { setTimeout(() => { throw new Error("broken on purpose"); });']
  }[process.env.BREAK || ""];
  if (BRK)
    await pg.route(
      u => /\/app\/app\/ui\/data\.js$/.test(new URL(u).pathname),
      async r => {
        const a = await r.fetch(),
          t = await a.text();
        if (!t.includes(BRK[0])) {
          console.log("BREAK: text not found");
          process.exit(2);
        }
        return r.fulfill({ response: a, body: t.replace(BRK[0], BRK[1]) });
      }
    );
  await pg.route(
    u => new URL(u).pathname.startsWith("/api/"),
    async r => {
      const q = r.request(),
        u = new URL(q.url()),
        p = u.pathname,
        m = q.method();
      const json = (o, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o) });
      if (p === "/api/v3/copy/logos/kept") {
        R.kept.push({ kind: q.resourceType(), t: Date.now() });
        return json({ mode: "real", available: true, kept: opt.kept || [] });
      }
      if (p === "/api/v3/copy/logo") {
        R.logo.push(u.searchParams.get("client") + "|" + u.searchParams.get("v"));
        return opt.fail
          ? r.fulfill({ status: 404, body: "" })
          : r.fulfill({
              status: 200,
              contentType: "image/png",
              headers: { "cache-control": "public, max-age=31536000, immutable" },
              body: PNG
            });
      }
      if (p === "/api/v3/copy/clients" && opt.many) {
        const bq = JSON.parse(q.postData() || "{}"),
          o = Math.max(0, +bq.offset || 0),
          l = Math.min(200, bq.limit == null ? (bq.rest ? 5000 : 50) : +bq.limit);
        return json({
          mode: "real",
          available: true,
          total: opt.many.length,
          offset: o,
          limit: l,
          clients: opt.many.slice(o, o + l)
        });
      }
      if (p.startsWith("/api/v3/crm/"))
        return json({ mode: "real", available: false, reason: "live CRM is closed in this test" });
      if (p.startsWith("/api/v3/state/") && m === "PUT") return json({ ok: true, at: String(Date.now()) });
      if ((p === "/api/v3/boot" || p === "/api/v3/state") && m === "GET" && opt.needs) {
        const a = await r.fetch();
        let j = null;
        try {
          j = await a.json();
        } catch (e) {
          j = null;
        }
        if (j && j.docs) {
          j.docs["x.needs"] = { v: "1.2", d: opt.needs };
          delete j.docs["x.ui"];
        }
        return r.fulfill({ status: a.status(), contentType: "application/json", body: JSON.stringify(j) });
      }
      return r.continue();
    }
  );
  await pg.goto(url, { waitUntil: "load" });
  await pg.waitForLoadState("networkidle", { timeout: 12000 }).catch(() => {});
  await pg.waitForTimeout(900);
  return { ctx, pg, R };
}
const shot = async (pg, name) => {
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, name + ".png") });
};
/* the kept pictures in a part of the page: per picture its address, natural width, opacity, and whether its box is the box of its tile */
const pics = (pg, sel) =>
  pg.evaluate(
    sel =>
      [...document.querySelectorAll(sel)].map(e => {
        const t = e.closest(".tile"),
          a = e.getBoundingClientRect(),
          c = t && t.getBoundingClientRect(),
          cs = getComputedStyle(e),
          tb = t ? parseFloat(getComputedStyle(t).borderTopWidth) || 0 : 0;
        return {
          src: e.getAttribute("src"),
          nw: e.naturalWidth,
          op: +cs.opacity,
          w: Math.round(a.width),
          h: Math.round(a.height),
          tw: c ? Math.round(c.width - 2 * tb) : -1,
          th: c ? Math.round(c.height - 2 * tb) : -1,
          lazy: e.getAttribute("loading"),
          dec: e.getAttribute("decoding"),
          iv:
            a.bottom > 0 &&
            a.top < innerHeight &&
            a.right > 0 &&
            a.left < innerWidth &&
            (!t || !t.checkVisibility || t.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        }; /* on the screen and in a shown part (a tab not open is not) */
      }),
    sel
  );
const good = (ps0, id) => {
  const ps = ps0.filter(p => p.iv);
  return (
    ps.length > 0 &&
    ps.every(p => {
      const u = p.src ? new URL(p.src, "http://x") : null;
      return (
        u &&
        u.pathname === "/api/v3/copy/logo" &&
        u.searchParams.get("client") === id &&
        u.searchParams.get("v") === AT &&
        p.nw > 0 &&
        p.op > 0.95 &&
        Math.abs(p.w - p.tw) <= 1 &&
        Math.abs(p.h - p.th) <= 1
      );
    })
  );
}; /* the pictures on the screen; one off the screen is not asked yet (lazy) */
const letters = (pg, sel) =>
  pg.evaluate(
    sel =>
      [...document.querySelectorAll(sel)].map(t => ({
        txt: t.textContent.trim(),
        pic: !!t.querySelector(".o01lg-i"),
        vis: t.getBoundingClientRect().width > 0
      })),
    sel
  );
const U = (q, base = BASE) => `${base}?${q}&real=1&nopdl=1`;

/* L6: a long list of invented client lines (the copy of the sample has few clients), in the shape of the copy route's lines */
const MANY = Array.from({ length: 400 }, (_, i) => ({
  ...ALL[0],
  id: "company:invented-" + i,
  crmNumber: "invented-" + i,
  name: "Invented Client " + String(i).padStart(3, "0")
}));
/* ---- the clients of the first three lines of the list, as the page shows them ---- */
const first = await open(U("view=o01-clients"), { kept: [] });
await first.pg.waitForSelector(".o01cls-page [data-t-row]").catch(() => {});
const ROWS = await first.pg.evaluate(() =>
  [...document.querySelectorAll(".o01cls-page [data-t-row]")].slice(0, 3).map(r => r.getAttribute("data-t-row"))
);
await first.ctx.close();
const C3 = ROWS.map(id => ALL.find(c => c.id === id)).filter(Boolean);
if (C3.length < 3) {
  console.log("drive-client-logos: BLOCKED, the clients list showed " + C3.length + " lines");
  process.exit(2);
}
console.log("the three clients: " + C3.map(c => `${c.id} "${c.name}"`).join(", "));
const KEPT = [
  [C3[0].id, AT, C3[0].name],
  [C3[2].id, AT, C3[2].name]
];
/* three needs in the shape of the sample needs, one per client; the second client's need is the open one in no step */
const seedNeeds = await (async () => {
  const s = await open(`${SBASE}?view=o01-needs&nostore=1&nopdl=1`);
  const ns = await s.pg.evaluate(() =>
    JSON.parse(JSON.stringify((window.moonshine.O01X || window.moonshine.O01(window.moonshine.APP)).needs.slice(0, 3)))
  );
  await s.ctx.close();
  return ns;
})();
const NEEDS = seedNeeds.map((x, i) => ({
  ...x,
  i,
  g: i,
  client: C3[i].name,
  clientTeam: "Team " + (i + 1),
  domain: "",
  tone: ["ink", "blue", "soft"][i],
  critOK: undefined
}));
const RO = { kept: KEPT, needs: NEEDS };
const enc = s => encodeURIComponent(s);

for (const [W, H] of [
  [1440, 900],
  [1280, 800]
]) {
  const vp = { width: W, height: H },
    errs = [];
  console.log(`--- ${W}x${H}`);
  /* L1 + L2 the clients list */
  let o = await open(U("view=o01-clients"), { ...RO, vp });
  errs.push(...o.R.errs);
  await shot(o.pg, `${W}-clients-list`);
  say(
    good(await pics(o.pg, `.o01cls-page [data-t-row="${C3[0].id}"] .o01lg-i`), C3[0].id),
    `L1 ${W} clients list: the line of "${C3[0].name}" shows its kept picture in the box of its letter tile`,
    await pics(o.pg, `.o01cls-page [data-t-row="${C3[0].id}"] img`)
  );
  say(
    good(await pics(o.pg, `.o01cls-page [data-t-row="${C3[2].id}"] .o01lg-i`), C3[2].id),
    `L1 ${W} clients list: the line of "${C3[2].name}" too`,
    await pics(o.pg, `.o01cls-page [data-t-row="${C3[2].id}"] img`)
  );
  {
    const l = await letters(o.pg, `.o01cls-page [data-t-row="${C3[1].id}"] .tile`);
    say(
      l.length >= 1 &&
        l.every(t => !t.pic) &&
        l[0].vis &&
        l[0].txt === (C3[1].name[0] || "").toUpperCase() &&
        !o.R.logo.some(x => x.startsWith(C3[1].id + "|")),
      `L2 ${W} clients list: "${C3[1].name}" (no kept picture) keeps its letter tile and no picture is asked for it`,
      { l, asked: o.R.logo }
    );
  }
  say(
    o.R.kept.length === 1 && o.R.kept[0].kind === "fetch",
    `L4 ${W} clients list: the kept list is asked once, by a background request (${o.R.kept.length})`,
    o.R.kept
  );
  {
    const t = await o.pg.evaluate(() => {
      const fp = performance.getEntriesByType("paint").map(e => e.startTime);
      const k = performance.getEntriesByType("resource").find(e => /copy\/logos\/kept/.test(e.name));
      return {
        paint: fp.length ? Math.min(...fp) : null,
        kept: k ? k.startTime : null,
        sync: window.__sync.filter(u => /logos\/kept/.test(u))
      };
    });
    say(
      t.paint != null && t.kept != null && t.kept > t.paint && !t.sync.length,
      `L4 ${W} clients list: the kept list is asked after the first paint (${t.paint && Math.round(t.paint)} ms), at ${t.kept && Math.round(t.kept)} ms, never synchronously`,
      t
    );
  }
  /* the side bar's client lines (drawn on every real-mode page with a need) */
  say(
    good(await pics(o.pg, `.o01cl-c[data-sb-c="${C3[0].name}"] .o01lg-i`), C3[0].id),
    `L1 ${W} side bar: the client line of "${C3[0].name}" shows its kept picture in the box of its letter tile`,
    await pics(o.pg, `.o01cl-c[data-sb-c="${C3[0].name}"] img`)
  );
  {
    const l = await letters(o.pg, `.o01cl-c[data-sb-c="${C3[1].name}"] .tile`);
    say(l.length === 1 && !l[0].pic, `L2 ${W} side bar: the client line of "${C3[1].name}" keeps its letter tile`, l);
  }
  /* L6 a list of 1,624 lines: only the pictures near the screen are asked; lazy and async; the app's easing */
  await o.ctx.close();
  o = await open(U("view=o01-clients"), { ...RO, many: MANY, kept: MANY.map(c => [c.id, AT, c.name]), vp });
  errs.push(...o.R.errs);
  {
    const v = await o.pg.evaluate(() => {
      const rs = [...document.querySelectorAll(".o01cls-page [data-t-row]")],
        s = document.querySelector("#view .scr"),
        sr = s ? s.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      const top = Math.max(0, sr.top),
        bot = Math.min(innerHeight, sr.bottom);
      return {
        drawn: rs.length,
        view: rs.filter(r => {
          const b = r.getBoundingClientRect();
          return b.bottom > top && b.top < bot;
        }).length
      };
    });
    const asked = new Set(o.R.logo).size,
      ps = await pics(o.pg, ".o01lg-i");
    say(
      v.view > 0 && asked >= v.view && asked <= v.view + 10,
      `L6 ${W} clients list of ${MANY.length} lines, all with a kept picture: ${asked} pictures asked for ${v.view} lines in view (${v.drawn} drawn; a margin of at most 10)`,
      { asked, ...v }
    );
    say(
      ps.length > 0 && ps.every(p => p.lazy === "lazy" && p.dec === "async"),
      `L6 ${W} every picture carries loading="lazy" and decoding="async" (${ps.length})`,
      ps.slice(0, 3)
    );
    const tr = await o.pg.evaluate(() => {
      const e = document.querySelector(".o01lg-i");
      if (!e) return null;
      const cs = getComputedStyle(e),
        p = document.createElement("i");
      p.style.transitionTimingFunction = "var(--ease)";
      document.body.appendChild(p);
      const ease = getComputedStyle(p).transitionTimingFunction;
      p.remove();
      return { prop: cs.transitionProperty, dur: cs.transitionDuration, fn: cs.transitionTimingFunction, ease };
    });
    say(
      !!tr && /opacity/.test(tr.prop) && parseFloat(tr.dur) > 0 && tr.fn === tr.ease,
      `L6 ${W} the picture fades in with the app's easing`,
      tr
    );
    await o.pg.evaluate(() => {
      const s = document.querySelector("#view .o01cls-page .o01bw") || document.querySelector("#view .scr");
      s.scrollTop = 1400;
    });
    await o.pg.waitForTimeout(900);
    const more = new Set(o.R.logo).size;
    say(
      more > asked,
      `L6 ${W} a scroll down the list asks the pictures of the lines that come into view (${asked} -> ${more})`,
      { asked, more }
    );
    await shot(o.pg, `${W}-clients-list-all-kept-scrolled`);
  }
  await o.ctx.close();
  {
    const r = await open(U("view=o01-clients"), { ...RO, vp, reduced: true });
    errs.push(...r.R.errs);
    const d = await r.pg.evaluate(() => {
      const e = document.querySelector(".o01lg-i");
      return e ? getComputedStyle(e).transitionDuration : null;
    });
    say(d != null && parseFloat(d) === 0, `L6 ${W} under reduced motion the picture shows with no fade (${d})`, d);
    await r.ctx.close();
  }
  /* L1 the client page's header */
  o = await open(U(`view=o01-client&client=${enc(C3[0].name)}`), { ...RO, vp });
  errs.push(...o.R.errs);
  await o.pg.waitForSelector(".o01cl2-id .o01lg-i[src]", { timeout: 6000 }).catch(() => {});
  await o.pg.waitForTimeout(400);
  await shot(o.pg, `${W}-client-page`);
  say(
    good(await pics(o.pg, ".o01cl2-id .o01nt-clh .o01lg-i"), C3[0].id),
    `L1 ${W} client page of "${C3[0].name}": its header shows its kept picture in the box of its letter tile`,
    await pics(o.pg, ".o01cl2-id img")
  );
  say(o.R.kept.length === 1, `L4 ${W} client page: the kept list is asked once (${o.R.kept.length})`, o.R.kept.length);
  await o.ctx.close();
  o = await open(U(`view=o01-client&client=${enc(C3[1].name)}`), { ...RO, vp });
  errs.push(...o.R.errs);
  {
    const l = await letters(o.pg, ".o01cl2-id .o01nt-clh .tile");
    say(
      l.length === 1 && !l[0].pic && !o.R.logo.some(x => x.startsWith(C3[1].id + "|")),
      `L2 ${W} client page of "${C3[1].name}": its letter tile stays, no picture asked`,
      { l, asked: o.R.logo }
    );
  }
  await o.ctx.close();
  /* L1 a need's header and its client card */
  o = await open(U("view=o01-need"), { ...RO, vp });
  errs.push(...o.R.errs);
  await shot(o.pg, `${W}-need-page`);
  say(
    good(await pics(o.pg, "#view .o01nh .o01lg-i"), C3[0].id),
    `L1 ${W} need "${NEEDS[0].need}": its header shows the kept picture of "${C3[0].name}" in the box of its letter tile`,
    await pics(o.pg, "#view .o01nh img")
  );
  {
    const cardSel = "#view [data-s-client] .o01nt-clh .o01lg-i";
    if (!(await o.pg.$(cardSel))) {
      await o.pg.evaluate(() => {
        const t = [...document.querySelectorAll("#view [data-s-tab],#view [role=tab],#view .tab")].find(e =>
          /about|details|client/i.test(e.textContent)
        );
        if (t) t.click();
      });
      await o.pg.waitForTimeout(700);
    }
    await shot(o.pg, `${W}-need-client-card`);
    say(
      good(await pics(o.pg, cardSel), C3[0].id),
      `L1 ${W} need "${NEEDS[0].need}": its client card shows the kept picture in the box of its letter tile`,
      await pics(o.pg, "#view [data-s-client] img")
    );
  }
  await o.ctx.close();
  /* L3 every picture fails: the letter comes back, no page error */
  o = await open(U("view=o01-clients"), { ...RO, vp, fail: true });
  {
    const l = await letters(
        o.pg,
        `.o01cls-page [data-t-row="${C3[0].id}"] .tile, .o01cl-c[data-sb-c="${C3[0].name}"] .tile`
      ),
      broken = await o.pg.evaluate(
        () =>
          [...document.querySelectorAll("img")].filter(
            e =>
              e.complete &&
              e.getAttribute("src") &&
              !e.naturalWidth &&
              e.getBoundingClientRect().width > 0 &&
              getComputedStyle(e).opacity !== "0"
          ).length
      );
    say(
      o.R.logo.some(x => x.startsWith(C3[0].id + "|")) &&
        l.length >= 1 &&
        l.every(t => !t.pic && t.vis && t.txt) &&
        !broken &&
        !o.R.errs.length,
      `L3 ${W} the picture route fails (404): the letter tiles come back, no broken picture, no page error`,
      { asked: o.R.logo.slice(0, 3), l, broken, errs: o.R.errs }
    );
  }
  await shot(o.pg, `${W}-clients-list-picture-fails`);
  await o.ctx.close();
  /* L5 sample mode: no kept request, the sample logos as before */
  for (const v of ["o01-clients", "o01-need"]) {
    const s = await open(`${SBASE}?view=${v}&nostore=1&nopdl=1`, { vp });
    errs.push(...s.R.errs);
    const st = await s.pg.evaluate(() => ({
      mode: (window.moonshine.O01MODE || {}).mode,
      kept: window.moonshine.O01KEPT ? window.moonshine.O01KEPT.state() : "none",
      pics: document.querySelectorAll(".o01lg-i,[data-o01lg]").length,
      tiles: document.querySelectorAll("#view .tile.letter, #view .o01lgo").length
    }));
    say(
      st.mode !== "real" && s.R.kept.length === 0 && s.R.logo.length === 0 && st.pics === 0 && st.tiles > 0,
      `L5 ${W} sample mode, ${v}: no kept request, no kept picture, the letter tiles and sample logos as before`,
      { ...st, kept: s.R.kept.length, logo: s.R.logo.length }
    );
    await shot(s.pg, `${W}-sample-${v}`);
    await s.ctx.close();
  }
  say(!errs.length, `L7 ${W} 0 page errors over every page of this size (${errs.length})`, errs.slice(0, 3));
}
await b.close();
clearTimeout(kill);
console.log(bad ? `drive-client-logos: ${bad} BAD of ${n} checks` : `drive-client-logos: ALL OK (${n} checks)`);
process.exit(bad ? 1 : 0);
