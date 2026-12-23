/* The Team screen in a browser, on the real start (node server/server.ts, the shipped settings, the local sign-in), on an
   empty scratch database ms_scratch_tpage_<pid>_<hex> made from DATABASE_URL and dropped at the end: the full screen of a
   signed-in team lead (the head with its 5 figures, the members of the server with their roles and states, a member beside
   the list, the Rules of contact tab), with the invitation and its code shown once, Change role, Remove, the last team lead
   kept, and the team of one. The browser: Playwright's chromium, else a headless shell already in the Playwright cache of
   this machine; with neither the test is skipped and says so. TEAM_PAGE_PICS=<folder> also saves the pictures (1440x900).
   Invented names, e-mails at example.com. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { existsSync, readdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import type { Browser, BrowserContext } from "playwright";
import { startServer, stopServer } from "../../identity/tests/start-server.ts";

const require = createRequire(import.meta.url);
const pg = require("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.ts");
const PASSWORD = "Invented-pass-9940!";
const PICS = process.env.TEAM_PAGE_PICS || "";
const made: string[] = [];
let browser: Browser | null = null,
  why = "";

async function scratch(tag) {
  const name = `ms_scratch_tpage_${tag}${process.pid}_${randomBytes(3).toString("hex")}`;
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

/* A started app with its team lead signed up and the first team made. */
async function app(tag) {
  const srv = await startServer({
    serverFile: SERVER,
    root: ROOT,
    env: cleanEnv({ DATABASE_URL: await scratch(tag) })
  });
  assert.ok(browser);
  const ctx = await browser.newContext({ baseURL: srv.base, permissions: ["clipboard-read", "clipboard-write"] });
  const post = async (c, p, body) => {
    const r = await c.request.post(p, { data: body, headers: { origin: srv.base }, failOnStatusCode: false });
    return { status: r.status(), body: await r.json().catch(() => null) };
  };
  assert.equal(
    (
      await post(ctx, "/api/auth/sign-up/email", {
        email: `lena.${tag}@example.com`,
        password: PASSWORD,
        name: "Lena Lead"
      })
    ).status,
    200
  );
  const team = await post(ctx, "/api/welcome/first-team", { teamName: "Invented Page Team" });
  assert.equal(team.status, 200, JSON.stringify(team.body));
  return { srv, ctx, post, teamId: team.body.teamId };
}
async function joinAs(a, email, who, role?) {
  const inv = await a.post(a.ctx, "/api/actions/add-member", {
    name: who,
    email,
    teamId: a.teamId,
    industries: [],
    ...(role ? { role } : {})
  });
  assert.equal(inv.status, 200, JSON.stringify(inv.body));
  return inv;
}
async function signUpWith(a, email, who, code) {
  assert.ok(browser);
  const c = await browser.newContext({ baseURL: a.srv.base });
  const up = await a.post(c, "/api/auth/sign-up/email", { email, password: PASSWORD, name: who, code });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  await c.request.get("/api/screens/settings", { failOnStatusCode: false });
  return c;
}
async function teamPage(ctx, w = 1440, h = 900) {
  const page = await ctx.newPage();
  await page.setViewportSize({ width: w, height: h });
  await page.goto("/app/ui/index.html?view=o01-team");
  await page.waitForSelector(".o01tm-tr[data-ta-row]", { timeout: 20_000 }).catch(() => null);
  assert.ok(
    (await page.locator(".o01tm-tr[data-ta-row]").count()) > 0,
    `the Team screen draws no member of this team: ${(await page.textContent("body")).slice(0, 200)}`
  );
  return page;
}
/* a member row of the full Team screen: the name (with "you"), the e-mail, the role word, the last column (the state of an invitation) */
const lines = page =>
  page.$$eval(".o01tm-tr[data-ta-row]", rows =>
    rows.map(r => ({
      name: r.querySelector(".o01tm-who .t b").childNodes[0].textContent.trim(),
      you: !!r.querySelector(".o01tm-who .t b em"),
      email: r.querySelector(".o01tm-who .t small").textContent.trim(),
      role: r.querySelector("[data-ta-rolew]").textContent.trim(),
      state: r.querySelector(".o01tm-la").textContent.trim()
    }))
  );
const roleWords = page =>
  page.evaluate(() => ({
    lead: window.moonshine.APPWORDS.roleOf("lead"),
    recruiter: window.moonshine.APPWORDS.roleOf("recruiter")
  }));
const shot = async (page, name) => {
  if (PICS) await page.screenshot({ path: path.join(PICS, name), fullPage: false });
};
const openMember = async (page, who) => {
  await page.click(`.o01tm-tr[data-ta-row]:has-text('${who}')`);
  await page.waitForSelector("aside.o01tm-pn");
};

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

