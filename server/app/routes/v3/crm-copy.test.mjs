// node --test crm-copy.test.mjs : todos 8 and 9 of PLAN.md section 4 lane 1, and the speed of every route (7 routes of PLAN.md section 1, and the open requests of lane copy-requests).
// Modes and sign-in on a scratch database with no table, then on one with no line; the wrong inputs, the logs and the speeds on the world of 25,000 invented people.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import { createFakeCrm, PLANT } from "../../crm-copy/tests/fake-crm.mjs";
import { makeScratch, captureConsole } from "../../crm-copy/tests/scratch-db.mjs";
import { engineOf, fullRun } from "../../crm-copy/tests/_helpers.mjs";
import { ensureCrmCopy } from "../../crm-copy/schema.mjs";
import { createSyncEngine } from "../../crm-copy/run.mjs";
import { enterWorld, WORLD, WORLD_SEED } from "../../crm-copy/read/tests/_world.mjs";
import { call, BASE, PERSON, refused, assertShape, timed, checkSpeed } from "../../crm-copy/read/tests/_call.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { wireCrmExecute } = await import(
  pathToFileURL(path.join(here, "../../../../src/contracts/crm-connector.mjs")).href
);
const { REASONS } = await import(pathToFileURL(path.join(here, "crm-sync.mjs")).href);
const logos = await import(pathToFileURL(path.join(here, "../../logos/logos.mjs")).href);
const cap = captureConsole();
const saved = process.env.CRM_MODE;
let scratch, empty, world, db;
before(async () => {
  scratch = await makeScratch();
  empty = scratch.db;
  world = await enterWorld();
  db = world.db;
});
after(async () => {
  cap.restore();
  wireCrmExecute(null);
  if (saved === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = saved;
  if (world) await world.leave();
  if (scratch) await scratch.drop();
});
const mode = m => {
  if (m === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = m;
};

/** @type {[string, string, unknown, string][]} */
const ROUTES = [
  ["GET", BASE, {}, ""],
  ["POST", `${BASE}/people`, {}, ""],
  ["GET", `${BASE}/person`, {}, "id=candidate:1"],
  ["POST", `${BASE}/clients`, {}, ""],
  ["GET", `${BASE}/client`, {}, "id=company:1"],
  ["GET", `${BASE}/client/proposals`, {}, "id=company:1"],
  ["GET", `${BASE}/client/activity`, {}, "id=company:1"],
  ["POST", `${BASE}/requests`, {}, ""] /* lane copy-requests: the open requests of every client */,
  ["GET", `${BASE}/request`, {}, "id=opportunity:1"]
];
const callAll = (database, headers = PERSON) =>
  Promise.all(ROUTES.map(([m, p, body, query]) => call(database, m, p, { headers, body, query })));
/** @param {import("../../db/database.mjs").Database} database */
const counting = database => {
  /** @type {string[]} */
  const seen = [];
  return {
    ...database,
    seen,
    /** @template R @param {string} text @param {unknown[]} [params] @returns {Promise<import("../../db/database.mjs").Rows<R>>} */
    query: (text, params) => {
      seen.push(String(text));
      return database.query(text, params);
    }
  };
};
const without = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));
const tableExists = async name => (await empty.query("select to_regclass($1) as t", [name])).rows[0].t !== null;

test("8 no sign-in is accepted on any route, in any mode; a session with no user id is not a person; the app's own token is", async () => {
  for (const m of [undefined, "real"]) {
    mode(m);
    for (const [method, p, body, query] of ROUTES) {
      assert.equal(
        await refused(() => call(db, method, p, { headers: {}, body, query })),
        "unauthenticated:",
        `${method} ${p} (${m ?? "sample"})`
      );
      assert.equal(
        await refused(() => call(db, method, p, { headers: { "x-vibe-auth-via": "session" }, body, query })),
        "unauthenticated:",
        `${p}: a session with no user id`
      );
    }
  }
  mode("real");
  assert.equal(
    (await call(db, "GET", BASE, { headers: { "x-vibe-auth-via": "app-token" } })).available,
    true,
    "the app token reads"
  );
});

/* The page and server agreement, point 3: the copy is read whatever CRM_MODE says. Before: with CRM_MODE unset every route answered
   { available: false, reason: REASONS.sample } with no query. Now: as real mode (the test below), no table made, nothing but selects. */
test("8 no CRM setting (CRM_MODE unset): every route reads the copy as in real mode; no table: 'the copy is empty', no table made, nothing but selects", async () => {
  mode(undefined);
  const c = counting(empty),
    answers = await callAll(c);
  for (const a of answers) {
    assert.deepEqual(a, {
      mode: "real",
      available: false,
      empty: true,
      reason: "The copy is empty: no import has run yet"
    });
    assertShape(assert, a, "notAvailable");
  }
  assert.ok(c.seen.every(t => /^\s*select/i.test(t)));
  assert.equal(await tableExists("crm_person"), false);
});

test("8 real mode, the tables do not exist: 'the copy is empty', no table made, nothing but selects", async () => {
  mode("real");
  wireCrmExecute(null);
  const c = counting(empty),
    answers = await callAll(c);
  for (const a of answers) {
    assert.deepEqual(a, {
      mode: "real",
      available: false,
      empty: true,
      reason: "The copy is empty: no import has run yet"
    });
    assertShape(assert, a, "notAvailable");
  }
  assert.ok(
    c.seen.every(t => /^\s*select/i.test(t)),
    `a read route ran something that is not a select: ${c.seen.find(t => !/^\s*select/i.test(t))}`
  );
  for (const t of ["crm_person", "crm_company", "crm_sync_run", "crm_action"])
    assert.equal(await tableExists(t), false, `${t} was made by a read route`);
});

