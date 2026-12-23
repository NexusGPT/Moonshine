/* renidly is the repo's FAKE on a free
   127.0.0.1 port (adapters/renidly/fixtures/fake-renidly.mjs), every call counted; the find-similar tool is a fake behind an invalid address
   (as similar.test.ts); any other outside address throws. The database is a scratch database of this file (app_found_scratch_*, made by
   _harness.ts with the app's tables and the migrations, dropped at the end). Invented people and keys only.
   The store "cannot be reached" case: the routes get a database object that answers every statement as the real one EXCEPT those that name
   found_person (they fail with 42501, permission denied), so today's writes work and every store write fails.
   Run: node --test server/app/found/wiring.test.ts */
import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { scratch } from "./_harness.ts";
import { mayContact } from "./store.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const V3 = path.join(HERE, "../routes/v3");
const { ApiError } = await import(pathToFileURL(path.join(HERE, "../router.ts")).href);
const RUN = await import(pathToFileURL(path.join(V3, "people-run.ts")).href);
const PS = await import(pathToFileURL(path.join(V3, "people-search.ts")).href);
const PF = await import(pathToFileURL(path.join(V3, "person-full.ts")).href);
const SIM = await import(pathToFileURL(path.join(V3, "similar.ts")).href);
const FIX = path.join(HERE, "../../../connectors/people-search/renidly/lib/fixtures");
const { startFake, row, record } = await import(pathToFileURL(path.join(FIX, "fake-renidly.ts")).href);
const MIGRATE = path.resolve(HERE, "../migrations/run.ts");
const DOOR = await import(pathToFileURL(path.join(HERE, "people-connector.ts")).href);
const { forgetSettings } = await import(pathToFileURL(path.join(HERE, "../../settings/load.ts")).href);
const FIXTURE_SETTINGS = path.join(HERE, "../../connectors/fixtures/settings.yaml");

