/* A lock is held on ANOTHER connection of the scratch database, as the backfill holds it.
   F1 (P2a, P2b) one wait per request; F2 (P3a) "Get full info" answered from the pay-once store waits at most 2 s; F3 (P1) the similar run's
   document holds nothing of the store; F4 the order (the store after today's write). The run, person and similar routes go through the connector door
   (the fixture connector, planted); "Get full info" of the person page (person-full.ts) still reads renidly.
   renidly is the repo's fake on 127.0.0.1; People Data Labs and the similar tool are fakes in fetch; no other address. Invented people and keys.*/
import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";
import { scratch, runNode, BACKFILL } from "./_harness.ts";
import { applyFoundSchema } from "./schema.ts";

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
const STORE_LOCK = 726650078;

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
const ROUTES = [...PS.routes, ...RUN.routes, ...PF.routes, ...SIM.routes];
const call = async (method, p, body, { params = {}, query = "", on = db } = {}) => {
  const r = ROUTES.find(x => x.method === method && x.path === p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  return r.handler({
    req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-r6" } },
    res: {},
    requestId: "r6",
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
const R = "/api/v3/people-search/run",
  P = "/api/v3/people-search/person";
const CAL = {
  fields: { titles: { inc: ["Software Engineer"] }, loc: { inc: ["Belgium"] }, key: { inc: ["startup"] } }
};
const LI = i => "https://www.linkedin.com/in/inv-handle-" + i;
const conn = async () => {
  const c = new pg.Client({ connectionString: S.url });
  await c.connect();
  return c;
};
/** Runs fn while another connection holds `hold` inside its own open transaction, released after HOLD_MS at the latest (as a backfill
    ends): a route that waits without limit then answers after HOLD_MS instead of never. Returns [result, ms]. */
const HOLD_MS = 6000;
async function whileHeld(hold, fn) {
  const other = await conn();
  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    try {
      await other.query("rollback");
    } catch {
      /* ended */
    }
  };
  try {
    await other.query("begin");
    await hold(other);
    const timer = setTimeout(release, HOLD_MS);
    const t0 = Date.now();
    const r = await fn();
    const ms = Date.now() - t0;
    clearTimeout(timer);
    return [r, ms];
  } finally {
    await release();
    await other.end();
  }
}
const storeLock = c => c.query("select pg_advisory_xact_lock($1)", [STORE_LOCK]);
/* The run, person and similar routes go through the connector door: the fixture connector of the settings, planted to answer invented
   people with a LinkedIn address. */
const doorPerson = i => ({
  id: "inv-r6-" + i,
  name: "Invented Six " + i,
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
  DOOR.plantForTests("fixture", "getProfile", async ({ id }) => doorPerson(Number(id.slice("inv-r6-".length))));
  DOOR.plantForTests("fixture", "similar", async () => ({ people: [doorPerson(7), doorPerson(8)] }));
};

describe("found store round 6", () => {
  before(async () => {
    for (const k of ENV) saved[k] = process.env[k];
    S = await scratch("round6", { found: true });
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
    F.records.clear();
    F.emails.clear();
    F.phones.clear();
    for (const k of ENV) delete process.env[k];
    forgetSettings();
    DOOR.plantForTests();
    dir = mkdtempSync(path.join(os.tmpdir(), "app-r6-"));
    writeFileSync(path.join(dir, "paid.live"), "");
    writeFileSync(path.join(dir, "pdl.key"), "invented-key");
    Object.assign(process.env, {
      APP_PEOPLE_VENDOR: "renidly",
      APP_RENIDLY_BASE: F.base,
      APP_RENIDLY_KEY_FILE: path.join(FIX, "invented-renidly.key"),
      APP_PDL_LIVE_FILE: path.join(dir, "paid.live"),
      APP_PDL_KEY_FILE: path.join(dir, "pdl.key")
    });
    globalThis.fetch = async (url, init) => {
      if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return realFetch(url, init);
      throw new Error("an outside call in a test: refused");
    };
    F.listFor = q => (q.summary === "startup" ? Array.from({ length: 5 }, (_, i) => row(i)) : []);
    for (let i = 0; i < 10; i++) {
      F.records.set("inv-handle-" + i, record(i));
      F.emails.set(LI(i), { email: `inv${i}@invented.invalid`, confidence: "high" });
      F.phones.set(LI(i), [
        { phone: "+44 7700 900003 0" + i, type: "work", line_type: "mobile", country: "BE", is_shared: false }
      ]);
    }
    await db.query("delete from app_state where key like '@server/people%'");
    await db.query("delete from found_person_source");
    await db.query("delete from found_person");
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    rmSync(dir, { recursive: true, force: true });
  });

  it("F1 (P2a) a person read through the connector door while the store's lock is held answers near 2 s, not 6 s; the profile is counted as missed, paid once", async () => {
    onDoor();
    const a = await call("POST", R, { criteria: CAL, max: 5 });
    const [r, ms] = await whileHeld(storeLock, () =>
      call("POST", P, { runId: a.runId, id: a.people[0].id, contact: true })
    );
    assert.equal(r.people.length, 1, "the person is answered as without the store");
    assert.equal(r.storeMisses, 1);
    assert.equal(DOOR.connectorCalls("fixture", "getProfile"), 1);
    assert.ok(ms < 3500, `answered in ${ms} ms`);
  });

  it("F1 (P2b) three people read through the connector door while the lock is held answer near 2 s, not 6 s: one wait for the request", async () => {
    onDoor();
    const a = await call("POST", R, { criteria: CAL, max: 5 });
    const [r, ms] = await whileHeld(storeLock, () =>
      call("POST", P, { runId: a.runId, ids: a.people.slice(0, 3).map(p => p.id), contact: true })
    );
    assert.equal(r.people.length, 3);
    assert.equal(r.storeMisses, 3);
    assert.ok(ms < 3500, `answered in ${ms} ms`);
  });

  it('F2 (P3a) "Get full info" answered from the pay-once store while the backfill holds the store\'s table answers near 2 s, as without the store', async () => {
    await call("POST", PF.PATH, {
      personId: "rn-inv-3",
      linkedin: LI(3)
    }); /* the pay-once store holds the person now */
    await db.query("delete from found_person_source");
    await db.query("delete from found_person");
    const n0 = F.calls.length;
    const [r, ms] = await whileHeld(
      c => applyFoundSchema(c),
      () => call("POST", PF.PATH, { personId: "rn-inv-3", linkedin: LI(3) })
    );
    assert.equal(r.credits, 0);
    assert.equal(F.calls.length, n0, "no vendor call");
    assert.equal(r.storeMisses, 1);
    assert.ok(ms < 3500, `answered in ${ms} ms`);
  });

  it("F3 (P1) the similar run through the connector door: its stored document and its people are as without the store when the store cannot be reached", async () => {
    onDoor();
    const noStore = {
      query: (t, p) =>
        /found_person/.test(String(t))
          ? Promise.reject(Object.assign(new Error("permission denied"), { code: "42501" }))
          : db.query(t, p)
    };
    const a = await call(
      "POST",
      "/api/v3/similar/run",
      { need: "need-inv-6", seeds: [{ id: "inv-r6-0" }], max: 5 },
      { on: noStore }
    );
    await SIM.whenDone(a.runId);
    const doc = (await db.query("select value from app_state where key = $1", [SIM.RUN_PREFIX + a.runId])).rows[0]
      .value;
    assert.equal(doc.status, "done");
    assert.ok(!("storeMisses" in doc), "the run document holds nothing of the store");
    const g = await call("GET", "/api/v3/similar/run/:id", null, { params: { id: a.runId } });
    assert.deepEqual(
      g.people.map(p => p.id),
      ["inv-r6-7", "inv-r6-8"]
    );
    assert.equal((await db.query("select count(*)::int as n from found_person")).rows[0].n, 0);
  });

  it("F4 a run page through the connector door is given to the store AFTER today's write: the page document exists when the store is first called", async () => {
    onDoor();
    let seen = null;
    const spy = {
      query: async (t, p) => {
        if (seen === null && /found_person/.test(String(t)))
          seen = (
            await db.query(
              "select count(*)::int as n from app_state where key ~ '^@server/people-run\\.[a-z0-9-]+\\.p[0-9]+$'"
            )
          ).rows[0].n;
        return db.query(t, p);
      }
    };
    const a = await call("POST", R, { criteria: CAL, max: 5 }, { on: spy });
    assert.equal(a.people.length, 5);
    assert.equal(seen, 1, "one page document was written before the first store statement");
  });

  it("F5 the backfill's refusal of a host that is not local names APP_BACKFILL_ALLOW_REMOTE; the judge's second run prints people updated 0", async () => {
    const r = runNode(BACKFILL, ["--dry-run"], "postgres://app@db.example.invalid:5432/x", {
      APP_BACKFILL_ALLOW_REMOTE: ""
    });
    assert.equal(r.code, 2);
    assert.match(r.err, /APP_BACKFILL_ALLOW_REMOTE=1/);
    const put = (k, v, at) =>
      db.query("insert into app_state (key, value, updated_at) values ($1, $2, $3)", [k, JSON.stringify(v), at]);
    await db.query("delete from app_state where key like 'x.found%' or key like 'x.people-raw.%'");
    await put(
      "@server/people-run.run-0001",
      { vendor: "renidly", userId: "u1", startedAt: "2026-12-01T09:00:00Z", docs: [{ k: 0, n: 2 }] },
      "2026-12-01T09:00:00Z"
    );
    await put(
      "@server/people-run.run-0001.p0",
      {
        people: [
          { id: "r1", name: "Ina Invented", linkedin: "https://www.linkedin.com/in/ina-invented-x1" },
          { id: "r2", name: "Jo Invented" }
        ]
      },
      "2026-12-01T09:01:00Z"
    );
    await put(
      "x.found",
      { "pdl-r2": { person: { id: "pdl-r2", name: "Jo Invented", vendor: "renidly" }, at: "2026-12-02T09:00:00Z" } },
      "2026-12-02T09:00:00Z"
    );
    const first = runNode(BACKFILL, [], S.url),
      second = runNode(BACKFILL, [], S.url);
    assert.equal(first.code, 0, first.err);
    assert.equal(second.code, 0, second.err);
    assert.equal(second.lines[6], "people inserted 0, people updated 0, source rows 0");
  });
});
