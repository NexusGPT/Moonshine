#!/usr/bin/env node
// probe-db-mode: can the screens run on the database alone, with the sample living in the database?
// (todo functionality-sample-in-database; the plan's probe, run before the retirement is applied.)
//
//   bash <lead-tools>/with-slot.sh node scripts/codemod/probe-db-mode.mjs
//
// 1. A scratch database ms_scratch_ren_probe on the local Postgres (admin address: PROBE_ADMIN_URL, default the lane's
//    ms_test), migrated up and loaded with the invented state 'base' (the sample firm, so the signed-in person is a member).
// 2. This repository's API router and its screen files (public/) are served in this process on 127.0.0.1:4021. The signed-in
//    person arrives as the edge headers of a local caller (the member sample-member-sample-ilse). Every other address is aborted.
// 3. Sample run: the mode answer says "sample". The page draws the seed's own sample (public/app/_data/data.js, the cut's copy
//    of the seed's file); the probe reads the four counts and then saves every document the page holds, so the sample
//    documents are written to the scratch database through the state route (nothing is written to the repository).
// 4. Database run: the mode answer is forced to "real" (no CRM). The page reads its documents from the scratch database.
// 5. Four counts, each read from the drawn page: Home open needs (the "Open needs" figure), Needs list cards, Need table rows
//    (the people table of the open need), Inbox rows. PASS when the database run shows the same number as the sample run
//    and that number is above 0. Last line: "probe: N of 4 PASS"; exit 0 only for 4 of 4.
// The scratch database is dropped at the end. Invented data only.
import http from "node:http";
import path from "node:path";
import { readFileSync, existsSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUBLIC = path.join(ROOT, "public");
const PORT = 4021;
const SCRATCH = "ms_scratch_ren_probe";
const ADMIN = process.env.PROBE_ADMIN_URL || "postgres://atlas@127.0.0.1:54329/ms_test";
const SCRATCH_URL = ADMIN.replace(/\/[^/?]+(\?|$)/, `/${SCRATCH}$1`);
const MEMBER_IDENTITY = "sample-member-sample-ilse";
const PAGE = `http://127.0.0.1:${PORT}/app/ui/index.html`;
const log = (...a) => console.log(...a);

for (const u of [ADMIN, SCRATCH_URL])
  if (!["127.0.0.1", "localhost"].includes(new URL(u).hostname)) {
    log(`refused: ${new URL(u).hostname} is not this computer`);
    process.exit(2);
  }

const { createDatabase } = await import(path.join(ROOT, "server/app/db/index.mjs"));
const admin = createDatabase({ connectionString: ADMIN });
await admin.query(`drop database if exists ${SCRATCH}`);
await admin.query(`create database ${SCRATCH}`);
log(`scratch database ${SCRATCH} created`);

const run = (args, label) => {
  const r = spawnSync(process.execPath, args, {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: SCRATCH_URL, APP_TWIN: "" },
    encoding: "utf8"
  });
  const tail = `${r.stdout}${r.stderr}`.trim().split("\n").slice(-1)[0];
  log(`${label}: exit ${r.status}; ${tail}`);
  if (r.status !== 0) throw new Error(`${label} failed`);
};

let server,
  db,
  browser,
  exitCode = 1,
  summary = "probe: 0 of 4 PASS (not run)";
