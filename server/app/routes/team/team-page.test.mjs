/* The Team screen in a browser, on the real start (node server/server.mjs, the shipped settings, the local sign-in), on an
   empty scratch database ms_scratch_tpage_<pid>_<hex> made from DATABASE_URL and dropped at the end:
   - a team of one team lead, one recruiter and one invited person shows three lines, each with its role in the settings'
     words and its state; the invited person reads "Active" after the sign-up and a reload;
   - a team lead changes a role behind a confirmation that names the person and the new role, and the list shows it;
     the last team lead's "Change role" is off, with the reason in words;
   - a recruiter sees the same three lines with no action;
   - a team of one: the person's own line and "Invite your first colleague.", never "No team yet";
   - no name of the sample data is drawn for a signed-in person.
   The browser: Playwright's chromium, else a headless shell already in the Playwright cache of this machine; with neither
   the test is skipped and says so. TEAM_PAGE_PICS=<folder> also saves the pictures of the list of three, the change-role
   confirmation and the team of one at 1440x900 and 1280x800. Invented names, e-mails at example.com. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { existsSync, readdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer, stopServer } from "../../identity/tests/start-server.mjs";

const require = createRequire(import.meta.url);
const pg = require("pg");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const SERVER = path.join(ROOT, "server/server.mjs");
const PASSWORD = "Invented-pass-9940!";
const PICS = process.env.TEAM_PAGE_PICS || "";
const made = [];
let browser = null, why = "";

async function scratch(tag) {
  const name = `ms_scratch_tpage_${tag}${process.pid}_${randomBytes(3).toString("hex")}`;
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  made.push(name);
  const u = new URL(process.env.DATABASE_URL);
  u.pathname = `/${name}`;
  return u.toString();
}
const cleanEnv = (extra) => { const env = { ...process.env, ...extra }; for (const k of ["APP_TWIN", "MOONSHINE_LISTEN", "MOONSHINE_SETTINGS", "NODE_ENV", "BETTER_AUTH_URL", "CRM_MODE", "MOONSHINE_TEST_HOOKS", "PORT"]) if (!(k in extra)) delete env[k]; return env; };

async function launch() {
  const { chromium } = require("playwright");
  try { return await chromium.launch(); } catch (e) { why = String(e.message).split("\n")[0]; }
  const cache = path.join(os.homedir(), "Library/Caches/ms-playwright");
  const shells = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse() : [];
  for (const d of shells) {
    for (const sub of ["chrome-headless-shell-mac-arm64", "chrome-headless-shell-mac-x64", "chrome-headless-shell-linux64"]) {
      const exe = path.join(cache, d, sub, "chrome-headless-shell");
      if (existsSync(exe)) return chromium.launch({ executablePath: exe });
    }
  }
  return null;
}

/* A started app with its team lead signed up and the first team made. */
async function app(tag) {
  const srv = await startServer({ serverFile: SERVER, root: ROOT, env: cleanEnv({ DATABASE_URL: await scratch(tag) }) });
  const ctx = await browser.newContext({ baseURL: srv.base, permissions: ["clipboard-read", "clipboard-write"] });
  const post = async (c, p, body) => { const r = await c.request.post(p, { data: body, headers: { origin: srv.base }, failOnStatusCode: false }); return { status: r.status(), body: await r.json().catch(() => null) }; };
  assert.equal((await post(ctx, "/api/auth/sign-up/email", { email: `lena.${tag}@example.com`, password: PASSWORD, name: "Lena Lead" })).status, 200);
  const team = await post(ctx, "/api/welcome/first-team", { teamName: "Invented Page Team" });
  assert.equal(team.status, 200, JSON.stringify(team.body));
  return { srv, ctx, post, teamId: team.body.teamId };
}
async function joinAs(a, email, who, role) {
  const inv = await a.post(a.ctx, "/api/actions/add-member", { name: who, email, teamId: a.teamId, industries: [], ...(role ? { role } : {}) });
  assert.equal(inv.status, 200, JSON.stringify(inv.body));
  return inv;
}
async function signUpWith(a, email, who, code) {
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
  await page.waitForSelector("[data-ta] [data-ta-row]", { timeout: 20_000 }).catch(() => null);
  assert.ok(await page.locator("[data-ta] [data-ta-row]").count() > 0, `the Team screen draws no line of the people of this team: ${(await page.textContent("body")).slice(0, 200)}`);
  return page;
}
const lines = (page) => page.$$eval("[data-ta-row]", (rows) => rows.map((r) => ({
  name: r.querySelector(".t b").childNodes[0].textContent.trim(), you: !!r.querySelector(".t b em"), email: r.querySelector(".t small").textContent.trim(),
  role: r.querySelector("[data-ta-rolew]").textContent.trim(), state: r.querySelector("[data-ta-state]").childNodes[0].textContent.trim(),
  buttons: [...r.querySelectorAll("button")].map((b) => (b.disabled ? `(${b.textContent.trim()})` : b.textContent.trim())),
})));
const roleWords = (page) => page.evaluate(() => ({ lead: window.APPWORDS.roleOf("lead"), recruiter: window.APPWORDS.roleOf("recruiter") }));
const shot = async (page, name) => { if (PICS) await page.screenshot({ path: path.join(PICS, name), fullPage: true }); };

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