test("8 real mode, the tables exist and hold nothing: every list empty, every count 0, syncedAt null", async () => {
  mode("real");
  await ensureCrmCopy(empty);
  const s = await call(empty, "GET", BASE);
  assertShape(assert, s, "status");
  assertShape(assert, s.logos, "status.logos"); /* the shapes file names the logos since 6 Dec */
  assert.deepEqual(
    s.logos,
    { withDomain: 0, found: 0, none: 0, unknown: 0, noDomain: 0 },
    "the logos (lane copy-logos) are counted: nothing yet"
  );
  assert.deepEqual([s.available, s.syncedAt, s.run, s.lastFailed, s.crm], [true, null, null, null, "not-wired"]);
  assert.ok(Object.values(s.counts).every(n => n === 0) && Object.keys(s.counts).length === 8);
  const p = await call(empty, "POST", `${BASE}/people`, {
    body: { counts: true, facets: ["state", "skill", "town", "owner"] }
  });
  assert.deepEqual(
    [p.available, p.total, p.people, p.views, p.facets],
    [
      true,
      0,
      [],
      { all: 0, consultants: 0, bench: 0, free60: 0, notcontacted: 0 },
      { state: [], skill: [], town: [], owner: [] }
    ]
  );
  const c = await call(empty, "POST", `${BASE}/clients`, { body: {} });
  assert.deepEqual([c.available, c.total, c.clients], [true, 0, []]);
  const none = { mode: "real", available: false, reason: "The copy does not hold this record" };
  assert.deepEqual(await call(empty, "GET", `${BASE}/person`, { query: "id=candidate:1" }), none);
  assert.deepEqual(await call(empty, "GET", `${BASE}/client`, { query: "id=company:1" }), none);
});

test("8 a small copy: syncedAt is the end of the last done run; a failure counts only when it came after it; the CRM call wired or not changes nothing but `crm`", async () => {
  mode("real");
  const fake = createFakeCrm({
    seed: 5,
    candidates: 80,
    resources: 10,
    companies: 8,
    contacts: 20,
    opportunities: 6,
    positionings: 10,
    actions: 15
  });
  const end = await fullRun(engineOf(createSyncEngine, empty, fake), "first");
  assert.equal(end.state, "done");
  const {
    rows: [d]
  } = await empty.query("select ended_at as at from crm_sync_run where id = $1", [end.id]);
  let s = await call(empty, "GET", BASE);
  assert.deepEqual(
    [s.syncedAt, s.run, s.lastFailed, s.counts.candidate, s.counts.resource, s.counts.removedPeople],
    [d.at, null, null, 80, 10, 0]
  );
  await empty.query(
    "insert into crm_sync_run (id, kind, started_at, ended_at, state) values ('old-fail', 'manual', now() - interval '3 days', now() - interval '3 days', 'failed')"
  );
  assert.equal(
    (await call(empty, "GET", BASE)).lastFailed,
    null,
    "a failure older than the last done run is not shown"
  );
  await empty.query(
    "insert into crm_sync_run (id, kind, started_at, ended_at, state) values ('new-fail', 'manual', now() + interval '1 second', now() + interval '2 seconds', 'failed')"
  );
  s = await call(empty, "GET", BASE);
  assert.deepEqual([s.lastFailed.state, s.syncedAt], ["failed", d.at]);
  await empty.query(
    "insert into crm_sync_run (id, kind, started_at, ended_at, state) values ('new-stop', 'manual', now() + interval '3 seconds', now() + interval '4 seconds', 'stopped')"
  );
  assert.equal((await call(empty, "GET", BASE)).lastFailed, null, "the newest ended run is a stop: no failure to show");
  const before = JSON.stringify((await call(empty, "POST", `${BASE}/people`, { body: { limit: 5 } })).people);
  fake.resetCalls();
  wireCrmExecute(fake.execute);
  const wired = await call(empty, "GET", BASE);
  assert.equal(wired.crm, "wired");
  assert.equal(
    JSON.stringify((await call(empty, "POST", `${BASE}/people`, { body: { limit: 5 } })).people),
    before,
    "wiring CRM changes no answer of the copy"
  );
  assert.equal(Object.keys(fake.calls).length, 0, "the read routes make no call to CRM");
  wireCrmExecute(null);
  assert.equal((await call(empty, "GET", BASE)).crm, "not-wired");
  assert.equal(
    (await call(db, "POST", `${BASE}/people`, { body: { limit: 1 } })).available,
    true,
    "not wired hides no existing copy"
  );
});

test("8 the router loads the file: its routes are registered (nine read routes + the logos route), none failed, none collides with another route", async () => {
  const { createAppRouter } = await import(pathToFileURL(path.join(here, "../../router.mjs")).href);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "copy-route-root-"));
  try {
    fs.symlinkSync(path.join(here, "crm-copy.mjs"), path.join(root, "crm-copy.mjs"));
    const router = await createAppRouter({ db: empty, roots: [root] });
    const r = router.report();
    assert.deepEqual(r.failed, [], "the router refused the file");
    assert.equal(
      r.registered,
      12 + 3 + 2 + 1 + 1 + 1 + 1
    ); /* + a stored file's text (lane parser-connect); + a person's CV records (lane person-cv); + the team from the copy (lane team-copy); + the person's picture (lane person-photos); the nine read routes (the open requests and one request since lane copy-requests), the logos route, the client picture and the kept list routes (lane client-logos-server), the three doubles routes, a person's files and one file (lane person-files) */
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  const all = await createAppRouter({ db: empty, roots: [path.join(here, "..")] });
  assert.ok(
    !all.report().failed.some(f => f.file.includes("crm-copy.mjs")),
    "with every other route file of the app, crm-copy.mjs still loads whole"
  );
});