test("the full Team screen of a signed-in team lead: head, 5 figures, the members of the server with roles and states, a member beside the list, the Rules of contact tab; invite with a code, change role, remove; the team of one", async t => {
  if (!browser) {
    t.skip(`no browser on this machine: ${why}`);
    return;
  }
  const a = await app("t");
  let rexCtx: BrowserContext | null = null;
  try {
    /* the team of one, before anyone is invited */
    let page = await teamPage(a.ctx);
    assert.equal(await page.textContent("[data-ta-first]"), "Invite your first colleague.");
    assert.equal(/No team yet/.test(await page.textContent("#view")), false);
    await shot(page, "team-of-one-1440.png");
    await page.close();
    /* a recruiter who signed up, and an invitation made through the screen's own invite sheet (the code shown once) */
    const rex = await joinAs(a, "rex.recruiter@example.com", "Rex Recruiter");
    rexCtx = await signUpWith(a, "rex.recruiter@example.com", "Rex Recruiter", rex.body.once.code);
    page = await teamPage(a.ctx);
    await page.keyboard.press("i");
    await page.fill("[data-s-mail]", "ida.invited@example.com");
    await page.click("[data-s-send]");
    await page.waitForSelector("[data-ta-codev]", { timeout: 10_000 });
    assert.match(
      (await page.textContent("[data-ta-codev]")).trim(),
      /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/,
      "the code shown once"
    );
    await page.waitForFunction(() => document.querySelectorAll(".o01tm-tr[data-ta-row]").length === 3, null, {
      timeout: 10_000
    });
    const W = await roleWords(page);
    const by = Object.fromEntries((await lines(page)).map(l => [l.name, l]));
    assert.deepEqual(Object.keys(by).sort(), ["Ida Invited", "Lena Lead", "Rex Recruiter"]);
    assert.deepEqual(
      [by["Lena Lead"].role, by["Lena Lead"].you, by["Lena Lead"].email],
      [W.lead, true, "lena.t@example.com"]
    );
    assert.deepEqual([by["Rex Recruiter"].role, by["Rex Recruiter"].email], [W.recruiter, "rex.recruiter@example.com"]);
    assert.equal(by["Ida Invited"].role, "Invited");
    assert.match(by["Ida Invited"].state, /^Invited, the code ends on \d{1,2} [A-Z][a-z]{2}$/);
    assert.equal(await page.locator(".o01tm-k").count(), 5, "the 5 figures of the head");
    await page.click("[data-ta-done]");
    await page.waitForTimeout(600);
    await shot(page, "members-with-figures-1440.png");
    /* a member opens beside the list; the lead makes Rex a team lead behind a confirmation that names him and the new role */
    await openMember(page, "Rex Recruiter");
    await page.waitForTimeout(600); /* the panel slides in */
    await shot(page, "member-open-1440.png");
    await page.click("aside.o01tm-pn [data-ta-role]");
    await page.waitForSelector(".o01ov[data-ta='role']");
    const text = await page.textContent(".o01ov[data-ta='role']");
    assert.ok(text.includes("Rex Recruiter") && text.toLowerCase().includes(W.lead.toLowerCase()), text);
    await page.click(".o01ov[data-ta='role'] [data-ta-go]");
    await page.waitForFunction(
      lead =>
        [...document.querySelectorAll(".o01tm-tr[data-ta-row]")].some(
          r =>
            r.textContent.includes("Rex Recruiter") && r.querySelector("[data-ta-rolew]")?.textContent?.trim() === lead
        ),
      W.lead,
      { timeout: 10_000 }
    );
    /* the lead removes Rex, behind the confirmation that names him: his line goes, his session ends */
    await page.keyboard.press("Escape");
    await openMember(page, "Rex Recruiter");
    await page.click("aside.o01tm-pn [data-ta-remove]");
    await page.waitForSelector(".o01ov[data-ta='remove']");
    assert.ok((await page.textContent(".o01ov[data-ta='remove']")).includes("Rex Recruiter"));
    await page.click(".o01ov[data-ta='remove'] [data-ta-go]");
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll(".o01tm-tr[data-ta-row]")].some(r => r.textContent.includes("Rex Recruiter")),
      null,
      { timeout: 10_000 }
    );
    assert.ok(rexCtx);
    assert.equal(
      (await rexCtx.request.get("/api/screens/settings", { failOnStatusCode: false })).status(),
      401,
      "Rex's session ended"
    );
    /* the last team lead keeps the role: Lena's Change role is off */
    await page.keyboard.press("Escape");
    await openMember(page, "Lena Lead");
    assert.equal(await page.locator("aside.o01tm-pn [data-ta-role]").isDisabled(), true);
    await page.keyboard.press("Escape");
    /* the Rules of contact tab */
    await page.click('.o01tm-tabs [data-s-tab="rules"]');
    await page.waitForSelector('[data-rule="wait"]');
    assert.equal(await page.locator(".o01tm-rc").count(), 4, "4 rule cards");
    await page.waitForTimeout(600); /* the cards rise in */
    await shot(page, "rules-of-contact-1440.png");
    /* the screen's words: no outside product, the agency, one member count (head and tab) on this tab and on Members */
    const words = async () => {
      const t = await page.textContent("#view");
      const small = await page.textContent(".o01tm-hd .tt small");
      const head = Number((small.match(/(\d+) members?/) || [])[1]);
      const tab = Number(await page.textContent('.o01tm-tabs [data-s-tab="members"] em'));
      return { t, head, tab, small };
    };
    for (const tabName of ["rules", "members"]) {
      if (tabName === "members") {
        await page.click('.o01tm-tabs [data-s-tab="members"]');
        await page.waitForTimeout(600);
        await shot(page, "members-tab-1440.png");
      }
      const w = await words();
      assert.equal(
        /InMail|LinkedIn|Recruiter seat|the firm/i.test(w.t),
        false,
        `outside product words on the ${tabName} tab`
      );
      assert.equal(w.head, w.tab, `one member count on the ${tabName} tab: head ${w.head}, tab ${w.tab}: ${w.small}`);
    }
    await page.close();
  } finally {
    await rexCtx?.close();
    await a.ctx.close();
    await stopServer(a.srv.child);
  }
});
