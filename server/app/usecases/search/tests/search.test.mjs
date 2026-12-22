/* Contract tests of the api-search part: palette, shortcuts, alerts (+ read-alert), feedback, failures.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/search/**\/*.test.mjs'
   A scratch database `zz_api_search_<pid>_<hex>` is created, migrated, loaded with seed state J24 and dropped.
   The real router (search routes only) runs behind a real HTTP server; the caller is the twin header.
   Every value added here is invented. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { createDatabase } from "../../../db/index.mjs";
import { createAppRouter } from "../../../router.mjs";
import { loadState } from "../../../seed/index.mjs";
import {
  paletteReadSchema,
  shortcutsReadSchema,
  alertsReadSchema,
  feedbackReadSchema,
  failuresReadSchema
} from "../../../../../src/contracts/screens/api-search.mjs";
import { actionResultSchema } from "../../../../../src/contracts/index.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATE = join(HERE, "../../../migrations/run.mjs");
const ROUTES = join(HERE, "../../../routes/search");
const LENA = "member-lena";
const RUBEN = "member-ruben";
const JORIS = "member-joris";
const HOLLISANT = "need-hollisant";
/** Speed bars of the build plan: a screen's data in 0.8 s the first time, 0.3 s after. */
const FIRST_MS = 800;
const AFTER_MS = 300;

let adminUrl;
let scratchName;
let db;
let server;
let base;

/** @param {string} method @param {string} path @param {{ as?: string | null, body?: unknown }} [options] */
async function call(method, path, { as = LENA, body } = {}) {
  const headers = {
    ...(as ? { "x-app-test-person": as } : {}),
    ...(body === undefined ? {} : { "content-type": "application/json" })
  };
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, sql: Number(res.headers.get("x-app-sql")) };
}
const get = (path, as) => call("GET", path, { as });
const ins = (sql, params) => db.query(sql, params);