const BAD = [
  ["people", { q: "x".repeat(201) }, "q"],
  ["people", { q: 5 }, "q"],
  ["people", { view: "everybody" }, "view"],
  ["people", { withinDays: 0 }, "withinDays"],
  ["people", { withinDays: 366 }, "withinDays"],
  ["people", { withinDays: 1.5 }, "withinDays"],
  ["people", { kind: "robot" }, "kind"],
  ["people", { states: Array.from({ length: 21 }, (_, i) => i) }, "states"],
  ["people", { states: ["a"] }, "states"],
  ["people", { states: "1" }, "states"],
  ["people", { skills: Array.from({ length: 11 }, (_, i) => `s${i}`) }, "skills"],
  ["people", { skills: ["x".repeat(61)] }, "skills"],
  ["people", { skills: [1] }, "skills"],
  ["people", { towns: Array.from({ length: 11 }, (_, i) => `t${i}`) }, "towns"],
  ["people", { owners: Array.from({ length: 11 }, (_, i) => `${i}`) }, "owners"],
  ["people", { clients: Array.from({ length: 11 }, (_, i) => `${i}`) }, "clients"],
  ["people", { ids: Array.from({ length: 201 }, (_, i) => `candidate:${i}`) }, "ids"],
  ["people", { exceptIds: Array.from({ length: 501 }, (_, i) => `candidate:${i}`) }, "exceptIds"],
  ["people", { removed: "maybe" }, "removed"],
  ["people", { sort: "random" }, "sort"],
  ["people", { dir: "up" }, "dir"],
  ["people", { offset: -1 }, "offset"],
  ["people", { offset: 1.5 }, "offset"],
  ["people", { limit: 201 }, "limit"],
  ["people", { limit: -1 }, "limit"],
  ["people", { limit: "5" }, "limit"],
  ["people", { facets: ["state", "salary"] }, "facets"],
  ["people", { facets: "state" }, "facets"],
  ["people", { facetQ: 5 }, "facetQ"],
  ["people", { counts: "yes" }, "counts"],
  ["people", [], null],
  ["people", "text", null],
  ["clients", { q: "x".repeat(201) }, "q"],
  ["clients", { sort: "age" }, "sort"],
  ["clients", { dir: "up" }, "dir"],
  ["clients", { limit: 0 }, "limit"],
  ["clients", { limit: 201 }, "limit"],
  ["clients", { offset: -5 }, "offset"],
  ["clients", { states: ["a"] }, "states"],
  ["clients", { owners: Array.from({ length: 11 }, (_, i) => `${i}`) }, "owners"],
  ["clients", { withOpenNeeds: "yes" }, "withOpenNeeds"],
  ["clients", [], null],
  ["requests", { q: "x".repeat(201) }, "q"],
  ["requests", { q: 5 }, "q"],
  ["requests", { limit: 0 }, "limit"],
  ["requests", { limit: 201 }, "limit"],
  ["requests", { limit: "5" }, "limit"],
  ["requests", { limit: 1.5 }, "limit"],
  ["requests", { offset: -1 }, "offset"],
  ["requests", { open: "yes" }, "open"],
  ["requests", { open: 1 }, "open"],
  ["requests", { client: "71001" }, "client"],
  ["requests", { client: "company:x" }, "client"],
  ["requests", { client: 5 }, "client"],
  ["requests", { exclude: Array.from({ length: 501 }, (_, i) => `opportunity:${i + 1}`) }, "exclude"],
  ["requests", { exclude: ["1"] }, "exclude"],
  ["requests", { exclude: "opportunity:1" }, "exclude"],
  ["requests", { sort: "random" }, "sort"],
  ["requests", { sort: "name" }, "sort"],
  ["requests", { dir: "up" }, "dir"],
  ["requests", [], null],
  ["requests", "text", null]
];
test("8 a wrong input answers 400 `invalid` and names the field", async () => {
  mode("real");
  for (const [route, body, field] of BAD)
    assert.equal(
      await refused(() => call(db, "POST", `${BASE}/${route}`, { body })),
      `invalid:${field ?? ""}`,
      `${route} ${JSON.stringify(body).slice(0, 60)}`
    );
  const ok = await call(db, "POST", `${BASE}/people`, {
    body: {
      q: "x".repeat(200),
      limit: 200,
      withinDays: 365,
      states: Array.from({ length: 20 }, (_, i) => i),
      skills: Array.from({ length: 10 }, () => "x".repeat(60))
    }
  });
  assert.equal(ok.available, true, "the limits themselves are accepted");
  const okRequests = await call(db, "POST", `${BASE}/requests`, {
    body: {
      q: "x".repeat(200),
      limit: 200,
      offset: 1000000,
      open: false,
      client: "company:1",
      sort: "answerDue",
      dir: "asc"
    }
  });
  assert.deepEqual(
    [okRequests.available, okRequests.limit, okRequests.requests],
    [true, 200, []],
    "the limits of the open requests are accepted"
  );
  assert.equal((await call(db, "POST", `${BASE}/requests`, { body: { limit: 1 } })).limit, 1);
  for (const q of ["", "id=", "id=1", "id=opportunity:x.", "id=company:1", "id=opportunity:" + "1".repeat(41)])
    assert.equal(await refused(() => call(db, "GET", `${BASE}/request`, { query: q })), "invalid:id", `request ${q}`);
  assert.equal(
    await refused(() => call(db, "GET", `${BASE}/request`, { query: "id=opportunity:930009" })),
    "not-found:id",
    "a removed request"
  );
  const okExclude = await call(db, "POST", `${BASE}/requests`, {
    body: { exclude: Array.from({ length: 500 }, (_, i) => `opportunity:${i + 1}`) }
  });
  assert.equal(okExclude.available, true, "500 entries in exclude are accepted");
});