test("a team of a lead, a recruiter and an invited person: three lines with roles and states; Active after the sign-up; a role changed; the last lead kept; a recruiter sees no action; no sample name", async (t) => {
  if (!browser) { t.skip(`no browser on this machine: ${why}`); return; }
  const a = await app("t");
  let rexCtx = null;
  try {
    const rex = await joinAs(a, "rex.recruiter@example.com", "Rex Recruiter");
    rexCtx = await signUpWith(a, "rex.recruiter@example.com", "Rex Recruiter", rex.body.once.code);
    const ida = await joinAs(a, "ida.invited@example.com", "Ida Invited");
    for (const [w, h] of [[1440, 900], [1280, 800]]) {
      const page = await teamPage(a.ctx, w, h);
      const W = await roleWords(page);
      const got = await lines(page);
      assert.equal(got.length, 3, JSON.stringify(got));
      const by = Object.fromEntries(got.map((l) => [l.name, l]));
      assert.deepEqual([by["Lena Lead"].role, by["Lena Lead"].state, by["Lena Lead"].you, by["Lena Lead"].email], [W.lead, "Active", true, "lena.t@example.com"]);
      assert.deepEqual([by["Rex Recruiter"].role, by["Rex Recruiter"].state, by["Rex Recruiter"].buttons], [W.recruiter, "Active", ["Remove", "Change role"]]);
      assert.equal(by["Ida Invited"].role, W.recruiter);
      assert.match(by["Ida Invited"].state, /^Invited, the code ends on \d{1,2} [A-Z][a-z]{2}$/);
      assert.deepEqual(by["Ida Invited"].buttons, ["Withdraw", "Change role"]);
      const text = await page.textContent("#view");
      assert.equal(/No team yet|only you/i.test(text), false, "a team exists");
      const sample = await page.evaluate(() => ((window.APP && window.APP.T && window.APP.T.members) || []).map((m) => m && m.n).filter(Boolean));
      const drawn = sample.filter((n) => !["Lena Lead", "Rex Recruiter", "Ida Invited"].includes(n) && text.includes(n));
      assert.deepEqual(drawn, [], "a name of the sample data drawn for a signed-in person");
      const cut = await page.$$eval("[data-ta] *", (els, vw) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > vw + 0.5; }).map((e) => e.className), w);
      assert.deepEqual(cut, [], `cut at ${w}`);
      await shot(page, `list-of-three-${w}.png`);
      await page.close();
    }
    /* Ida signs up: Active after a reload */
    await (await signUpWith(a, "ida.invited@example.com", "Ida Invited", ida.body.once.code)).close();
    let page = await teamPage(a.ctx);
    assert.equal((await lines(page)).find((l) => l.name === "Ida Invited").state, "Active");
    /* the lead makes Rex a team lead, behind a confirmation that names him and the new role */
    const W = await roleWords(page);
    await page.click("[data-ta-row]:has-text('Rex Recruiter') [data-ta-role]");
    await page.waitForSelector(".o01ov[data-ta='role']");
    await page.waitForTimeout(300);
    const pop = await page.evaluate(() => { const el = document.querySelector(".o01ov[data-ta='role']"); const b = getComputedStyle(el, "::backdrop"); return { text: el.textContent.replace(/\s+/g, " ").trim(), top: el.matches(":popover-open"), blur: b.backdropFilter || b.webkitBackdropFilter || "" }; });
    assert.ok(pop.text.includes("Rex Recruiter") && pop.text.toLowerCase().includes(W.lead.toLowerCase()), pop.text);
    assert.ok(pop.top && /blur/.test(pop.blur), JSON.stringify(pop));
    for (const [w, h] of [[1440, 900], [1280, 800]]) { await page.setViewportSize({ width: w, height: h }); await shot(page, `change-role-${w}.png`); }
    await page.click(".o01ov[data-ta='role'] [data-ta-go]");
    await page.waitForFunction((lead) => [...document.querySelectorAll("[data-ta-row]")].some((r) => r.textContent.includes("Rex Recruiter") && r.querySelector("[data-ta-rolew]").textContent.trim() === lead), W.lead, { timeout: 10_000 });
    /* two leads: Lena's own Change role is on; Rex back to recruiter: Lena is the last lead, her Change role is off, with why */
    assert.deepEqual((await lines(page)).find((l) => l.name === "Lena Lead").buttons, ["Change role"]);
    await page.click("[data-ta-row]:has-text('Rex Recruiter') [data-ta-role]");
    await page.click(".o01ov[data-ta='role'] [data-ta-go]");
    await page.waitForFunction((rec) => [...document.querySelectorAll("[data-ta-row]")].some((r) => r.textContent.includes("Rex Recruiter") && r.querySelector("[data-ta-rolew]").textContent.trim() === rec), W.recruiter, { timeout: 10_000 });
    const lena = await page.$eval("[data-ta-row]:has-text('Lena Lead')", (r) => ({ off: r.querySelector("[data-ta-role]").disabled, why: (r.querySelector("[data-ta-state] small") || {}).textContent || "" }));
    assert.equal(lena.off, true);
    assert.match(lena.why, /^The only .+ of this team: make someone else .+ first\.$/);
    await page.close();
    /* a recruiter: the same three lines, no action, no invite control */
    page = await teamPage(rexCtx);
    const seen = await lines(page);
    assert.deepEqual(seen.map((l) => l.name).sort(), ["Ida Invited", "Lena Lead", "Rex Recruiter"]);
    assert.ok(seen.every((l) => l.buttons.length === 0), JSON.stringify(seen));
    assert.equal(await page.locator("[data-ta-invite]").count(), 0);
    assert.equal(seen.find((l) => l.name === "Rex Recruiter").you, true);
    await page.close();
  } finally {
    await rexCtx?.close();
    await a.ctx.close();
    await stopServer(a.srv.child);
  }
});

test("a team of one: the person's own line and \"Invite your first colleague.\", never \"No team yet\"", async (t) => {
  if (!browser) { t.skip(`no browser on this machine: ${why}`); return; }
  const a = await app("o");
  try {
    for (const [w, h] of [[1440, 900], [1280, 800]]) {
      const page = await teamPage(a.ctx, w, h);
      const got = await lines(page);
      assert.equal(got.length, 1);
      assert.equal(got[0].you, true);
      assert.equal(await page.textContent("[data-ta-first]"), "Invite your first colleague.");
      assert.equal(/No team yet/.test(await page.textContent("#view")), false);
      assert.equal(await page.textContent("[data-ta-team]"), "Invented Page Team");
      await shot(page, `team-of-one-${w}.png`);
      await page.close();
    }
  } finally {
    await a.ctx.close();
    await stopServer(a.srv.child);
  }
});