describe("api-search", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl, "DATABASE_URL is not set: these tests need the local Postgres");
    assert.ok(["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname), "tests run on the local Postgres only");
    scratchName = `zz_api_search_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(adminUrl);
    u.pathname = `/${scratchName}`;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratchName}"`);
    await admin.end();
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: u.toString() },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    db = createDatabase({ connectionString: u.toString(), applicationName: "app-api-search-test" });
    await loadState("J24", { db, now: new Date(), env: { APP_TWIN: "1" } });
    // Invented additions: a person with Hollisant in the headline, a need of Joris (Team Delta) Lena may not see.
    await ins(
      "insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values ('zz-person-orla', 'Orla', 'Vantwinkel', 'Former claims lead at Hollisant', null, null, '[]', '[]', '[]', null, now(), true)"
    );
    await ins(
      "insert into need (id, client_text, client_id, unit, owner_member_id, deadline, status, decider, created_at, sample) values ('zz-need-joris', E'Quaxolite Validation Lead\\n\\nElia wants a validation lead.', null, 'Life Sciences', $1, null, 'open', null, now(), true)",
      [JORIS]
    );
    await ins(
      'insert into alert (id, member_id, kind, target, read, at, sample) values (\'zz-alert-ruben\', $1, \'reply\', \'{"record":"thread","id":"thread-lena-ines"}\', false, now(), true)',
      [RUBEN]
    );
    const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
    assert.deepEqual(router.report().failed, [], "every search route file loads");
    server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
    const address = server.address();
    base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  });

  after(async () => {
    if (server)
      await new Promise(r => {
        server.closeAllConnections();
        server.close(r);
      });
    if (db) await db.close();
    if (!scratchName) return;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratchName}" with (force)`);
    const left = await admin.query("select count(*)::int as n from pg_database where datname = $1", [scratchName]);
    await admin.end();
    assert.equal(left.rows[0].n, 0, "the scratch database is dropped");
  });

  it("palette: one query returns needs and people for a text, in one SQL statement", async () => {
    const r = await get("/api/screens/palette?q=Hollisant");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    paletteReadSchema.parse(r.body);
    const d = r.body.data;
    assert.ok(
      d.needs.some(n => n.needId === HOLLISANT && n.client === "Hollisant"),
      "the Hollisant need"
    );
    assert.ok(
      d.people.some(p => p.personId === "zz-person-orla"),
      "a person whose headline holds the text"
    );
    assert.equal(r.sql, 2, "identity 1 statement + the search 1 statement");
    const hollisant = d.needs.find(n => n.needId === HOLLISANT);
    assert.equal(hollisant.title, "Contract & Claim Manager");
    assert.equal(hollisant.found, 12, "12 people scored for the Hollisant need in J24");
    assert.deepEqual(hollisant.open, { screen: "need-page", id: HOLLISANT });
  });

  it("palette: a need of another team stays out; its owner finds it", async () => {
    const lena = (await get("/api/screens/palette?q=quaxolite")).body.data;
    assert.ok(!lena.needs.some(n => n.needId === "zz-need-joris"), "Lena (Team Harbour) does not see Joris's need");
    const joris = (await get("/api/screens/palette?q=quaxolite", JORIS)).body.data;
    assert.ok(
      joris.needs.some(n => n.needId === "zz-need-joris"),
      "control: Joris finds it"
    );
  });

  it("palette: accents fold, the @ scope keeps people only, no match offers other ways", async () => {
    const m = (await get(`/api/screens/palette?q=${encodeURIComponent("@matheo")}`)).body.data;
    assert.equal(m.scope, "people");
    assert.ok(
      m.people.some(p => p.personId === "test-person-01" && p.needId === HOLLISANT),
      "Mathéo found by 'matheo'"
    );
    assert.equal(m.needs.length + m.goTo.length + m.commands.length, 0);
    const none = (await get("/api/screens/palette?q=zzqqxx")).body.data;
    assert.equal(none.found, 0);
    assert.equal(none.noResult.line, "No result. Try one of these instead.");
    const idle = (await get("/api/screens/palette")).body.data;
    assert.equal(idle.noResult, null);
    assert.equal(idle.goTo.length, 4);
    assert.ok(idle.needs.some(n => n.needId === HOLLISANT));
  });

  it("palette: no identity is 401, a bad scope is 400 with its field", async () => {
    assert.equal((await get("/api/screens/palette?q=Hollisant", null)).status, 401);
    const bad = await get("/api/screens/palette?scope=everything");
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.field, "scope");
  });

  it("alerts: unread first, newest first, each row says what happened, in one SQL statement", async () => {
    const r = await get("/api/screens/alerts");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    alertsReadSchema.parse(r.body);
    assert.equal(r.sql, 2);
    const d = r.body.data;
    assert.equal(d.rows.length, 4, "Lena's four alerts, never Ruben's");
    assert.ok(!d.rows.some(x => x.alertId === "zz-alert-ruben"));
    assert.equal(d.unread, 4);
    assert.deepEqual(new Set(d.rows.map(x => x.kind)), new Set(["reply", "new people", "mention", "account stopped"]));
    for (let i = 1; i < d.rows.length; i += 1) {
      const [a, b] = [d.rows[i - 1], d.rows[i]];
      assert.ok(Number(a.read) < Number(b.read) || (a.read === b.read && a.at >= b.at), `row ${i} is out of order`);
    }
    const stopped = d.rows.find(x => x.kind === "account stopped");
    assert.match(stopped.title, /LinkedIn Recruiter stopped/);
    assert.doesNotMatch(`${stopped.title} ${stopped.detail}`, /Read/, "the row does not read 'Read' before the act");
    assert.deepEqual(stopped.action.open, { screen: "connections", id: "conn-member-lena-rec" });
    const mention = d.rows.find(x => x.kind === "mention");
    assert.match(mention.title, /^Ruben Oostkamp mentioned you on Math/);
    const reply = d.rows.find(x => x.kind === "reply");
    assert.equal(reply.detail, "Hello Lena, thank you. Yes, I would like to hear more.");
    assert.equal(d.tabs.mentions, 1);
    assert.equal(d.tabs.accounts, 1);
  });

  it("read-alert marks one read; it moves after the unread ones; another member's alert is not found", async () => {
    const before = (await get("/api/screens/alerts")).body.data.rows;
    const first = before[0];
    const r = await call("POST", "/api/actions/read-alert", { body: { alertId: first.alertId } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    actionResultSchema.parse(r.body);
    assert.deepEqual(r.body.changes, [
      { record: "alert", id: first.alertId, field: "read", before: false, after: true }
    ]);
    const after = (await get("/api/screens/alerts")).body.data;
    assert.equal(after.unread, 3);
    assert.equal(after.rows.at(-1).alertId, first.alertId, "the read alert comes after the unread ones");
    assert.equal(after.rows.at(-1).read, true);
    const again = await call("POST", "/api/actions/read-alert", { body: { alertId: first.alertId } });
    assert.deepEqual(again.body.changes, [], "reading twice changes nothing");
    const other = await call("POST", "/api/actions/read-alert", { as: RUBEN, body: { alertId: before[1].alertId } });
    assert.equal(other.status, 404);
    assert.equal(other.body.ok, false);
    assert.equal((await get("/api/screens/alerts")).body.data.unread, 3, "Ruben's call changed nothing of Lena's");
    const bad = await call("POST", "/api/actions/read-alert", { body: { alertId: "x", extra: 1 } });
    assert.equal(bad.status, 400);
  });

  it("feedback: banner of the stopped account, the confirm box, in one SQL statement", async () => {
    await ins(
      "insert into message_draft (id, person_id, need_id, step, channel, text, status, template_id, sample) values ('zz-draft', 'test-person-01', $1, 1, 'InMail', 'Hello, a short call this week?', 'draft', null, true)",
      [HOLLISANT]
    );
    const r = await get("/api/screens/feedback?draftId=zz-draft");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    feedbackReadSchema.parse(r.body);
    assert.equal(r.sql, 2);
    const d = r.body.data;
    const ban = d.banners.find(b => b.product === "LinkedIn Recruiter");
    assert.ok(ban && ban.state === "stopped", "Lena's Recruiter line stopped");
    assert.ok(!ban.stillWorking.includes("LinkedIn Recruiter"));
    assert.equal(d.confirm.to.personId, "test-person-01");
    assert.equal(d.confirm.from.product, "LinkedIn Recruiter");
    assert.equal(d.confirm.words, 6);
    assert.equal(d.toastRules.length, 4);
    assert.equal(
      (await get("/api/screens/feedback?draftId=zz-draft", JORIS)).body.data.confirm,
      null,
      "a draft of a need Joris may not see"
    );
  });

  it("failures: six cards, the closest need to a broken link, the locked need, in one SQL statement", async () => {
    const r = await get(
      `/api/screens/failures?path=${encodeURIComponent("/needs/hollisant-2025-07")}&needId=zz-need-joris`
    );
    assert.equal(r.status, 200, JSON.stringify(r.body));
    failuresReadSchema.parse(r.body);
    assert.equal(r.sql, 2);
    const d = r.body.data;
    assert.equal(d.cards.find(c => c.kind === "session").message, "Your session ended. Sign in again.");
    assert.match(d.cards.find(c => c.kind === "offline").message, /offline/i);
    assert.match(d.cards.find(c => c.kind === "notfound").message, /not found/i);
    assert.equal(d.closestNeed.needId, HOLLISANT);
    assert.equal(d.locked.needId, "zz-need-joris");
    assert.equal(d.locked.team, "Team Delta");
    assert.deepEqual(d.locked.owners, ["Joris Vellacourt"]);
    assert.match(d.locked.request, /^Lena Marivaux \(Team Harbour\) asks to see Quaxolite Validation Lead/);
    const own = (await get(`/api/screens/failures?needId=${HOLLISANT}`)).body.data;
    assert.equal(own.locked, null, "a need Lena may see is not locked");
    assert.equal(own.closestNeed, null, "no broken link, no closest need");
  });

  it("shortcuts: the keys of the screen the person is on come first", async () => {
    const r = await get("/api/screens/shortcuts?on=people");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    shortcutsReadSchema.parse(r.body);
    assert.equal(r.sql, 1, "identity only: the keys are fixed words");
    assert.equal(r.body.data.areas[0].area, "People table");
    assert.equal(r.body.data.areas[0].here, true);
    assert.equal(r.body.data.areas.filter(a => a.here).length, 1);
    const need = (await get("/api/screens/shortcuts?on=need-page")).body.data;
    assert.equal(need.areas[0].area, "Everywhere");
    assert.equal(need.areas.filter(a => a.here).length, 0);
    assert.equal((await get("/api/screens/shortcuts?on=nowhere")).status, 400);
  });

  it("speed: the palette search answers within 0.8 s the first time and 0.3 s after (p95 of 30)", async () => {
    const t0 = performance.now();
    assert.equal((await get("/api/screens/palette?q=Contract")).status, 200);
    const first = performance.now() - t0;
    const times = [];
    for (let i = 0; i < 30; i += 1) {
      const t = performance.now();
      const r = await get(`/api/screens/palette?q=${["Hollisant", "matheo", "claims", "Ines"][i % 4]}`);
      times.push(performance.now() - t);
      assert.equal(r.status, 200);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.ceil(times.length * 0.95) - 1];
    console.log(
      `[speed] palette first ${first.toFixed(1)} ms; after: median ${times[15].toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, max ${times[times.length - 1].toFixed(1)} ms`
    );
    assert.ok(first < FIRST_MS, `first ${first} ms`);
    assert.ok(p95 < AFTER_MS, `p95 ${p95} ms`);
  });
});