test("9 the log lines hold the route, a code and counts: no name, mail, phone, find text or text of CRM", async () => {
  mode("real");
  const find = "quillon zymurgeon",
    skill = "kelvorix dramuth";
  cap.lines.length = 0;
  await call(db, "GET", BASE);
  await call(db, "POST", `${BASE}/people`, { body: { q: find, facets: ["skill"], counts: true } });
  await call(db, "POST", `${BASE}/people`, {
    body: { q: skill, skills: ["tenfolk"], towns: ["Fakeville"], limit: 10 }
  });
  await call(db, "GET", `${BASE}/person`, { query: "id=candidate:777" });
  await call(db, "POST", `${BASE}/clients`, { body: { q: "big planted firm" } });
  await call(db, "GET", `${BASE}/client`, { query: `id=company:${WORLD.bigClient}` });
  await call(db, "GET", `${BASE}/client`, { query: "name=" + encodeURIComponent("twin name firm") });
  await call(db, "POST", `${BASE}/requests`, { body: { q: "big planted firm" } });
  await call(db, "GET", `${BASE}/request`, { query: `id=opportunity:900001` });
  await refused(() => call(db, "POST", `${BASE}/people`, { body: { q: "x".repeat(300) } }));
  const mine = cap.lines.filter(l => l.startsWith("[crm-copy-read]"));
  assert.ok(mine.length >= 8, `the routes logged ${mine.length} lines`);
  for (const l of mine) assert.match(l, /^\[crm-copy-read\] [a-z-]+: [a-z-]+( [a-zA-Z]+=\d+)*$/, "route, code, counts");
  assert.ok(
    mine.some(l => l.startsWith("[crm-copy-read] requests: ok")),
    "the open requests log under their own name"
  );
  assert.ok(
    mine.some(l => l.startsWith("[crm-copy-read] request: ok")),
    "one request logs under its own name"
  );
  const text = cap.lines.join("\n").toLowerCase();
  const secrets = [
    ...createFakeCrm({ seed: WORLD_SEED }).secrets(),
    find,
    skill,
    "quillon",
    "zymurgeon",
    "big planted firm",
    "twin name firm",
    "planted note",
    WORLD.noteBody,
    "big-planted.invalid"
  ];
  for (const s of secrets) if (s.length > 3 && text.includes(s)) assert.fail(`a log line holds "${s.slice(0, 40)}"`);
  assert.ok(!text.includes(PLANT.mailDomain));
});

/* ---- lane copy-logos: the logo counts of the status answer, the logo mark of a client line and the route that starts the reading ---- */
const LOGO_ROWS = [
  ["L1", "Invented Lumen Firm", "lumen-a.example"],
  ["L2", "Invented Lumen Twin", "lumen-a.example"],
  ["L3", "Invented Brass Firm", "brass-b.example"],
  ["L4", "Invented Ghost Firm", null],
  ["L5", "Invented Removed Firm", "gone.example", true]
];
async function withLogoClients(rows, fn) {
  await ensureCrmCopy(empty);
  await empty.query("truncate crm_company");
  await empty.query("drop table if exists app_state");
  for (const [id, name, domain, removed] of rows)
    await empty.query(
      "insert into crm_company (crm_id, name, name_search, domain, removed_at) values ($1, $2, lower($2), $3, $4)",
      [id, name, domain, removed ? "2026-12-01T00:00:00Z" : null]
    );
  try {
    await fn();
  } finally {
    logos.setLogoReader(undefined);
    await empty.query("truncate crm_company");
    await empty.query("drop table if exists app_state");
  }
}

test("logos: the start route asks each domain once with the reader; the status counts add up; a client line gains logo", async () => {
  mode("real");
  wireCrmExecute(null);
  await withLogoClients(LOGO_ROWS, async () => {
    const asked = [];
    logos.setLogoReader(async domain => {
      asked.push(domain);
      return domain === "lumen-a.example" ? { type: "image/png", body: Buffer.from("x") } : null;
    });
    const before = await call(empty, "GET", BASE);
    assert.deepEqual(
      before.logos,
      { withDomain: 3, found: 0, none: 0, unknown: 3, noDomain: 1 },
      "before any reading: all unknown, no table made"
    );
    assert.equal(await tableExists("app_state"), false, "the read routes make no table");
    const started = await call(empty, "POST", `${BASE}/logos`);
    assert.deepEqual(started, {
      mode: "real",
      available: true,
      started: true,
      reason: null,
      running: true,
      total: 2,
      asked: 0
    });
    await logos.whenDone(empty);
    assert.deepEqual([...asked].sort(), ["brass-b.example", "lumen-a.example"], "each domain once");
    const s = await call(empty, "GET", BASE);
    assert.deepEqual(s.logos, { withDomain: 3, found: 2, none: 1, unknown: 0, noDomain: 1 });
    assert.equal(s.logos.found + s.logos.none + s.logos.unknown, s.logos.withDomain);
    assert.equal(s.logos.withDomain + s.logos.noDomain, 4, "the clients not removed");
    assertShape(assert, s, "status");
    assertShape(assert, s.logos, "status.logos"); /* the shapes file names the logos since 6 Dec */
    const list = await call(empty, "POST", `${BASE}/clients`, { body: {} });
    const mark = Object.fromEntries(list.clients.map(c => [c.crmNumber, c.logo]));
    assert.deepEqual(mark, { L1: true, L2: true, L3: false, L4: null, L5: null });
    for (const c of list.clients) {
      assert.ok(Object.keys(c).includes("logo"));
      assertShape(assert, c, "clientLine", c.id);
    }
    const again = await call(empty, "POST", `${BASE}/logos`);
    assert.deepEqual(
      [again.started, again.reason, again.running, again.total],
      [false, "nothing-to-ask", false, 0],
      "kept answers are not asked again"
    );
    assert.equal(asked.length, 2);
    assert.deepEqual(await call(empty, "POST", `${BASE}/logos`, { body: { stop: true } }), {
      mode: "real",
      available: true,
      started: false,
      reason: "not-running",
      running: false,
      total: 0,
      asked: 0
    });
  });
});