try {
  run(["server/app/migrations/run.mjs", "up"], "migrations up");
  run(["server/app/seed/run.mjs", "base"], "seed base");

  process.env.DATABASE_URL = SCRATCH_URL;
  const { createAppRouter } = await import(path.join(ROOT, "server/app/router.mjs"));
  db = createDatabase({ connectionString: SCRATCH_URL });
  const app = await createAppRouter({ db, twin: false });
  const TYPES = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".txt": "text/plain"
  };
  server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/api/")) return app.handle(req, res, url);
    const fp = path.join(PUBLIC, decodeURIComponent(url.pathname));
    if (!fp.startsWith(PUBLIC + path.sep) || !existsSync(fp) || !statSync(fp).isFile()) {
      res.writeHead(404);
      return res.end("not found");
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(fp)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(readFileSync(fp));
  });
  await new Promise((ok, ko) => {
    server.once("error", ko);
    server.listen(PORT, "127.0.0.1", ok);
  });
  log(`served on 127.0.0.1:${PORT}`);

  const pw = await import(path.join(process.env.HOME, ".nexus-tools/node_modules/playwright/index.js"));
  const { chromium } = pw.default || pw;
  browser = await chromium.launch({ headless: true });

  /** One page load of a view under a forced mode answer; returns the count the reader takes from the drawn page. */
  async function count(mode, view, read, after) {
    const ctx = await browser.newContext({
      viewport: { width: 1512, height: 900 },
      reducedMotion: "reduce",
      extraHTTPHeaders: {
        "x-vibe-auth-via": "session",
        "x-vibe-user-id": MEMBER_IDENTITY,
        "x-vibe-user-email": "ilse.probe@example.test"
      }
    });
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(15000);
    const errs = [];
    pg.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
    await pg.route(
      u => !/^(127\.0\.0\.1|localhost)$/.test(new URL(u).hostname),
      r => r.abort()
    );
    const answer =
      mode === "real"
        ? { mode: "real", available: false, reason: "The CRM is not connected" }
        : { mode: "sample", available: false, reason: "sample run of the probe" };
    await pg.route(
      u => new URL(u).pathname === "/api/v3/crm",
      r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(answer) })
    );
    await pg.route(
      u => new URL(u).pathname === "/api/v3/boot",
      async r => {
        const resp = await r.fetch();
        const body = await resp.json();
        body.crm = { status: 200, body: answer };
        await r.fulfill({ response: resp, body: JSON.stringify(body) });
      }
    );
    await pg.goto(`${PAGE}?view=${view}&chrome=1`, { waitUntil: "load" });
    await pg.waitForTimeout(2500);
    const got = await read(pg);
    const drawn = await pg.evaluate(() => ({
      mode: window.O01MODE && window.O01MODE.mode,
      view: (document.querySelector("#view") || {}).className || ""
    }));
    if (after) await after(pg);
    await ctx.close();
    return { n: got, mode: drawn.mode, errs };
  }

  const READ = {
    "Home open needs": [
      "o01-home",
      async pg => {
        const t = await pg
          .locator('a.o01kp[data-go="o01-needs"] b.num')
          .first()
          .innerText()
          .catch(() => "");
        return /^\d+$/.test(t.trim()) ? +t.trim() : -1;
      }
    ],
    "Needs list cards": ["o01-needs", async pg => pg.locator("#view article.o01nc").count()],
    "Need table rows": ["o01-need", async pg => pg.locator("#view .o01tb.ppl .o01tr:not(.th):not(.o01pp-sk)").count()],
    "Inbox rows": ["o01-inbox", async pg => pg.locator(".o01ib-lw .o01ib-r[data-s-th]").count()]
  };

  /* the sample run, then the save of every document the page holds (the sample documents into the scratch database) */
  const sample = {};
  for (const [name, [view, read]] of Object.entries(READ)) {
    const r = await count("sample", view, read);
    sample[name] = r;
    log(`sample run   ${name}: ${r.n} (mode ${r.mode}${r.errs.length ? `; page errors: ${r.errs.join(" | ")}` : ""})`);
  }
  await count(
    "sample",
    "o01-home",
    async () => 0,
    async pg => {
      const saved = await pg.evaluate(async () => {
        const S = window.AppStore;
        const keys = S.keys();
        keys.forEach(k => S.save(k));
        await S.flush();
        return { keys: keys.length, error: S.error ? S.error() : null };
      });
      log(
        `sample documents saved: ${saved.keys} keys; store error: ${saved.error ? JSON.stringify(saved.error).slice(0, 200) : "none"}`
      );
    }
  );
  const stored = await db.query("select count(*)::int as n from app_state");
  log(`documents in the scratch database: ${stored.rows[0].n}`);

  /* the database run */
  let pass = 0;
  for (const [name, [view, read]] of Object.entries(READ)) {
    const r = await count("real", view, read);
    const ok = r.mode === "real" && sample[name].n > 0 && r.n === sample[name].n;
    if (ok) pass++;
    log(
      `${ok ? "PASS" : "FAIL"} ${name}: sample run ${sample[name].n}, database run ${r.n} (mode ${r.mode}${r.errs.length ? `; page errors: ${r.errs.join(" | ")}` : ""})`
    );
  }
  exitCode = pass === 4 ? 0 : 1;
  summary = `probe: ${pass} of 4 PASS`;
} catch (e) {
  log(`probe stopped: ${e.message}`);
  summary = "probe: 0 of 4 PASS (stopped)";
  exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise(ok => server.close(ok));
  if (db) await db.close().catch(() => {});
  await admin.query(`drop database if exists ${SCRATCH}`).then(
    () => console.error(`scratch database ${SCRATCH} dropped`),
    e => console.error(`drop failed: ${e.message}`)
  );
  await admin.close().catch(() => {});
}
console.log(summary);
process.exit(exitCode);