let S, F, db, realFetch, dir;
const ENV = [
  "MOONSHINE_SETTINGS",
  "APP_PEOPLE_VENDOR",
  "APP_RENIDLY_BASE",
  "APP_RENIDLY_KEY_FILE",
  "APP_RENIDLY_API_KEY",
  "APP_PDL_LIVE",
  "APP_PDL_LIVE_FILE",
  "APP_PDL_KEY_FILE",
  "APP_PDL_KEY",
  "APP_PDL_RUN_PAGES",
  "APP_LINKDAPI_TOOL_ID",
  "APP_LINKDAPI_CREDENTIAL_ID",
  "CRM_RELAY_API_KEY",
  "CRM_RELAY_BASE_URL",
  "CRM_RELAY_KEY_FILE"
];
const saved: { [name: string]: string | undefined } = {};
const HEAD = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-wire" };
const ROUTES = [...PS.routes, ...RUN.routes, ...PF.routes, ...SIM.routes];
const call = async (method, p, body, { params = {}, query = "", on = db } = {}) => {
  const r = ROUTES.find(x => x.method === method && x.path === p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  return r.handler({
    req: { headers: HEAD },
    res: {},
    requestId: "wire",
    twin: false,
    params,
    query: new URLSearchParams(query),
    db: on,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  });
};
/** The real database, except every statement that names found_person fails (42501): a store that cannot be reached. */
const noStore = real => ({
  query: (t, p) =>
    /found_person/.test(String(t))
      ? Promise.reject(Object.assign(new Error("permission denied for table found_person"), { code: "42501" }))
      : real.query(t, p)
});
const R = "/api/v3/people-search/run",
  P = "/api/v3/people-search/person";
const CAL = {
  fields: { titles: { inc: ["Software Engineer"] }, loc: { inc: ["Belgium"] }, key: { inc: ["startup"] } }
};
const LI = i => "https://www.linkedin.com/in/inv-handle-" + i;
const SEARCH = /\/people\/search$/,
  RECORD = /\/people\/profile$/;
const count = re => F.calls.filter(c => re.test(c.path)).length;
const found = async () =>
  !(await tables())
    ? []
    : (
        await db.query(
          'select key, handle, vendor_ids, seen_count, short is not null as s, "full" is not null as f, contact from found_person order by key'
        )
      ).rows;
const sourcesOf = async key =>
  (await db.query("select run_id from found_person_source where person_key = $1 order by run_id", [key])).rows.map(
    x => x.run_id
  );
const tables = async () => (await db.query("select to_regclass('public.found_person') is not null as t")).rows[0].t;
const runDocs = async id =>
  (
    await db.query("select key, value from app_state where left(key, length($1)) = $1 order by key", [
      RUN.RUN_PREFIX + id
    ])
  ).rows;
/* The run, person and similar routes go through the connector door: the fixture connector of the settings, its search, getProfile and
   similar planted to answer invented people with a LinkedIn address (the store keys a person by that handle). */
const doorPerson = i => ({
  id: "inv-w-" + i,
  name: "Invented Wire " + i,
  headline: "Invented planner",
  location: null,
  url: LI(i),
  positions: [],
  education: [],
  skills: [],
  languages: []
});
const onDoor = () => {
  process.env.MOONSHINE_SETTINGS = FIXTURE_SETTINGS;
  forgetSettings();
  DOOR.forgetConnectorCalls();
  DOOR.plantForTests();
  DOOR.plantForTests("fixture", "search", async () => ({
    people: [0, 1, 2, 3, 4].map(doorPerson),
    total: 5,
    next: null
  }));
  DOOR.plantForTests("fixture", "getProfile", async ({ id }) => doorPerson(Number(id.slice("inv-w-".length))));
};
const asked = fn => DOOR.connectorCalls("fixture", fn);

describe("found store wiring (round 5)", () => {
  before(async () => {
    for (const k of ENV) saved[k] = process.env[k];
    S = await scratch("wiring", { found: false });
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: S.url },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    db = S.db;
    F = await startFake();
    realFetch = globalThis.fetch;
  });
  after(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    forgetSettings();
    DOOR.plantForTests();
    if (F) await F.stop();
    if (S) await S.drop();
  });
  beforeEach(async () => {
    F.calls.length = 0;
    F.script.length = 0;
    F.records.clear();
    F.emails.clear();
    F.phones.clear();
    for (const k of ENV) delete process.env[k];
    forgetSettings();
    DOOR.plantForTests();
    dir = mkdtempSync(path.join(os.tmpdir(), "app-wire-"));
    writeFileSync(path.join(dir, "paid.live"), "");
    Object.assign(process.env, {
      APP_PEOPLE_VENDOR: "renidly",
      APP_RENIDLY_BASE: F.base,
      APP_RENIDLY_KEY_FILE: path.join(FIX, "invented-renidly.key"),
      APP_PDL_LIVE_FILE: path.join(dir, "paid.live"),
      APP_PDL_KEY_FILE: path.join(FIX, "no-such-pdl-key")
    });
    globalThis.fetch = async (url, init) => {
      if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return realFetch(url, init);
      throw new Error("an outside call in a test: refused");
    };
    F.listFor = q => (q.summary === "startup" ? Array.from({ length: 5 }, (_, i) => row(i)) : []);
    for (let i = 0; i < 10; i++) F.records.set("inv-handle-" + i, record(i));
    await db.query("delete from app_state where key like '@server/people%'");
    if (await tables()) {
      await db.query("delete from found_person_source");
      await db.query("delete from found_person");
    }
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    rmSync(dir, { recursive: true, force: true });
  });

  it("W4a a run's page through the connector door writes its people to the store: one record per person by LinkedIn handle, filed under the connector's name, the source row names the run; the same run asked again adds no record and no second sighting", async () => {
    onDoor();
    const a = await call("POST", R, { criteria: CAL, max: 5 });
    assert.equal(a.people.length, 5);
    assert.equal(asked("search"), 1, "one search call, as without the store");
    const rows = await found();
    assert.deepEqual(
      rows.map(x => [x.key, x.vendor_ids]),
      [0, 1, 2, 3, 4].map(i => ["li:inv-handle-" + i, { fixture: ["inv-w-" + i] }])
    );
    assert.deepEqual(await sourcesOf("li:inv-handle-0"), [a.runId]);
    assert.ok(!("storeMisses" in a), "no miss: the answer is as before");
    const g = await call("GET", "/api/v3/people-search/run/:id", null, { params: { id: a.runId }, query: "from=0" });
    assert.equal(g.people.length, 5);
    await call("POST", R, { runId: a.runId }); /* the same run asked again: nothing more to read */
    assert.deepEqual(
      (await found()).map(x => [x.key, x.seen_count]),
      rows.map(x => [x.key, 1])
    );
    assert.deepEqual(await sourcesOf("li:inv-handle-0"), [a.runId]);
  });

  it("W4b a full profile read through the connector door writes `full` and keeps `short`; no contact part (the door reads none); the paid call is the route's alone, and a second press pays nothing", async () => {
    onDoor();
    const a = await call("POST", R, { criteria: CAL, max: 5 });
    const id = a.people[1].id;
    const r = await call("POST", P, { runId: a.runId, id, contact: true });
    assert.equal(r.people.length, 1);
    assert.equal(asked("getProfile"), 1, "one profile call");
    assert.ok(!("storeMisses" in r));
    const p = (await found()).find(x => x.key === "li:inv-handle-1");
    assert.ok(p, "the store holds the person");
    assert.deepEqual([p.s, p.f], [true, true]);
    assert.ok(!p.contact || !Object.keys(p.contact).length, "no e-mail and no phone part");
    const again = await call("POST", P, { runId: a.runId, id, contact: true }); /* paid once: no second call */
    assert.equal(asked("getProfile"), 1);
    assert.equal(again.people.length, 1);
    assert.equal(again.paid, 0);
  });

  it('W2 the person page\'s "Get full info" writes the profile to the store; a profile answered from the pay-once store is given to it too, with no call', async () => {
    const r = await call("POST", PF.PATH, { personId: "rn-inv-3", linkedin: LI(3) });
    assert.equal(count(RECORD), 1);
    assert.ok(!("storeMisses" in r));
    const p = (await found()).find(x => x.key === "li:inv-handle-3");
    assert.ok(p && p.f, "the found store holds the full profile");
    await db.query("delete from found_person_source");
    await db.query("delete from found_person");
    const r2 = await call("POST", PF.PATH, {
      personId: "rn-inv-3",
      linkedin: LI(3)
    }); /* held by the pay-once store: no call */
    assert.equal(r2.credits, 0);
    assert.equal(count(RECORD), 1);
    assert.ok(
      (await found()).find(x => x.key === "li:inv-handle-3" && x.f),
      "given to the found store again, with no paid read"
    );
  });

  it("W4c a store that cannot be reached: the run through the connector door, its documents and the paid reads are as without the store; storeMisses is counted and answered", async () => {
    onDoor();
    const off = noStore(db);
    const a = await call("POST", R, { criteria: CAL, max: 5 }, { on: off });
    assert.equal(a.people.length, 5);
    assert.equal(a.status, "done");
    assert.equal(a.storeMisses, 5, "the page's 5 people are counted as missed");
    const docs = await runDocs(a.runId);
    const runDoc = docs.find(d => d.key === RUN.RUN_PREFIX + a.runId).value;
    assert.ok(!("storeMisses" in runDoc), "the run document holds nothing of the store");
    assert.deepEqual(
      docs.filter(d => /\.p\d+$/.test(d.key)).flatMap(d => d.value.people.map(p => p.id)),
      a.people.map(p => p.id)
    );
    const r = await call("POST", P, { runId: a.runId, id: a.people[0].id }, { on: off });
    assert.equal(r.people.length, 1);
    assert.equal(r.storeMisses, 1);
    assert.equal(asked("search"), 1);
    assert.equal(asked("getProfile"), 1, "the same paid calls as with the store");
    assert.equal((await tables()) ? (await found()).length : 0, 0, "the store holds nothing of this run");
  });

  it("W1 the similar run through the connector door writes its people to the store under the connector's name, with its need; one similar() call a seed, as without the store", async () => {
    onDoor();
    DOOR.plantForTests("fixture", "similar", async () => ({ people: [doorPerson(7), doorPerson(8)] }));
    const a = await call("POST", "/api/v3/similar/run", { need: "need-inv-1", seeds: [{ id: "inv-w-0" }], max: 5 });
    await SIM.whenDone(a.runId);
    const g = await call("GET", "/api/v3/similar/run/:id", null, { params: { id: a.runId } });
    assert.equal(g.status, "done");
    assert.ok(!("storeMisses" in g));
    const rows = (await found()).filter(x => x.key === "li:inv-handle-7" || x.key === "li:inv-handle-8");
    assert.deepEqual(
      rows.map(x => [x.key, x.s, x.vendor_ids]),
      [
        ["li:inv-handle-7", true, { fixture: ["inv-w-7"] }],
        ["li:inv-handle-8", true, { fixture: ["inv-w-8"] }]
      ]
    );
    assert.deepEqual(
      (
        await db.query("select distinct need_id from found_person_source where person_key = 'li:inv-handle-7'")
      ).rows.map(x => x.need_id),
      ["need-inv-1"]
    );
    assert.equal(asked("similar"), 1);
  });

  it("W3 mayContact is false for a row with no LinkedIn handle, also after a link run", () => {
    assert.equal(mayContact({ handle: null, crm_do_not_contact: null, crm_checked_at: "2026-12-08T00:00:00Z" }), false);
    assert.equal(
      mayContact({ handle: "inv-x", crm_do_not_contact: null, crm_checked_at: "2026-12-08T00:00:00Z" }),
      true
    );
  });
});