test("logos: no CRM setting answers as real mode (no reader given: not started, nothing asked); no reader given asks nothing and makes no table", async () => {
  await withLogoClients(LOGO_ROWS, async () => {
    const asked = [];
    /* The agreement, point 3. Before: with no CRM setting { available: false, reason: REASONS.sample } and no query. Now as in real mode. */
    mode(undefined);
    logos.setLogoReader(null);
    const n0 = await call(empty, "POST", `${BASE}/logos`);
    assert.deepEqual([n0.mode, n0.available, n0.started, n0.reason], ["real", true, false, "no-reader"]);
    assert.equal(await tableExists("app_state"), false);
    mode("real");
    logos.setLogoReader(null);
    const none = await call(empty, "POST", `${BASE}/logos`);
    assert.deepEqual([none.started, none.reason, none.running, none.total], [false, "no-reader", false, 0]);
    assert.equal(await tableExists("app_state"), false);
    assert.deepEqual(asked, []);
    /* Restored (round 2): with no CRM setting, a stand-in reader given the way a started server gives its reader (the route asks
       logoReader(realLogoReader), which answers the reader set here): the start, the stop request and what was asked. */
    mode(undefined);
    logos.setLogoReader(async domain => {
      asked.push(domain);
      return null;
    });
    const s1 = await call(empty, "POST", `${BASE}/logos`);
    assert.deepEqual([s1.mode, s1.available, s1.started], ["real", true, true], JSON.stringify(s1));
    const s2 = await call(empty, "POST", `${BASE}/logos`, { body: { stop: true } });
    assert.equal(s2.available, true);
    assert.ok(["stop-requested", "not-running"].includes(s2.reason), s2.reason);
    for (let i = 0; i < 100 && logos.readingState(empty).running; i++) await new Promise(r => setTimeout(r, 50));
    const domains = new Set(LOGO_ROWS.map(x => x[2]).filter(Boolean));
    assert.ok(
      asked.every(d => domains.has(d)),
      `only the clients' own domains were asked: ${asked.join(", ")}`
    );
  });
});

test("logos: sign-in as the other routes; a wrong body answers 400 invalid and names the field; the real reader is the app's own icon reader", async () => {
  mode("real");
  await withLogoClients(LOGO_ROWS, async () => {
    logos.setLogoReader(null);
    assert.equal(await refused(() => call(empty, "POST", `${BASE}/logos`, { headers: {} })), "unauthenticated:");
    assert.equal(
      await refused(() => call(empty, "POST", `${BASE}/logos`, { headers: { "x-vibe-auth-via": "session" } })),
      "unauthenticated:"
    );
    assert.equal(
      (await call(empty, "POST", `${BASE}/logos`, { headers: { "x-vibe-auth-via": "app-token" } })).reason,
      "no-reader",
      "the app's own token starts it"
    );
    assert.equal(await refused(() => call(empty, "POST", `${BASE}/logos`, { body: { stop: "yes" } })), "invalid:stop");
    assert.equal(await refused(() => call(empty, "POST", `${BASE}/logos`, { body: [] })), "invalid:");
    const src = fs.readFileSync(path.join(here, "crm-copy.mjs"), "utf8");
    assert.match(
      src,
      /import \{ iconOf, cleanHost \} from "\.\/icon\.mjs"/,
      "the reading goes through the app's existing icon reader"
    );
  });
});

test("logos: a stop request through the route ends the run within one domain; the log holds no client name", async () => {
  mode("real");
  const rows = Array.from({ length: 7 }, (_, i) => [
    `L${i + 1}`,
    `Invented Quillon Firm ${i + 1}`,
    `site-${i + 1}.example`
  ]);
  await withLogoClients(rows, async () => {
    const waiting = [];
    logos.setLogoReader(domain => new Promise(resolve => waiting.push({ domain, release: () => resolve(null) })));
    cap.lines.length = 0;
    try {
      assert.equal((await call(empty, "POST", `${BASE}/logos`)).started, true);
      for (let i = 0; i < 400 && waiting.length < 4; i++) await new Promise(r => setTimeout(r, 5));
      assert.equal(waiting.length, 4);
      const stop = await call(empty, "POST", `${BASE}/logos`, { body: { stop: true } });
      assert.deepEqual([stop.started, stop.reason, stop.running, stop.total], [false, "stop-requested", true, 7]);
      for (const w of waiting) w.release();
      await logos.whenDone(empty);
      assert.equal(waiting.length, 4, "no domain asked after the stop");
      assert.deepEqual(logos.readingState(empty).state, "stopped");
      assert.equal((await call(empty, "GET", BASE)).logos.none, 4);
      const text = cap.lines.join("\n").toLowerCase();
      assert.ok(!text.includes("quillon") && !text.includes("invented"), "a log line holds a client's name");
    } finally {
      logos.stopReading(empty);
      for (const w of waiting) w.release();
      await logos.whenDone(empty);
    }
  });
});

