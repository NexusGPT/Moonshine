/* The Connections screen of two invented people in a browser, on the real start (node server/server.ts, the shipped settings
   with a messaging service that has accounts, the local sign-in), on an empty scratch database ms_scratch_ownpage_<pid>_<hex> made from DATABASE_URL and dropped at the end.
   Lena (the team lead) has her messaging account connected; the hourly check (schedule/connections-check.ts, with a messaging
   connector whose test fails) finds it stopped. Lena's screen then shows the stop (its banner and Repair); Omar's screen shows
   nothing connected and no stop, and no answer his browser reads holds anything of Lena's accounts. On the Team tab Lena sees
   Omar's line "Not connected". The browser: Playwright's chromium, else a headless shell already in the Playwright cache of this
   machine; with neither the test is skipped and says so. OWN_PAGE_PICS=<folder> also saves the pictures (1440x900). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import type { Browser, BrowserContext } from "playwright";
import { startServer, stopServer } from "../../identity/tests/start-server.ts";
import { createDatabase } from "../../db/index.ts";
import { runConnectionsCheck } from "../../schedule/connections-check.ts";

const require = createRequire(import.meta.url);
const pg = require("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.ts");
const PASSWORD = "Invented-pass-5521!";
const PICS = process.env.OWN_PAGE_PICS || "";
const STOPPED_CARD = '[data-cx-card][data-state="stopped"] [role="alert"]';
const STOP = "invented: the account stopped";
const made: string[] = [];
let browser: Browser | null = null,
  why = "";

async function scratch() {
  const name = `ms_scratch_ownpage_${process.pid}_${randomBytes(3).toString("hex")}`;
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  made.push(name);
  const u = new URL(process.env.DATABASE_URL ?? "");
  u.pathname = `/${name}`;
  return u.toString();
}
const cleanEnv = extra => {
  const env = { ...process.env, ...extra };
  for (const k of [
    "APP_TWIN",
    "MOONSHINE_LISTEN",
    "MOONSHINE_SETTINGS",
    "NODE_ENV",
    "BETTER_AUTH_URL",
    "CRM_MODE",
    "MOONSHINE_TEST_HOOKS",
    "PORT"
  ])
    if (!(k in extra)) delete env[k];
  return env;
};

/* The shipped settings with a messaging service that has accounts (no key: it reaches nothing): the dry run has none to stop. */
function settingsWithAccounts() {
  const shipped = readFileSync(path.join(ROOT, "moonshine.settings.yaml"), "utf8"),
    text = shipped.replace("messaging: dry-run", "messaging: unipile"),
    file = path.join(mkdtempSync(path.join(os.tmpdir(), "ms-ownpage-")), "settings.yaml");
  assert.notEqual(text, shipped, "the shipped settings name the dry run");
  writeFileSync(file, text);
  return file;
}

async function launch() {
  const { chromium } = require("playwright");
  try {
    return await chromium.launch();
  } catch (e) {
    why = String(e.message).split("\n")[0];
  }
  const cache = path.join(os.homedir(), "Library/Caches/ms-playwright");
  const shells = existsSync(cache)
    ? readdirSync(cache)
        .filter(d => d.startsWith("chromium_headless_shell-"))
        .sort()
        .reverse()
    : [];
  for (const d of shells) {
    for (const sub of [
      "chrome-headless-shell-mac-arm64",
      "chrome-headless-shell-mac-x64",
      "chrome-headless-shell-linux64"
    ]) {
      const exe = path.join(cache, d, sub, "chrome-headless-shell");
      if (existsSync(exe)) return chromium.launch({ executablePath: exe });
    }
  }
  return null;
}
const post = async (c, base, p, body) => {
  const r = await c.request.post(p, { data: body, headers: { origin: base }, failOnStatusCode: false });
  return { status: r.status(), body: await r.json().catch(() => null) };
};
const acc = (kind, state) => ({
  kind,
  state,
  real: false,
  paused: false,
  lim: [80, 150, 150],
  rules: { spread: true, wait: true }
});
const shot = async (page, name) => {
  if (PICS) await page.screenshot({ path: path.join(PICS, name), fullPage: false });
};
async function connections(ctx, seen?) {
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  if (seen)
    page.on("response", r => {
      if (r.url().includes("/api/")) seen.push(r.text().catch(() => ""));
    });
  await page.goto("/app/ui/index.html?view=o01-connections");
  await page.waitForSelector("[data-cx-tile]", { timeout: 20_000 });
  return page;
}

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is not set: this test needs the local Postgres");
  browser = await launch();
});
after(async () => {
  await browser?.close();
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  for (const n of made) await admin.query(`drop database if exists "${n}" with (force)`);
  await admin.end();
});