/* ---- the doubles routes (crm-copy/doubles.mjs; its own tests hold the rules, these hold the routes) ---- */
/** @type {[string, string, unknown][]} */
const DOUBLES = [
  ["POST", `${BASE}/doubles/check`, { people: [{ ref: "a" }] }],
  ["POST", `${BASE}/doubles`, {}],
  ["POST", `${BASE}/doubles/decide`, { pair: "candidate:1~aaaaaaaaaaaaaaaaaaaaaaaa", decision: "two" }]
];
const D_KEY = "select count(*) as n from app_state where left(key, 20) = '@server/crm-doubles.'";
const sorted = o => Object.keys(o).sort();
async function plantDoubles(database) {
  const one = (id, first, last, linkedin, mails, company) =>
    database.query(
      `insert into crm_person (id, kind, crm_id, first_name, last_name, linkedin_url, emails, name_search, raw_technical)
    values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9::jsonb)`,
      [
        id,
        id.split(":")[0],
        id.split(":")[1],
        first,
        last,
        linkedin,
        JSON.stringify(mails),
        `${first} ${last}`.toLowerCase(),
        JSON.stringify({
          attributes: { references: [{ id: "1", title: "Invented role", company, startYear: "2020" }] }
        })
      ]
    );
  await one(
    "candidate:88001",
    "Zenovia",
    "Pettibone",
    "http://www.linkedin.com/in/zenovia-pettibone-r8/",
    ["z.pettibone@pettibone-test.invalid"],
    "Harrowgate Mills SA"
  );
  await one("resource:88002", "Brannoch", "Utterly", null, ["BRANNOCH@utterly-test.invalid"], "Utterly Works");
  await one("candidate:88003", "Wilhelmina", "Garrowby", null, [], "Garrowby Foundry");
  await one("candidate:88004", "Wilhelmina", "Garrowby", null, [], "Garrowby Foundry");
}
const cleanDoubles = async database => {
  await database.query("delete from crm_person where id = any($1::text[])", [
    ["candidate:88001", "resource:88002", "candidate:88003", "candidate:88004"]
  ]);
  await database.query("delete from app_state where left(key, 20) = '@server/crm-doubles.'");
};

test("D1 the doubles routes accept no one who is not signed in, in any mode; a session with no user id is not a person; the app's own token is", async () => {
  for (const m of [undefined, "real"]) {
    mode(m);
    for (const [method, p, body] of DOUBLES) {
      assert.equal(
        await refused(() => call(db, method, p, { headers: {}, body })),
        "unauthenticated:",
        `${p} (${m ?? "sample"})`
      );
      assert.equal(
        await refused(() => call(db, method, p, { headers: { "x-vibe-auth-via": "session" }, body })),
        "unauthenticated:",
        `${p}: a session with no user id`
      );
    }
  }
  mode("real");
  await ensureCrmCopy(empty);
  assert.equal(
    (await call(empty, "POST", `${BASE}/doubles`, { headers: { "x-vibe-auth-via": "app-token" }, body: {} })).available,
    true,
    "the app token is accepted"
  );
});

test("D2 no CRM setting: the doubles routes read the copy as in real mode (before: { available: false, reason: REASONS.sample }, no query)", async () => {
  mode(undefined);
  const c = counting(empty);
  for (const [method, p, body] of DOUBLES) {
    if (p.endsWith("/decide")) {
      assert.equal(
        await refused(() => call(c, method, p, { body })),
        "not-found:pair",
        "a pair nobody proposed: 404, as in real mode"
      );
      continue;
    }
    const a = await call(c, method, p, { body });
    assert.deepEqual([a.mode, a.available], ["real", true], p);
    assert.doesNotMatch(JSON.stringify(a), /sample mode/, p);
  }
});

test("D3 real mode, a wrong input: 400 `invalid` with the field's name; a pair nobody proposed: 404; no table is made by a read", async () => {
  mode("real");
  await ensureCrmCopy(empty);
  const bad = [
    ["doubles/check", {}, "people"],
    ["doubles/check", { people: [] }, "people"],
    ["doubles/check", { people: [{}] }, "ref"],
    ["doubles/check", { people: [{ ref: "a", mails: "x" }] }, "mails"],
    ["doubles/check", [], ""],
    ["doubles", { limit: 0 }, "limit"],
    ["doubles", { limit: 201 }, "limit"],
    ["doubles", { offset: -1 }, "offset"],
    ["doubles", { refs: "a" }, "refs"],
    ["doubles/decide", {}, "pair"],
    ["doubles/decide", { pair: "nonsense", decision: "same" }, "pair"],
    ["doubles/decide", { pair: "candidate:1~aaaaaaaaaaaaaaaaaaaaaaaa", decision: "maybe" }, "decision"]
  ];
  for (const [route, body, field] of bad)
    assert.equal(
      await refused(() => call(db, "POST", `${BASE}/${route}`, { body })),
      `invalid:${field}`,
      `${route} ${JSON.stringify(body).slice(0, 50)}`
    );
  assert.equal(
    await refused(() =>
      call(empty, "POST", `${BASE}/doubles/decide`, {
        body: { pair: "candidate:1~aaaaaaaaaaaaaaaaaaaaaaaa", decision: "same" }
      })
    ),
    "not-found:pair"
  );
  const world = await call(db, "POST", `${BASE}/doubles`, { body: {} });
  assert.deepEqual([world.available, world.total, world.pairs], [true, 0, []]);
  assert.equal(
    (await db.query("select to_regclass('app_state') as t")).rows[0].t,
    null,
    "the list route makes no table"
  );
});

test("D4 the three routes together: a link by address, a doubtful pair, the list, the recruiter's answer, the same answer after; the shapes; nothing but app_state rows is written", async () => {
  mode("real");
  await ensureCrmCopy(empty);
  await plantDoubles(empty);
  try {
    const tableNames = async () =>
      (
        await empty.query(
          "select tablename from pg_tables where schemaname = 'public' and tablename <> 'app_state' order by 1"
        )
      ).rows.map(r => r.tablename);
    const tablesBefore = await tableNames();
    const people = [
      {
        ref: "p-1",
        name: "Z. Pettibone",
        linkedin: "https://BE.linkedin.com/in/Zenovia-Pettibone-R8?x=1",
        mails: [],
        employer: "other"
      },
      { ref: "p-2", mails: ["  brannoch@UTTERLY-test.invalid "] },
      {
        ref: "p-3",
        name: "garrowby WILHELMINA",
        employer: "Garrowby Foundry S.A.",
        linkedin: "https://www.linkedin.com/in/wil-g-2"
      },
      { ref: "p-4", name: "Nobody Known" }
    ];
    const a = await call(empty, "POST", `${BASE}/doubles/check`, { body: { people, birthDate: "1888-01-01" } });
    assert.deepEqual(sorted(a), ["available", "checked", "doubtful", "linked", "mode", "results"]);
    assert.deepEqual([a.mode, a.available, a.checked, a.linked, a.doubtful], ["real", true, 4, 2, 2]);
    for (const r of a.results) assert.deepEqual(sorted(r), ["doubtful", "links", "ref"]);
    assert.deepEqual(
      a.results.map(r => r.ref),
      ["p-1", "p-2", "p-3", "p-4"],
      "the order of the request"
    );
    assert.deepEqual(a.results[0].links, [
      { id: "candidate:88001", kind: "candidate", crmNumber: "88001", via: "linkedin" }
    ]);
    assert.deepEqual(a.results[1].links, [
      { id: "resource:88002", kind: "consultant", crmNumber: "88002", via: "mail" }
    ]);
    assert.deepEqual(a.results[2].links, []);
    assert.deepEqual(
      a.results[2].doubtful.map(d => [d.id, d.kind, d.crmNumber, d.why]),
      [
        ["candidate:88003", "candidate", "88003", ["name", "employer"]],
        ["candidate:88004", "candidate", "88004", ["name", "employer"]]
      ]
    );
    assert.deepEqual(sorted(a.results[2].doubtful[0]), ["crmNumber", "id", "kind", "pair", "why"]);
    const again = await call(empty, "POST", `${BASE}/doubles/check`, { body: { people } });
    assert.deepEqual(again, a, "a second run answers the same");
    assert.deepEqual(
      (
        await empty.query("select distinct updated_by from app_state where left(key, 20) = '@server/crm-doubles.'")
      ).rows.map(r => r.updatedBy),
      ["u-invented"],
      "the rows say who wrote them: the signed-in person's id"
    );
    assert.equal(
      (await empty.query(D_KEY)).rows[0].n,
      2 + 2 + 2,
      "two links, the two linked pairs that wait for a merge, two look-alike pairs: none doubled"
    );
    const l = await call(empty, "POST", `${BASE}/doubles`, { body: { refs: ["p-3"] } });
    assert.deepEqual(sorted(l), ["available", "limit", "mode", "offset", "pairs", "total"]);
    assert.deepEqual(
      [l.total, l.offset, l.limit, l.pairs.length, l.pairs.map(x => x.ref)],
      [2, 0, 50, 2, ["p-3", "p-3"]]
    );
    assert.deepEqual(sorted(l.pairs[0]), ["at", "copy", "employer", "linked", "pair", "ref", "why"]);
    assert.equal(l.pairs[0].linked, false, "a look-alike pair is not linked before the recruiter answers");
    assertShape(assert, l.pairs[0].copy, "personLine", "pair.copy");
    assert.equal(l.pairs[0].employer, "Garrowby Foundry");
    const p0 = await call(empty, "POST", `${BASE}/doubles`, { body: { limit: 1, offset: 0 } }),
      p1 = await call(empty, "POST", `${BASE}/doubles`, { body: { limit: 1, offset: 1 } });
    assert.ok(p0.total >= 2 && p0.total === p1.total && p0.pairs[0].pair !== p1.pairs[0].pair);
    const yes = await call(empty, "POST", `${BASE}/doubles/decide`, {
      body: { pair: a.results[2].doubtful[0].pair, decision: "same" }
    });
    assert.deepEqual(yes, {
      mode: "real",
      available: true,
      ok: true,
      pair: a.results[2].doubtful[0].pair,
      decision: "same",
      link: { id: "candidate:88003", kind: "candidate", crmNumber: "88003", via: "decision" }
    });
    assert.equal(
      (await call(empty, "POST", `${BASE}/doubles`, { body: { refs: ["p-3"] } })).total,
      0,
      "linked: no pair left for this person"
    );
    assert.deepEqual(
      (await call(empty, "POST", `${BASE}/doubles/check`, { body: { people: [people[2]] } })).results[0].links.map(
        x => [x.id, x.via]
      ),
      [["candidate:88003", "decision"]]
    );
    assert.equal(
      await refused(() =>
        call(empty, "POST", `${BASE}/doubles/decide`, {
          body: { pair: a.results[2].doubtful[0].pair, decision: "two" }
        })
      ),
      "conflict:decision"
    );
    assert.deepEqual(await tableNames(), tablesBefore, "no table made by the routes (app_state is the app's own)");
  } finally {
    await cleanDoubles(empty);
  }
});