test("two people: Lena's messaging account stops; Omar's Connections shows nothing connected and no stop, and his browser reads nothing of Lena's", async t => {
  if (!browser) {
    t.skip(`no browser on this machine: ${why}`);
    return;
  }
  const url = await scratch();
  const srv = await startServer({
    serverFile: SERVER,
    root: ROOT,
    env: cleanEnv({ DATABASE_URL: url, MOONSHINE_SETTINGS: settingsWithAccounts() })
  });
  const db = createDatabase({ connectionString: url, applicationName: "own-page-test" });
  const contexts: BrowserContext[] = [];
  try {
    const lena = await browser.newContext({ baseURL: srv.base });
    contexts.push(lena);
    assert.equal(
      (
        await post(lena, srv.base, "/api/auth/sign-up/email", {
          email: "lena.own@example.com",
          password: PASSWORD,
          name: "Lena Lead"
        })
      ).status,
      200
    );
    const team = await post(lena, srv.base, "/api/welcome/first-team", { teamName: "Invented Own Team" });
    assert.equal(team.status, 200, JSON.stringify(team.body));
    const inv = await post(lena, srv.base, "/api/actions/add-member", {
      name: "Omar Recruiter",
      email: "omar.own@example.com",
      teamId: team.body.teamId,
      industries: []
    });
    assert.equal(inv.status, 200, JSON.stringify(inv.body));
    const omar = await browser.newContext({ baseURL: srv.base });
    contexts.push(omar);
    assert.equal(
      (
        await post(omar, srv.base, "/api/auth/sign-up/email", {
          email: "omar.own@example.com",
          password: PASSWORD,
          name: "Omar Recruiter",
          code: inv.body.once.code
        })
      ).status,
      200
    );

    /* Lena's own document as her page saves it: messaging connected; then the hourly check finds it stopped */
    const put = await lena.request.put("/api/v3/state/x.connections", {
      data: {
        value: {
          v: 1,
          d: {
            accounts: {
              li: acc("linkedin", "ok"),
              ol: acc("outlook", "off"),
              bd: acc("crm", "ok"),
              pd: acc("people", "off")
            },
            log: [],
            range: "7 days",
            team: ""
          }
        },
        base: null,
        gen: 2
      },
      headers: { origin: srv.base },
      failOnStatusCode: false
    });
    assert.equal(put.status(), 200, await put.text());
    const STOPPED = {
      messaging: { name: "stand-in", connector: { connect: { test: async () => ({ state: "failed", reason: STOP }) } } }
    };
    const out = await runConnectionsCheck({ db, connectors: STOPPED });
    assert.equal(out.note, "1 account of 1 person checked; stopped: 1");

    const lp = await connections(lena);
    await lp.waitForSelector(STOPPED_CARD, { timeout: 10_000 });
    assert.match(await lp.textContent(STOPPED_CARD), /stopped/i, "Lena's screen: the line of her stopped account");
    assert.equal((await lp.locator("[data-cx-repair]").count()) > 0, true, "Lena's screen: Repair");
    await shot(lp, "connections-lena-stopped-1440.png");

    const seen: Promise<string>[] = [];
    const op = await connections(omar, seen);
    await op.waitForTimeout(800);
    assert.equal(await op.locator(STOPPED_CARD).count(), 0, "Omar's screen: no stop line");
    assert.equal(
      await op.locator('[data-cx-card]:is([data-state="stopped"], [data-state="failed"])').count(),
      0,
      "Omar's screen: no stopped card"
    );
    assert.ok(!/Stopped/.test(await op.textContent("#view")), "Omar's screen: the word Stopped nowhere");
    const tile = await op.getAttribute('[data-cx-tile^="messaging/"]', "aria-label");
    assert.match(tile, /Not connected/, "Omar's messaging tile: not connected");
    const doc = await op.evaluate(() => JSON.stringify(window.moonshine.AppStore.get("x.connections", () => null, 1)));
    assert.ok(!doc.includes("down") && !doc.includes(STOP), "Omar's own document holds no stop");
    const bodies = await Promise.all(seen);
    assert.ok(
      !bodies.some(b => b.includes(STOP) || b.includes("lena.own@example.com")),
      "no answer Omar's browser read holds Lena's stop or e-mail"
    );
    await shot(op, "connections-omar-nothing-1440.png");

    /* Lena's Team tab: one line per member, Omar not connected */
    await lp.click('[data-cn-tab="team"]');
    await lp.waitForSelector("[data-cn-row]", { timeout: 10_000 });
    assert.equal(await lp.locator("[data-cn-row]").count(), 2);
    assert.match(await lp.textContent('[data-cn-row]:has-text("Omar Recruiter")'), /Not connected/);
    await lp.click('[data-cn-row]:has-text("Omar Recruiter") [data-cn-remind]');
    await lp.waitForFunction(
      () => /Not sent: dry run/.test(document.querySelector("#toast")?.textContent || ""),
      null,
      { timeout: 5_000 }
    );
    await shot(lp, "connections-team-tab-1440.png");
  } finally {
    /* the browser's open connections first: the server ends once none is left */
    for (const c of contexts) await c.close();
    await db.close?.();
    await stopServer(srv.child);
  }
});