test("D5 the doubles routes log the route, a code and counts: no name, mail, address or employer", async () => {
  mode("real");
  await plantDoubles(empty);
  cap.lines.length = 0;
  try {
    const people = [
      {
        ref: "q-1",
        name: "Wilhelmina Garrowby",
        employer: "Garrowby Foundry",
        linkedin: "https://www.linkedin.com/in/wil-secret-slug",
        mails: ["wil.secret@garrowby-test.invalid"]
      }
    ];
    const a = await call(empty, "POST", `${BASE}/doubles/check`, { body: { people } });
    await call(empty, "POST", `${BASE}/doubles`, { body: {} });
    await call(empty, "POST", `${BASE}/doubles/decide`, {
      body: { pair: a.results[0].doubtful[0].pair, decision: "two" }
    });
    await refused(() =>
      call(empty, "POST", `${BASE}/doubles/decide`, {
        body: { pair: "candidate:1~aaaaaaaaaaaaaaaaaaaaaaaa", decision: "two" }
      })
    );
    await refused(() => call(empty, "POST", `${BASE}/doubles/check`, { body: { people: [{}] } }));
  } finally {
    await cleanDoubles(empty);
  }
  const mine = cap.lines.filter(l => l.startsWith("[crm-doubles]"));
  assert.ok(mine.length >= 5, `the routes logged ${mine.length} lines`);
  for (const l of mine) assert.match(l, /^\[crm-doubles\] [a-z-]+: [a-z-]+( [a-zA-Z]+=\d+)*$/);
  assert.ok(mine.some(l => l.includes("not-found")) && mine.some(l => l.includes("invalid")));
  const text = cap.lines.join("\n").toLowerCase();
  for (const s of ["wilhelmina", "garrowby", "wil-secret", "wil.secret", "linkedin.com", "-test.invalid", "foundry"])
    assert.ok(!text.includes(s), `a log line holds "${s}"`);
});

test("speed: each route, 20 calls, the slowest but one (the limits of PLAN.md section 1; a miss is reported with the load, never raised)", async () => {
  mode("real");
  process.stderr.write(
    `SPEED machine: ${os.cpus().length} cpus, load average ${os
      .loadavg()
      .map(x => x.toFixed(1))
      .join(" ")} at the start\n`
  );
  const run = async (label, limit, fn) => {
    await fn();
    const t = await timed(fn);
    checkSpeed(assert, `${label} [best ${t.best.toFixed(1)}, worst ${t.worst.toFixed(1)}]`, t.p19, limit);
  };
  const people = body => () => call(db, "POST", `${BASE}/people`, { body });
  await run("GET copy (status)", 60, () => call(db, "GET", BASE));
  await run("POST people: a page, no find", 80, people({}));
  await run("POST people: a find of two words (a name)", 120, people({ q: "quillon zymurgeon" }));
  await run("POST people: a find of two words (two common skills)", 120, people({ q: "kelvorix dramuth" }));
  await run("POST people: a find of one common word", 120, people({ q: "kelvorix" }));
  await run(
    "POST people: three filters",
    150,
    people({ kind: "candidate", states: [0, 1, 2], skills: ["tenfolk"], towns: ["Fakeville", "Sampleton"] })
  );
  await run(
    "POST people: facets (state, skill, town, owner)",
    300,
    people({ facets: ["state", "skill", "town", "owner"] })
  );
  await run("POST people: counts of the views", 150, people({ counts: true, limit: 50 }));
  await run("POST people: page 400 of 50, sorted by name", 120, people({ sort: "name", offset: 20000 }));
  await run("GET person (one, with its history)", 60, () =>
    call(db, "GET", `${BASE}/person`, { query: "id=candidate:777" })
  );
  await run("POST clients: a page of 50", 150, () => call(db, "POST", `${BASE}/clients`, { body: {} }));
  await run("POST clients: sorted by the last contact", 150, () =>
    call(db, "POST", `${BASE}/clients`, { body: { sort: "lastContact", dir: "desc" } })
  );
  await run("POST clients: sorted by relationship, filtered by levels", 150, () =>
    call(db, "POST", `${BASE}/clients`, { body: { sort: "relationship", levels: ["top", "strong", "none"] } })
  );
  await run("GET client (50 contacts, 30 needs, 200 proposals)", 200, () =>
    call(db, "GET", `${BASE}/client`, { query: `id=company:${WORLD.bigClient}` })
  );
  await run("GET client/proposals (page of 50)", 100, () =>
    call(db, "GET", `${BASE}/client/proposals`, { query: `id=company:${WORLD.bigClient}&limit=50` })
  );
  await run("GET client/activity (page of 100)", 100, () =>
    call(db, "GET", `${BASE}/client/activity`, { query: `id=company:${WORLD.bigClient}` })
  );
  await run("POST requests: the first page of the open requests", 150, () =>
    call(db, "POST", `${BASE}/requests`, { body: {} })
  );
  await run("POST requests: a find of two words", 150, () =>
    call(db, "POST", `${BASE}/requests`, { body: { q: "planted need" } })
  );
  await run("GET request (one, with its text)", 60, () =>
    call(db, "GET", `${BASE}/request`, { query: `id=opportunity:900001` })
  );
});
